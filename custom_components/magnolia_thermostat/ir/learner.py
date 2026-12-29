"""One learning session: listens to a receiver and works out what a remote's presses mean.

Used by both the panel and Home Assistant's own dialogs.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import replace
from datetime import datetime
from enum import StrEnum
import math
from typing import Any

from homeassistant.components.infrared import InfraredReceivedSignal, async_subscribe_receiver
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util

from .protocol.command import Command, State, row_of
from .protocol.learn import (
    Press,
    Report,
    RoomInside,
    decode_all,
    find_room_inside,
    last_command,
    learn_command,
    learn_report,
    not_commands,
    read_set,
    read_signals,
    recognize,
)
from .protocol.profile import Profile

# Signals kept per press: plenty, whatever else is in the room.
MAX_SIGNALS = 60
# Different set temperatures to capture. Four are enough: the fifth shows which one is wrong.
SET_PRESSES = 5
IFEEL_PRESSES = 3
# Every remote can be set to these (°C). When the bits that were found end before, one more is there.
USUAL_SETS = (18, 30)


class Step(StrEnum):
    """What the session waits for."""

    SET = "set"  # set temperature up or down, with iFeel off
    IFEEL = "ifeel"  # the same with iFeel on
    ROOM = "room"  # another room temperature
    OPTIONS = "options"  # other modes and fan speeds, as many as wanted
    DONE = "done"


STEPS = list(Step)


class Problem(StrEnum):
    """Why a step didn't give a result."""

    NO_RULE = "no_rule"  # the set temperature isn't found in the presses
    RANGE = "range"  # the set temperature was found, but a bit of it never changed yet
    NO_FIT = "no_fit"  # the presses with iFeel on don't go with the ones before
    NO_IFEEL = "no_ifeel"  # nothing differs with iFeel on
    SAME_SET = "same_set"  # the room temperature may not be separate from the command
    INSIDE = "inside"  # the room temperature is only sent inside the command
    NOT_FOUND = "not_found"  # the room temperature isn't found


class Refused(StrEnum):
    """Why a press was not kept."""

    NOTHING_HEARD = "nothing_heard"
    IFEEL_ON = "ifeel_on"  # it has to be off, when the room temperature in the command was skipped
    DOES_NOT_FIT = "does_not_fit"
    DOUBTFUL = "doubtful"  # fits only when the mode and fan change each other's bits


class Learner:
    """The presses, what was found in them, and the step the session is at."""

    def __init__(
        self, hass: HomeAssistant, receiver: str, mode: str, fan: str, known: Sequence[Profile] = ()
    ) -> None:
        """Set up a session for a receiver, with the mode and fan speed the remote is at."""
        self.hass = hass
        self.receiver = receiver
        self.known = known
        self.step = Step.SET
        self.problem: Problem | None = None
        # The captured temperatures can be used as they are. Worked out with the problem: the page asks every second.
        self.can_use_table = False
        # The press that seems wrong: without it the others make sense.
        self.suspect: int | None = None
        # What was heard for this press, how much of it can be read, and when it last came.
        self.heard: list[tuple[int, ...]] = []
        self.readable = 0
        self.last_heard: datetime | None = None
        # What the remote's screen shows now.
        self.shown = State(None, False, mode, fan)
        self.start_shown = self.shown
        self.presses: dict[int, tuple[Step, Press]] = {}
        self.command: Command | None = None
        # The command can't be decoded: go on with the room temperature only.
        self.skipped = False
        self.table = False
        self.report: Profile | None = None
        # The room temperature isn't wanted: learn the command only.
        self.no_report = False
        # Go on, though not every set temperature is known.
        self.range_accepted = False
        # Where the room temperature is, when it is only in the command.
        self.inside: RoomInside | None = None
        # It is learned as a part of the command.
        self.keeps_room = False
        self._next_id = 1
        # What was refused as doubtful: the same once more is taken as true.
        self._doubted: State | None = None
        self._unsubscribe: Callable[[], None] | None = None

    # ------------------------------------------------------------ listening

    @callback
    def start(self) -> None:
        """Listen. Raises HomeAssistantError when the receiver can't be used."""
        self._unsubscribe = async_subscribe_receiver(self.hass, self.receiver, self._signal)

    @callback
    def stop(self) -> None:
        """Stop listening."""
        if self._unsubscribe is not None:
            self._unsubscribe()
            self._unsubscribe = None

    @callback
    def _signal(self, signal: InfraredReceivedSignal) -> None:
        timings = tuple(signal.timings)
        self.heard = [*self.heard, timings][-MAX_SIGNALS:]
        self.readable += bool(decode_all([timings]))
        self.last_heard = dt_util.utcnow()

    @callback
    def clear(self) -> None:
        """Forget what was heard for this press."""
        self.heard = []
        self.readable = 0
        self.last_heard = None

    def recognized(self) -> tuple[Profile, float] | None:
        """Return the known remote that was heard last, with the room temperature it reported."""
        if self.step not in (Step.SET, Step.IFEEL, Step.ROOM):
            return None
        return recognize(self.known, self.heard[-3:])

    @property
    def reads_set(self) -> bool:
        """The set temperature can be read from a press, so it needn't be entered."""
        return self.step in (Step.IFEEL, Step.ROOM) and self.command is not None and self.command.place is not None

    def heard_set(self) -> float | None:
        """Return the set temperature in what was heard."""
        if not self.reads_set or not self.heard:
            return None
        assert self.command is not None
        return read_set(self.command, decode_all(self.heard))

    def read_last(self) -> State | None:
        """Return what the last signal says, once the command is known."""
        if not self.heard or self.step not in (Step.OPTIONS, Step.DONE):
            return None
        return read_signals(self.heard[-1:], self.command, [self.report] if self.report else [])

    # --------------------------------------------------------------- presses

    def of(self, *steps: Step) -> list[Press]:
        """Return the presses of these steps."""
        return [press for step, press in self.presses.values() if step in steps]

    @property
    def needed(self) -> int:
        """How many more presses this step needs at least."""
        sets = {press.state.set for press in self.of(self.step)}
        if self.step is Step.SET:
            return max(0, SET_PRESSES - len(sets))
        if self.step is Step.IFEEL:
            return max(0, IFEEL_PRESSES - len(sets))
        return 0

    async def async_capture(
        self, *, set_to: float | None = None, room: float | None = None, mode: str | None = None, fan: str | None = None
    ) -> Refused | None:
        """Keep what was heard as a press that left this on the screen, and look what it tells."""
        if not decode_all(self.heard):
            return Refused.NOTHING_HEARD
        step = self.step
        state = replace(self.shown, mode=mode or self.shown.mode, fan=fan or self.shown.fan)
        if step is Step.OPTIONS:
            if self._room_in_command():
                return Refused.IFEEL_ON
            state = replace(state, set=None, ifeel=self._ifeel_on(), room=self.shown.room)
        else:
            on = step is not Step.SET
            if on and self.reads_set:
                set_to = self.heard_set()
                if set_to is None and step is Step.ROOM:
                    set_to = self.shown.set  # some remotes send only the room temperature then
            if set_to is None:
                return Refused.NOTHING_HEARD
            if on and room is None and (known := recognize(self.known, self.heard)) is not None:
                room = known[1]  # the remote doesn't show it, but says it
            state = replace(state, set=set_to, ifeel=on, room=room if on else None)
        press = Press(tuple(self.heard), state)
        if step is Step.OPTIONS and (refused := await self._async_check_option(press)) is not None:
            return refused
        # The same again replaces the earlier one. Without a room temperature it can't be told whether it is the same.
        if step is not Step.ROOM or state.room is not None:
            self.presses = {i: p for i, p in self.presses.items() if p[0] is not step or p[1].state != state}
        self.presses[self._next_id] = step, press
        self._next_id += 1
        self.shown = replace(state, set=self.shown.set) if step is Step.OPTIONS else state
        self.clear()
        if step is not Step.OPTIONS:
            await self.async_analyze()
        return None

    def _is_clear(self, press: Press, command: Command) -> bool:
        """Whether this press doesn't look as if a wrong name was chosen."""
        if self.table or self.command is None or not _mixed(command):
            return True
        before, state = self.command, press.state
        if (last := last_command(before, decode_all(press.signals), self.report)) is not None:
            row = row_of(last)
            expected = before.row(state, before.set_value(row))
            if expected is not None and expected != row:
                return False
        if _mixed(before) and not before.tells_modes_apart():
            return True  # this remote just works that way
        # A new fan speed may show that another mode, such as dry, has its own.
        return command.tells_modes_apart() and (_mixed(before) or state.fan not in before.fans)

    async def _async_check_option(self, press: Press) -> Refused | None:
        """Learn the command with another mode or fan speed. Say why when that goes wrong."""
        command = await self._async_learn_command([*self._all(), press])
        if command is not None and self._is_clear(press, command):
            self.command = command
            return None
        # Often a wrong name was chosen, now or for an earlier press with the same names. But some
        # remotes do work that way, so the same once more is taken as true.
        command = await self._async_learn_command([*(p for p in self._all() if p.state != press.state), press])
        if command is None:
            return Refused.DOES_NOT_FIT
        if self._doubted != press.state:
            self._doubted = press.state
            return Refused.DOUBTFUL
        self.command = command
        self._doubted = None
        return None

    async def async_forget(self, number: int) -> None:
        """Drop a press, and go back to its step."""
        if number not in self.presses:
            return
        step, _press = self.presses.pop(number)
        if step is Step.OPTIONS:
            self.command = await self._async_learn_command(self._all())
            self.go(step)
            return
        self.go(step)
        if self.of(step) and not self.needed:
            await self.async_analyze()

    @callback
    def go(self, step: Step) -> None:
        """Go to a step, listening afresh. What comes after it is looked at again."""
        self.step = step
        self.problem = None
        self.can_use_table = False
        self.suspect = None
        self.clear()
        if step in (Step.SET, Step.IFEEL, Step.ROOM):
            self.report, self.no_report, self.inside, self.keeps_room = None, False, None, False
        if step is Step.SET:
            self.command, self.skipped, self.table, self.range_accepted = None, False, False, False
            self.shown = replace(self.start_shown, set=self.shown.set)

    def can_go(self, step: Step) -> bool:
        """Only steps that were reached can be gone to."""
        if step in (Step.OPTIONS, Step.DONE):
            return (self.report is not None or self.no_report) and (step is Step.DONE or self.command is not None)
        return STEPS.index(step) <= STEPS.index(self.step)

    # -------------------------------------------------------------- analysis

    def _all(self) -> list[Press]:
        """The presses that tell about the command. For another room temperature a remote may send only that."""
        return [*self.of(Step.SET), *self.of(Step.IFEEL), *self.of(Step.OPTIONS)]

    async def _async_learn_command(self, presses: list[Press], table: bool | None = None) -> Command | None:
        return await self.hass.async_add_executor_job(
            lambda: learn_command(
                presses,
                report=self.report,
                table=self.table if table is None else table,
                room=self.inside.field if self.inside and self.keeps_room else None,
            )
        )

    async def _async_find_inside(self) -> RoomInside | None:
        """Look for the room temperature in the command. It may differ between the presses."""
        presses = self.of(Step.IFEEL)
        command = await self._async_learn_command([*self.of(Step.SET), *presses[:1]])
        return await self.hass.async_add_executor_job(find_room_inside, presses, command)

    async def async_analyze(self) -> None:
        """Look what the presses tell, and go on to the next step when that is enough."""
        self.problem = None
        self.can_use_table = False
        self.suspect = None
        if self.needed:
            return
        if self.step is Step.SET:
            await self._async_analyze_set()
        elif self.step is Step.IFEEL:
            await self._async_analyze_ifeel()
        elif self.step is Step.ROOM:
            await self._async_analyze_room()

    async def _async_analyze_set(self) -> None:
        self.command = await self._async_learn_command(self.of(Step.SET))
        if self.command is None:
            self.can_use_table = await self._async_learn_command(self.of(Step.SET), table=True) is not None
            await self._async_fail(Problem.NO_RULE)
        elif self.wanted_set is not None and not self.range_accepted:
            self.problem = Problem.RANGE
        else:
            self._next(Step.IFEEL)

    @property
    def wanted_set(self) -> float | None:
        """The set temperature to capture, to find the bit that didn't change yet.

        Without it the next bit would be taken for a part of the mode, as soon as another
        mode has a set temperature beyond it.
        """
        if self.step is not Step.SET or self.command is None or self.command.place is None:
            return None
        low, high = self.command.temperatures[0], self.command.temperatures[-1]
        if high < USUAL_SETS[1]:
            return float(int(high) + 1)
        return float(math.ceil(low) - 1) if low > USUAL_SETS[0] else None

    async def async_accept_range(self) -> None:
        """Go on with the set temperatures that are known."""
        if self.problem is Problem.RANGE:
            self.range_accepted = True
            await self.async_analyze()

    async def _async_analyze_ifeel(self) -> None:
        if not self.skipped:
            self.keeps_room = False
            if (inside := await self._async_find_inside()) is not None:
                # There is no report to look for. But with iFeel on the command can be sent too.
                self.inside, self.keeps_room = inside, True
                if (command := await self._async_learn_command(self.of(Step.SET, Step.IFEEL))) is not None:
                    self.command = command
                    await self._async_learn_all(Step.OPTIONS)
                    self.report, self.no_report = None, True
                    self._next(Step.OPTIONS)
                    return
                self.keeps_room = False
            command = await self._async_learn_command(self.of(Step.SET, Step.IFEEL))
            if command is None:
                await self._async_fail(Problem.NO_FIT)
                return
            self.command = command
        status, report = await self._async_learn_report()
        if status is not Report.FOUND and self.command is not None and not _follows_ifeel(self.command):
            if not self._extra_heard():
                self.problem = Problem.NO_IFEEL
                return
        await self._async_report(status, report)

    async def _async_analyze_room(self) -> None:
        if not self.skipped:
            # A room temperature inside the command shows here. A press that doesn't fit changes nothing.
            command = await self._async_learn_command(self.of(Step.SET, Step.IFEEL, Step.ROOM))
            self.command = command or self.command
        await self._async_report(*await self._async_learn_report())

    async def _async_learn_report(self, table: bool = False) -> tuple[Report, Profile | None]:
        presses = self.of(Step.IFEEL, Step.ROOM)
        return await self.hass.async_add_executor_job(
            lambda: learn_report(presses, self.command, self.known, table=table)
        )

    async def _async_report(self, status: Report, report: Profile | None) -> None:
        """Go on with what was found out about the room temperature's report."""
        if status is Report.FOUND:
            self.report = report
            self.problem = None  # it was there when the captured temperatures are used
            if self.command is not None and self.of(Step.OPTIONS):  # back from an earlier step
                await self._async_learn_all(Step.OPTIONS)
            self._next(Step.DONE if self.skipped else Step.OPTIONS)
            return
        table = status is Report.NOT_FOUND and (await self._async_learn_report(table=True))[0] is Report.FOUND
        self.inside = await self.hass.async_add_executor_job(
            find_room_inside, self.of(Step.IFEEL, Step.ROOM), self.command
        )
        self._next(Step.ROOM)
        self.problem = {
            Report.SAME_SET: Problem.SAME_SET, Report.INSIDE: Problem.INSIDE, Report.NOT_FOUND: Problem.NOT_FOUND,
        }.get(status)  # fmt: skip
        self.can_use_table = table

    async def _async_learn_all(self, doubtful: Step) -> None:
        """Learn the command from all presses, or without those of a step that don't go with the others."""
        if (command := await self._async_learn_command(self._all())) is not None:
            self.command = command
        else:
            self._drop(doubtful)

    @callback
    def _drop(self, *steps: Step) -> None:
        self.presses = {i: p for i, p in self.presses.items() if p[0] not in steps}

    @callback
    def _next(self, step: Step) -> None:
        self.step = step
        self.can_use_table = False
        self.clear()

    async def _async_fail(self, problem: Problem) -> None:
        """Say what is wrong, and which press to look at: the one without which it works."""
        self.problem = problem
        steps = (Step.SET,) if problem is Problem.NO_RULE else (Step.SET, Step.IFEEL)
        numbers = [i for i, (step, _press) in self.presses.items() if step in steps]
        suspects = [
            number
            for number in numbers
            if self.presses[number][0] is self.step
            and await self._async_learn_command([self.presses[i][1] for i in numbers if i != number])
        ]
        self.suspect = suspects[0] if len(suspects) == 1 else None

    def _extra_heard(self) -> bool:
        """Something came on top of the command with iFeel on."""
        assert self.command is not None
        return any(
            len(signal) > len(self.command.segments) or not self.command.windows(signal)
            for press in self.of(Step.IFEEL)
            for signal in decode_all(press.signals)
        )

    def _ifeel_on(self) -> bool:
        """Whether the command that was heard last has iFeel on."""
        assert self.command is not None
        earlier = [signal for press in self.of(Step.IFEEL) for signal in decode_all(press.signals)]
        others = not_commands(self.command, earlier)
        last = last_command(self.command, decode_all(self.heard), self.report, others)
        on = None if last is None else self.command.reads_ifeel(last)
        return self.shown.ifeel if on is None else on

    @property
    def heard_skipped_ifeel(self) -> bool:
        """Whether the last command has iFeel on, which was skipped: it isn't known, and that is no mistake."""
        return self.step in (Step.OPTIONS, Step.DONE) and self._room_in_command()

    def _room_in_command(self) -> bool:
        """Whether a room temperature was heard that was skipped. It would be learned as a part of the mode."""
        if not self.no_report or self.inside is None or self.keeps_room or self.command is None:
            return False
        if (last := last_command(self.command, decode_all(self.heard), None)) is None:
            return False
        field = self.inside.field
        return row_of(last)[field.start : field.start + 8] != field.off

    # -------------------------------------------------------- other ways on

    async def async_use_table(self) -> None:
        """Go on with the captured temperatures only."""
        if self.problem is Problem.NO_RULE:
            self.table = True
            await self.async_analyze()
        elif self.problem is Problem.NOT_FOUND:
            await self._async_report(*await self._async_learn_report(table=True))

    async def async_skip_command(self) -> None:
        """Go on without the command: the room temperature's report is enough to use a remote."""
        if self.problem not in (Problem.NO_RULE, Problem.NO_FIT, Problem.NO_IFEEL):
            return
        self.command, self.skipped = None, True
        if self.step is Step.SET:
            self._next(Step.IFEEL)
            self.problem = self.suspect = None
        else:
            await self.async_analyze()

    @property
    def can_skip_report(self) -> bool:
        """The command is known, so the room temperature can be left out."""
        return self.command is not None and self.step in (Step.IFEEL, Step.ROOM)

    async def async_skip_report(self) -> None:
        """Go on with the command only."""
        if not self.can_skip_report:
            return
        if self.inside is None and self.of(Step.IFEEL):
            self.inside = await self._async_find_inside()
        self.keeps_room = False
        # A command that contains the room temperature itself would always send the same one with iFeel on.
        if self.needed or self.problem or not self._extra_heard():
            self._drop(Step.IFEEL)
        self._drop(Step.ROOM)
        await self._async_learn_all(Step.IFEEL)
        if not self.of(Step.IFEEL):
            self.shown = replace(self.shown, ifeel=False, room=None)
        await self._async_learn_all(Step.OPTIONS)
        self.report, self.no_report = None, True
        self.problem = self.suspect = None
        self._next(Step.OPTIONS)

    # ---------------------------------------------------------------- result

    @property
    def profile(self) -> Profile | None:
        """The remote as it can be saved now."""
        if self.no_report and self.command is not None:
            return Profile("", (), command=self.command)
        return None if self.report is None else replace(self.report, command=self.command)

    def captured(self) -> dict[str, Any]:
        """Everything that was captured, for a bug report."""
        return {
            "presses": [
                {
                    "step": step,
                    "set": press.state.set,
                    "ifeel": press.state.ifeel,
                    "room": press.state.room,
                    "mode": press.state.mode,
                    "fan": press.state.fan,
                    "signals": press.signals,
                }
                for step, press in self.presses.values()
            ],
            "last": self.heard,
        }


def _mixed(command: Command | None) -> bool:
    """Some bits follow more than one setting together."""
    return command is not None and any(len(c.by) > 1 for c in command.choices)


def _follows_ifeel(command: Command) -> bool:
    return any("ifeel" in choice.by for choice in command.choices) or any(
        any(check.shifts.get("ifeel", {}).values()) for check in command.checks
    )

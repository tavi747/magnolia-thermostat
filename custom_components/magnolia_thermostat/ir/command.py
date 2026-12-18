"""Send a temperature, or a full command, through a Home Assistant infrared emitter."""

from __future__ import annotations

from homeassistant.components.infrared import InfraredCommand, async_send_command
from homeassistant.core import Context, HomeAssistant

from .protocol.command import State
from .protocol.profile import MAX_TIMINGS, Profile, ProfileError


class RawCommand(InfraredCommand):
    """An IR signal given as timings."""

    def __init__(self, carrier: int, timings: list[int]) -> None:
        """Keep the signal."""
        super().__init__(modulation=carrier, repeat_count=0)
        self._timings = timings

    def get_raw_timings(self) -> list[int]:
        """Return the timings: marks positive, spaces negative."""
        return self._timings


async def async_send_report(
    hass: HomeAssistant, emitter: str, profile: Profile, temperature: float, context: Context | None = None
) -> None:
    """Send one report.

    Raises ProfileError when the profile can't send the temperature, and
    HomeAssistantError when the emitter fails.
    """
    command = RawCommand(profile.carrier, profile.timings(temperature))
    await async_send_command(hass, emitter, command, context=context)


async def async_send_state(
    hass: HomeAssistant, emitter: str, profile: Profile, state: State, context: Context | None = None
) -> None:
    """Send the remote's full command, which sets everything at once. Raises like async_send_report."""
    if profile.command is None:
        raise ProfileError("the command is not known")
    timings = profile.command.timings(state)
    if len(timings) > MAX_TIMINGS:
        raise ProfileError("the command is too long to send")
    await async_send_command(hass, emitter, RawCommand(profile.carrier, timings), context=context)

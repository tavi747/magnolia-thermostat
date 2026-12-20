"""Global overrides are copied to the rooms with a schedule of their own, which can then change them."""

from __future__ import annotations

from datetime import date

import pytest

from custom_components.magnolia_thermostat.schedule import MAX_OVERRIDES, copy_overrides

TODAY = date(2026, 12, 20)
HOME, AWAY = 2, 3


def ov(first: str, last: str | None = None, p: int = HOME, label: str = "") -> dict:
    return {"from": first, "to": last or first, "p": p, "label": label}


def test_a_new_override_is_copied_over_what_the_room_has() -> None:
    new = [ov("2027-01-01", "2027-01-02")]
    assert copy_overrides([], [], new, TODAY) == new
    room = [ov("2026-12-31", "2027-01-05", AWAY, "Trip")]
    assert copy_overrides(room, [], new, TODAY) == [
        ov("2026-12-31", p=AWAY, label="Trip"),
        *new,
        ov("2027-01-03", "2027-01-05", AWAY, "Trip"),
    ]


def test_a_change_follows_only_where_the_room_still_has_the_copy() -> None:
    before, after = [ov("2027-01-01", "2027-01-02")], [ov("2027-01-01", "2027-01-03", AWAY)]
    assert copy_overrides(before, before, after, TODAY) == after
    # The room changed the 1st and removed the 2nd: both stay so. The 3rd is new.
    mine = [ov("2027-01-01", p=0)]
    assert copy_overrides(mine, before, after, TODAY) == [ov("2027-01-01", p=0), ov("2027-01-03", p=AWAY)]


def test_a_removed_override_goes_only_where_the_room_still_has_the_copy() -> None:
    before = [ov("2027-01-01"), ov("2027-01-10")]
    mine = [ov("2027-01-01"), ov("2027-01-10", label="Mine"), ov("2027-02-01")]
    assert copy_overrides(mine, before, [], TODAY) == mine[1:]


def test_nothing_changes_without_a_global_change() -> None:
    same = [ov("2027-01-01")]
    mine = [ov("2027-01-05"), ov("2027-01-06")]  # next to each other: not joined either
    assert copy_overrides(mine, same, same, TODAY) is mine


def test_past_dates_are_left_alone() -> None:
    mine = [ov("2026-12-01", p=0)]
    new = [ov("2026-12-01"), ov("2026-12-19", "2026-12-21")]
    for everything in (False, True):
        assert copy_overrides(mine, [], new, TODAY, everything) == [*mine, ov("2026-12-20", "2026-12-21")]


def test_copying_everything_restores_the_copies_and_keeps_other_dates() -> None:
    same = [ov("2027-01-01", "2027-01-02")]
    mine = [ov("2027-01-01", p=AWAY), ov("2027-02-01", p=AWAY)]
    assert copy_overrides(mine, same, same, TODAY, True) == [*same, ov("2027-02-01", p=AWAY)]


def test_too_many_overrides_drop_the_past_ones_then_fail() -> None:
    def days(start: str, n: int, p: int) -> list[dict]:
        first = date.fromisoformat(start).toordinal()
        return [ov(date.fromordinal(first + 2 * i).isoformat(), p=p) for i in range(n)]

    past = days("2020-01-01", 10, HOME)
    coming = days("2027-01-01", MAX_OVERRIDES, HOME)
    assert copy_overrides(past, [], coming, TODAY) == coming
    with pytest.raises(ValueError):
        copy_overrides([ov("2040-01-01")], [], coming, TODAY)

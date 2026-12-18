"""Timing of the temperatures sent to an A/C, in seconds."""

from __future__ import annotations

from typing import Final

# With no new temperature for this long the reports stop, so an A/C never keeps
# working with an old one: it goes back to its own sensor.
EXPIRE_AFTER: Final = 300
# At least this long between two reports, and before a failed one is sent again.
MIN_SPACING: Final = 5
RETRY_AFTER: Final = 30
# After the A/C gets a command its climate entity may still show the old settings. A
# report with those would undo the command, so reports wait; and so long after a change.
HOLD_AFTER_COMMAND: Final = 20
HOLD_AFTER_CHANGE: Final = 5
# How long the A/C may take to show a new temperature before it counts as not confirmed.
CONFIRM_WITHIN: Final = 180

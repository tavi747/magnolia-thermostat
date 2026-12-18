"""Split raw IR timings into segments of bits, and build timings from bits.

Timings are in microseconds: marks (light on) are positive, spaces negative.
Only pulse distance coding is supported, which nearly all A/C remotes use: the
marks are equally long, and the length of the space after a mark is the bit.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from statistics import median

# A space at least this long separates two segments, unless it follows a header mark.
GAP_US = 5000
HEADER_MARK_US = 2000
# The long space must be this many times the short one to tell a 1 from a 0.
MIN_SPACE_RATIO = 1.6
# Shorter segments are noise.
MIN_BITS = 8


class CodecError(ValueError):
    """The timings can't be read as pulse distance coded bits."""


@dataclass(frozen=True, slots=True)
class Segment:
    """One run of bits, with the timings it was sent with."""

    bits: str  # "0" and "1", in the order they are sent
    header: tuple[int, int] | None  # mark and space (both positive) before the bits
    mark: int
    zero: int
    one: int
    gap: int | None = None  # the space before the next segment

    def same_shape(self, other: Segment) -> bool:
        """Same number of bits, and a similar header (or none)."""
        if len(self.bits) != len(other.bits) or (self.header is None) != (other.header is None):
            return False
        if self.header is None or other.header is None:
            return True
        return all(abs(a - b) <= 0.3 * max(a, b) for a, b in zip(self.header, other.header))


def decode(timings: Sequence[int]) -> list[Segment]:
    """Return the segments of a received signal, without noise. Raise CodecError if there are none."""
    runs = _split(timings)
    spaces = [s for _header, pairs, _gap in runs for _m, s in pairs]
    marks = [m for _header, pairs, _gap in runs for m, _s in pairs]
    if not spaces:
        raise CodecError("no bits")
    low, high = min(spaces), max(spaces)
    if high < low * MIN_SPACE_RATIO:
        raise CodecError("not pulse distance coded")
    limit = (low * high) ** 0.5
    if max(marks) > 2.5 * median(marks):
        raise CodecError("marks of different lengths")
    segments = []
    for header, pairs, gap in runs:
        own = [s for _m, s in pairs]
        segments.append(
            Segment(
                bits="".join("1" if s > limit else "0" for s in own),
                header=header,
                mark=round(median([m for m, _s in pairs])),
                zero=round(median([s for s in own if s <= limit] or [s for s in spaces if s <= limit])),
                one=round(median([s for s in own if s > limit] or [s for s in spaces if s > limit])),
                gap=gap,
            )
        )
    return segments


_Run = tuple[tuple[int, int] | None, list[tuple[int, int]], int | None]


def _split(timings: Sequence[int]) -> list[_Run]:
    """Cut the timings at the long spaces: (header, (mark, space) pairs, gap after)."""
    values = list(timings)
    while values and values[0] < 0:
        values.pop(0)
    if any((value > 0) != (i % 2 == 0) or value == 0 for i, value in enumerate(values)):
        raise CodecError("marks and spaces don't alternate")
    runs: list[_Run] = []
    header: tuple[int, int] | None = None
    pairs: list[tuple[int, int]] = []

    def close(gap: int | None) -> None:
        nonlocal header, pairs
        if len(pairs) >= MIN_BITS:
            runs.append((header, pairs, gap))
        header, pairs = None, []

    for i in range(0, len(values), 2):
        mark = values[i]
        space = -values[i + 1] if i + 1 < len(values) else None
        if space is None:
            break  # the mark that ends the last bit
        if mark >= HEADER_MARK_US and not pairs:
            header = (mark, space)
        elif space >= GAP_US:
            close(space)
        else:
            pairs.append((mark, space))
    close(None)
    return runs


def encode(segments: Sequence[Segment]) -> list[int]:
    """Return the timings that send these segments one after the other."""
    timings: list[int] = []
    for i, segment in enumerate(segments):
        if segment.header is not None:
            timings += [segment.header[0], -segment.header[1]]
        for bit in segment.bits:
            timings += [segment.mark, -(segment.one if bit == "1" else segment.zero)]
        timings.append(segment.mark)
        if i < len(segments) - 1:
            timings.append(-(segment.gap or 20000))
    return timings

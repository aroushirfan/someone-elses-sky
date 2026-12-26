"""The strip of stars that can see Earth cross the Sun."""
import json
from pathlib import Path

import numpy as np
import pytest

from sky.zone import pole

DATA = Path(__file__).resolve().parent.parent / "data"
SKY = json.loads((DATA / "sky.json").read_text(encoding="utf-8"))
ROWS = np.fromfile(DATA / "sky.bin", dtype="<f4").reshape(-1, 8)


@pytest.mark.parametrize("year, tilt", [(-502, .3316), (4500, .3200), (7000, .6253)])
def test_tipping_matches_nasa(year, tilt):
    """Tilt of Earth's orbit against the orbit in 2000, read from JPL Horizons."""
    assert np.degrees(np.arccos(pole(year)[2])) == pytest.approx(tilt, abs=.003)


@pytest.mark.parametrize("name, ly", [("Vega", 25.04), ("Sirius", 8.6), ("Proxima Centauri", 4.25), ("TRAPPIST-1", 40.66)])
def test_known_distances(name, ly):
    row = next(int(k) for k, v in SKY["names"].items() if v == name)
    x = ROWS[row].astype(float)
    assert np.linalg.norm(x[:3]) == pytest.approx(ly, rel=.005)


def test_sun_is_first_and_at_zero():
    assert (ROWS[0, :6] == 0).all() and ROWS[0, 6] == pytest.approx(4.83, abs=.1)


@pytest.mark.parametrize("name, first, last", [("Wolf 359", 1970, 2460), ("Teegarden's Star", 2050, 2490), ("TRAPPIST-1", 3570, 6000)])
def test_known_turns(name, first, last):
    row = next(int(k) for k, v in SKY["names"].items() if v == name)
    assert next(z[1:] for z in SKY["zone"] if z[0] == row) == [first, last]


def test_the_page_would_count_the_same():
    """The page works out the strip by itself from sky.bin. Same rule here, and it has to give the saved counts."""
    pos, vel = ROWS[1:, :3].astype(float), ROWS[1:, 3:6].astype(float)
    close = np.linalg.norm(pos, axis=1) <= 326.156
    first, _, step = SKY["years"]
    for year in (-1000, 2020, 6000):
        now = pos[close] + vel[close] * (year - 2016)
        count = ((now @ pole(year)) ** 2 < 2.12309e-5 * (now ** 2).sum(1)).sum()
        assert count == pytest.approx(SKY["counts"]["tipping"][(year - first) // step], abs=3)

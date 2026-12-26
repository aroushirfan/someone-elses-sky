"""With Earth's orbit held still we must get the published list of 2021, star for star."""
import numpy as np
import pytest

from sky import catalogue

pytestmark = pytest.mark.skipif(not catalogue.RAW.exists(), reason="the raw star lists are not downloaded")


def test_same_2034_stars_as_the_study():
    from sky.catalogue import nearby, study
    from sky.zone import EPOCH, place, speed, windows
    s, theirs = nearby(), study()
    pos, vel = place(s["ra"], s["dec"], s["dist"]), speed(s["ra"], s["dec"], s["dist"], s["pmra"], s["pmdec"])
    within = s["parallax"] >= 10
    still, _ = windows(pos, vel, EPOCH + np.arange(-5000, 5001, 10), False)
    tips, _ = windows(pos, vel, EPOCH + np.arange(-5000, 5001, 10), True)
    assert {s["id"][k] for k in still if within[k]} == set(theirs)
    assert within[tips].sum() == 3675

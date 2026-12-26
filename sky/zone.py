"""Which stars can see Earth cross the Sun, and when.

A star sees it only if it lies almost exactly in the plane of Earth's orbit. The strip is
0.528 degrees wide, about as wide as the full Moon looks. Stars drift, so they come and go.
"""
import numpy as np

HALF_WIDTH = 0.264          # degrees either side of the plane, same as Kaltenegger & Faherty 2021
OBLIQUITY = np.radians(23.4392911)
KM_S_TO_PC_YR = 1 / 977792.2
EPOCH = 2016.0              # the year Gaia's positions are for

_TILT = np.array([[1, 0, 0],
                  [0, np.cos(OBLIQUITY), np.sin(OBLIQUITY)],
                  [0, -np.sin(OBLIQUITY), np.cos(OBLIQUITY)]])


def place(ra, dec, dist):
    """Degrees and parsecs in, x y z in parsecs out. z = 0 is the plane of Earth's orbit."""
    a, d = np.radians(ra), np.radians(dec)
    return _TILT @ (np.array([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)]) * dist)


def speed(ra, dec, dist, pmra, pmdec, rv=None):
    """Parsecs a year. Many stars have no measured speed towards us, and then it counts as zero."""
    a, d = np.radians(ra), np.radians(dec)
    east = np.array([-np.sin(a), np.cos(a), np.zeros_like(a)])
    north = np.array([-np.sin(d) * np.cos(a), -np.sin(d) * np.sin(a), np.cos(d)])
    v = 4.74047 * dist / 1000 * (east * pmra + north * pmdec)
    if rv is not None:
        v = v + np.array([np.cos(d) * np.cos(a), np.cos(d) * np.sin(a), np.sin(d)]) * np.nan_to_num(rv)
    return _TILT @ v * KM_S_TO_PC_YR


def pole(year):
    """Earth's orbit itself slowly tips. This is the direction of its axis (IAU 2006, Capitaine et al.)."""
    t = (np.asarray(year, float) - 2000) / 100
    p = 4.199094*t + .1939873*t**2 - .00022466*t**3 - 9.12e-7*t**4 + 1.2e-8*t**5
    q = -46.811015*t + .0510283*t**2 + .00052413*t**3 - 6.46e-7*t**4 - 1.72e-8*t**5
    p, q = np.radians(p / 3600), np.radians(q / 3600)
    return np.array([p, -q, np.sqrt(1 - p*p - q*q)])


def latitude(pos, vel, year, tipping=True):
    """How many degrees the star is off the plane in a given year."""
    p = pos + vel * (year - EPOCH)
    n = pole(year) if tipping else np.array([0.0, 0.0, 1.0])
    return np.degrees(np.arcsin(n @ p / np.linalg.norm(p, axis=0)))


def windows(pos, vel, years, tipping=True):
    """A yes or no for each year and star. Stars that never come near are skipped to save time."""
    ends = [latitude(pos, vel, y, tipping) for y in np.linspace(years[0], years[-1], 21)]
    ends = np.array(ends)
    step = np.abs(np.diff(ends, axis=0)).max(0)
    near = np.flatnonzero(np.abs(ends).min(0) < HALF_WIDTH + step)
    seen = np.array([np.abs(latitude(pos[:, near], vel[:, near], y, tipping)) < HALF_WIDTH for y in years])
    keep = seen.any(0)
    return near[keep], seen[:, keep]

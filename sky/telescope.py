"""What somebody far away could really measure, from how many bits of light reach them.

Two ways to find us:
1. The dip. Earth crosses the Sun and the Sun gets a tiny bit darker. Only works inside the strip.
2. Our own light. A telescope with a cover over the Sun splits Earth's light into colours. Works from anywhere.

Simplified on purpose. The limits are written in docs/HOW-IT-WORKS.md.
"""
import json

import numpy as np

from .catalogue import ROOT

LY_PER_PC = 3.261564
R_SUN, AU, PC, R_EARTH = 6.957e8, 1.495979e11, 3.0857e16, 6.371e6
H, C, K = 6.62607e-34, 2.99792e8, 1.38065e-23
THROUGH = .2              # part of the light that survives the mirrors, the cover and the camera
LEAK = 1e-10              # part of the Sun's light that slips past the cover
DUST = 21.6               # glow of dust around both stars, magnitude for each square arcsecond
FLICKER = 10e-6           # the Sun itself flickers about this much over some hours
NIGHT = 10 * 3600         # seconds of looking in one night
SURE = 5.0                # astronomers want a mark five times stronger than the noise
BANDS = {"violet": (.25, .5), "red": (.5, 1.0), "heat": (1.0, 1.8)}
GASES = ("O2", "O3", "H2O", "CO2", "CH4")

_file = json.loads((ROOT / "data" / "worlds.json").read_text(encoding="utf-8"))
WAVES = np.array(_file["waves"])                      # millionths of a metre
STEP = np.gradient(WAVES)
LIGHT = {k: np.array(w["light"]) for k, w in _file["worlds"].items()}
WITHOUT = {k: {g: np.array(x) for g, x in w["without"].items()} for k, w in _file["worlds"].items()}


def sun_photons(ly, waves=WAVES):
    """Bits of sunlight reaching each square metre each second, for each millionth of a metre of colour."""
    m = waves * 1e-6
    glow = 2 * H * C**2 / m**5 / (np.exp(H * C / (m * K * 5772)) - 1)          # Planck's law
    return np.pi * glow * (R_SUN / (ly / LY_PER_PC * PC)) ** 2 / (H * C / m) * 1e-6


def sun_brightness(ly):
    """Magnitude of the Sun from there. Below about 6 you can see it with your eyes."""
    return 4.83 + 5 * np.log10(ly / LY_PER_PC / 10)


def reach(ly, size):
    """Longest colour the telescope can use. Further away, Earth hides closer to the Sun's glare."""
    apart = 1 / (ly / LY_PER_PC)                       # arcseconds between Earth and the Sun
    return apart / 206265 * size / 3 * 1e6


def measure(world, ly, size, seconds):
    """The planet's light, the noise on it, and which colours the telescope can reach at all."""
    area = np.pi * (size / 2) ** 2
    sun = sun_photons(ly)
    planet = sun * LIGHT[world] * (R_EARTH / AU) ** 2
    spot = np.pi * (.7 * WAVES * 1e-6 / size * 206265) ** 2
    dust = 1e11 * 10 ** (-.4 * DUST) * spot
    count = area * THROUGH * STEP * seconds
    noise = np.sqrt((planet + 2 * (sun * LEAK + dust)) * count)     # twice, because the background is measured too
    scale = sun * (R_EARTH / AU) ** 2 * count
    return LIGHT[world], noise / scale, WAVES < reach(ly, size)


def band_mask(band):
    lo, hi = BANDS[band]
    return (WAVES >= lo) & (WAVES < hi)


def strength(world, gas, noise, usable):
    """How many times stronger than the noise the mark of one gas is, on average."""
    if gas not in WITHOUT[world]:
        return 0.0
    gap = (WITHOUT[world][gas] - LIGHT[world])[usable] / noise[usable]
    return float(np.sqrt((gap ** 2).sum()))


def nights_needed(world, gas, ly, size, sure=SURE):
    """Nights of looking until a gas is certain. None if the telescope can't separate Earth from the Sun."""
    _, noise, usable = measure(world, ly, size, NIGHT)
    one = strength(world, gas, noise, usable)
    return None if one < 1e-3 else (sure / one) ** 2


def dip(ly, size):
    """Earth crossing the Sun: how deep, how long, and how clear one crossing is."""
    depth = (R_EARTH / R_SUN) ** 2
    hours = 13.0
    use = (WAVES > .4) & (WAVES < .9)
    light = float((sun_photons(ly) * STEP)[use].sum()) * np.pi * (size / 2) ** 2 * .5 * hours * 3600
    noise = np.hypot(1 / np.sqrt(light), FLICKER)
    return {"depth": depth, "hours": hours, "clear": float(depth / noise), "noise": float(noise)}


def off_centre_hours(degrees):
    """A crossing is shorter when the star is near the edge of the strip."""
    half = np.degrees(R_SUN / AU)
    return 13.0 * float(np.sqrt(max(1 - (degrees / half) ** 2, 0)))

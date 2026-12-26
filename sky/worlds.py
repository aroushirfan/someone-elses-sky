"""Six test worlds. All have the same size, the same orbit and the same kind of star, so only
their light can tell them apart. NASA's Planetary Spectrum Generator works out the light.

Run once: python -m sky.worlds   (about 30 small questions to NASA's free service)
"""
import json
import time

import httpx
import numpy as np

from .catalogue import ROOT

URL = "https://psg.gsfc.nasa.gov/api.php"
FILE = ROOT / "data" / "worlds.json"
HITRAN = {"N2": 22, "O2": 7, "H2O": 1, "CO2": 2, "O3": 3, "CH4": 6}

# height steps in bar, and today's Earth from the standard atmosphere tables, simplified to ten steps
P = [1.013, .7, .4, .2, .1, .03, .01, .003, .0008, .0001]
T_EARTH = [288, 268, 241, 217, 217, 223, 232, 255, 268, 230]
WET = [7.7e-3, 2.5e-3, 3e-4, 1e-5, 4e-6, 4.5e-6, 5e-6, 5.2e-6, 5.2e-6, 4e-6]
OZONE = [3e-8, 4e-8, 6e-8, 2e-7, 8e-7, 4.5e-6, 7.5e-6, 5e-6, 2e-6, 5e-7]


def same(x):
    return [x] * 10


def cool(ground):
    """A simple falling temperature with no ozone layer to warm the top."""
    return [max(round(ground * p ** .15), 165) for p in P]


WORLDS = {
    "earth": {"alive": True, "name": "Earth today", "ground": .2, "T": T_EARTH, "bar": 1.013,
              "gas": {"N2": same(.78), "O2": same(.21), "H2O": WET, "CO2": same(4.2e-4), "O3": OZONE, "CH4": same(1.9e-6)}},
    "young": {"alive": True, "name": "Earth 3 billion years ago", "ground": .15, "T": cool(289), "bar": 1.0,
              "gas": {"N2": same(.98), "O2": same(1e-9), "H2O": WET, "CO2": same(1e-2), "O3": same(1e-12), "CH4": same(1.6e-3)}},
    "venus": {"alive": False, "name": "Venus, above its clouds", "ground": .75, "T": cool(330), "bar": .3,
              "gas": {"N2": same(.035), "O2": same(1e-9), "H2O": same(3e-6), "CO2": same(.965), "O3": same(1e-10), "CH4": same(1e-12)}},
    "mars": {"alive": False, "name": "A big Mars", "ground": .2, "T": cool(230), "bar": .0065,
             "gas": {"N2": same(.027), "O2": same(1.6e-3), "H2O": same(1.5e-4), "CO2": same(.95), "O3": same(4e-8), "CH4": same(1e-12)}},
    "waterless": {"alive": False, "name": "A dead world full of oxygen", "ground": .25, "T": T_EARTH, "bar": 1.5,
                  "gas": {"N2": same(.45), "O2": same(.5), "H2O": same(1e-7), "CO2": same(.05), "O3": OZONE, "CH4": same(1e-12)}},
    "titan": {"alive": False, "name": "A cold world with methane", "ground": .2, "T": cool(150), "bar": 1.5,
              "gas": {"N2": same(.95), "O2": same(1e-12), "H2O": same(1e-9), "CO2": same(1e-8), "O3": same(1e-12), "CH4": same(.03)}},
}
SEARCHED = ("O2", "O3", "H2O", "CO2", "CH4")


def question(w, without=None):
    gases = [g for g in w["gas"] if g != without]
    n = len(gases)
    top = w["bar"]
    lines = ["<OBJECT>Exoplanet", "<OBJECT-NAME>Test", "<OBJECT-DIAMETER>12742", "<OBJECT-GRAVITY>9.81", "<OBJECT-GRAVITY-UNIT>g",
             "<OBJECT-STAR-DISTANCE>1.0", "<OBJECT-STAR-TYPE>G", "<OBJECT-STAR-TEMPERATURE>5772", "<OBJECT-STAR-RADIUS>1.0",
             "<OBJECT-SEASON>90", "<OBJECT-INCLINATION>90", "<GEOMETRY>Observatory", "<GEOMETRY-OBS-ALTITUDE>10", "<GEOMETRY-ALTITUDE-UNIT>pc",
             "<GENERATOR-RANGE1>0.25", "<GENERATOR-RANGE2>1.8", "<GENERATOR-RANGEUNIT>um", "<GENERATOR-RESOLUTION>140", "<GENERATOR-RESOLUTIONUNIT>RP",
             "<GENERATOR-RADUNITS>rif", "<GENERATOR-GAS-MODEL>Y", "<GENERATOR-CONT-MODEL>Y", "<GENERATOR-CONT-STELLAR>Y",
             "<GENERATOR-TELESCOPE>SINGLE", "<GENERATOR-DIAMTELE>6", "<GENERATOR-BEAM>1", "<GENERATOR-BEAM-UNIT>diffrac",
             f"<SURFACE-TEMPERATURE>{w['T'][0]}", f"<SURFACE-ALBEDO>{w['ground']}", f"<SURFACE-EMISSIVITY>{1 - w['ground']}",
             "<ATMOSPHERE-STRUCTURE>Equilibrium", f"<ATMOSPHERE-PRESSURE>{top}", "<ATMOSPHERE-PUNIT>bar", "<ATMOSPHERE-WEIGHT>28.97",
             f"<ATMOSPHERE-NGAS>{n}", "<ATMOSPHERE-GAS>" + ",".join(gases), "<ATMOSPHERE-TYPE>" + ",".join(f"HIT[{HITRAN[g]}]" for g in gases),
             "<ATMOSPHERE-ABUN>" + ",".join(["1"] * n), "<ATMOSPHERE-UNIT>" + ",".join(["scl"] * n),
             "<ATMOSPHERE-LAYERS-MOLECULES>" + ",".join(gases), "<ATMOSPHERE-LAYERS>10"]
    for i in range(10):
        lines.append(f"<ATMOSPHERE-LAYER-{i+1}>" + ",".join(str(x) for x in [P[i] / P[0] * top, w["T"][i], *(w["gas"][g][i] for g in gases)]))
    return "\n".join(lines)


def ask(client, text):
    r = client.post(URL, data={"type": "rad", "file": text})
    rows = [x.split() for x in r.text.splitlines() if x and not x.startswith("#")]
    a = np.array([[float(x[0]), float(x[1])] for x in rows]).T
    if a.shape[0] != 2 or len(a[0]) < 100:
        raise RuntimeError(r.text[:300])
    return a


def main():
    out = {"waves": None, "worlds": {}}
    with httpx.Client(timeout=60) as client:
        for key, w in WORLDS.items():
            waves, full = ask(client, question(w))
            out["waves"] = np.round(waves, 5).tolist()
            entry = {"light": full.round(6).tolist(), "without": {}}
            for g in SEARCHED:
                if max(w["gas"][g]) >= 1e-8:           # anything rarer leaves no mark
                    entry["without"][g] = ask(client, question(w, g))[1].round(6).tolist()
                    time.sleep(.3)
            out["worlds"][key] = entry
            print(w["name"], "average brightness", round(float(full.mean()), 4), "searched", *entry["without"])
    FILE.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()

"""Reads the downloaded star lists."""
import csv
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"


def nearby():
    """Every star Gaia has seen within about 326 light years."""
    with open(RAW / "gcns.csv", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))

    def col(name):
        return np.array([float(r[name]) if r[name] else np.nan for r in rows])

    return {"id": np.array([int(r["source_id"]) for r in rows]),
            "ra": col("ra"), "dec": col("dec"), "dist": col("dist_50") * 1000, "parallax": col("parallax"),
            "pmra": col("pmra"), "pmdec": col("pmdec"), "rv": col("adoptedrv"),
            "g": col("phot_g_mean_mag"), "colour": col("phot_bp_mean_mag") - col("phot_rp_mean_mag"),
            "dead": col("wd_prob")}


def bright():
    """The stars you can see with your eyes, and many more, from the Hipparcos satellite."""
    out = []
    with open(RAW / "hip.tsv", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) == 8 and p[0].strip().isdigit():
                out.append([float(x) if x.strip() else np.nan for x in p])
    a = np.array(out).T
    return dict(zip(("hip", "ra", "dec", "plx", "pmra", "pmdec", "mag", "bv"), a))


def study():
    """The published table: star id to (year it enters, year it leaves), counted from 2016."""
    out = {}
    with open(RAW / "etz1.txt", encoding="utf-8") as f:
        for line in f:
            if line[24:43].strip().isdigit() and len(line) > 230:
                try:
                    out[int(line[24:43])] = (int(line[199:204]), int(line[208:213]))
                except ValueError:
                    pass
    return out

"""Turns the raw star lists into the files the page needs. Run: python -m sky.build

sky.bin holds one row of 8 numbers for each star: x y z in light years, movement in light years
a year, how bright it really is, and its colour. Row 0 is the Sun.
"""
import csv
import json

import numpy as np

from .catalogue import RAW, ROOT, bright, nearby
from .zone import EPOCH, place, speed, windows

LY = 3.261564
YEARS = np.arange(-3000, 7001, 10)
EDGE = 100                  # parsecs, 326 light years. Past this Gaia's nearby list has holes, so we don't judge
OUT = ROOT / "data"


def close_pairs(a, b, limit_deg):
    """For each star in a, the nearest star in b, or -1. Sorted by height, so it stays quick."""
    order = np.argsort(b[2])
    z = b[2][order]
    limit = 2 * np.sin(np.radians(limit_deg) / 2)
    lo, hi = np.searchsorted(z, a[2] - limit), np.searchsorted(z, a[2] + limit)
    best = np.full(a.shape[1], -1)
    for i in range(a.shape[1]):
        if hi[i] > lo[i]:
            near = order[lo[i]:hi[i]]
            d = ((b[:, near] - a[:, i:i+1]) ** 2).sum(0)
            j = d.argmin()
            if d[j] < limit * limit:
                best[i] = near[j]
    return best


def unit(p):
    return p / np.linalg.norm(p, axis=0)


def main():
    g, h = nearby(), bright()
    gpos, gvel = place(g["ra"], g["dec"], g["dist"]), speed(g["ra"], g["dec"], g["dist"], g["pmra"], g["pmdec"], g["rv"])

    # Hipparcos distances beyond about 1500 light years are guesses, so they are capped at 6500
    h["plx"][np.isin(h["hip"], (71681, 71683))] = 750.81      # Alpha Centauri, newer measurement (Akeson et al. 2021)
    dist = np.where(h["plx"] > .5, 1000 / np.maximum(h["plx"], .5), 2000.0)
    hpos, hvel = place(h["ra"], h["dec"], dist), speed(h["ra"], h["dec"], dist, h["pmra"], h["pmdec"])
    hpos = hpos + hvel * (EPOCH - 1991.25)

    # the same star is often in both lists, and then Gaia's better measurement is used
    twin = close_pairs(unit(hpos), unit(gpos), 4 / 3600)
    faint = np.array([twin[i] >= 0 and abs(g["g"][twin[i]] - h["mag"][i]) > 2.5 for i in range(len(twin))])
    twin[faint] = -1
    only_h = twin < 0

    absg = g["g"] - 5 * np.log10(g["dist"] / 10)
    absh = h["mag"] - 5 * np.log10(dist / 10)
    absg = np.where(np.isfinite(absg), absg, 16)
    gcol = np.nan_to_num(g["colour"], nan=2.5)
    hcol = np.nan_to_num(h["bv"], nan=.6) * 1.25          # close enough to Gaia's colour scale for drawing

    def table(pos, vel, mag, col):
        return np.vstack([pos * LY, vel * LY, mag, col]).T.astype("<f4")

    sun = np.array([[0, 0, 0, 0, 0, 0, 4.83, .82]], "<f4")
    rows = np.vstack([sun, table(gpos, gvel, absg, gcol), table(hpos[:, only_h], hvel[:, only_h], absh[only_h], hcol[only_h])])
    rows.tofile(OUT / "sky.bin")

    # who can see Earth cross the Sun, and when. Bright stars from the older list count too
    allpos, allvel = np.hstack([gpos, hpos[:, only_h]]), np.hstack([gvel, hvel[:, only_h]])
    near = np.flatnonzero(np.linalg.norm(allpos, axis=0) <= EDGE)
    who, seen = windows(allpos[:, near], allvel[:, near], YEARS)
    still_who, still = windows(allpos[:, near], allvel[:, near], YEARS, tipping=False)

    # where each Hipparcos number ended up, for names and constellation lines
    hip_row = {}
    extra = 1 + len(g["id"])
    for i, n in enumerate(h["hip"].astype(int)):
        if only_h[i]:
            hip_row[n] = extra
            extra += 1
        else:
            hip_row[n] = 1 + int(twin[i])
    gaia_row = {int(i): 1 + k for k, i in enumerate(g["id"])}

    names = name_stars(gpos, hip_row)
    planets = {}
    with open(RAW / "planets.csv", encoding="utf-8") as f:
        for p in csv.DictReader(f):
            gid = p["gaia_dr3_id"].split()[-1] if p["gaia_dr3_id"] else ""
            row = gaia_row.get(int(gid)) if gid.isdigit() else None
            if row:
                names.setdefault(row, p["hostname"])
                planets.setdefault(row, []).append([p["pl_name"], num(p["pl_rade"]), num(p["pl_orbper"]), num(p["pl_eqt"])])

    zone = [[1 + int(near[k]), *spans(seen[:, j])] for j, k in enumerate(who)]
    counts = {"tipping": seen.sum(1).tolist(), "still": still.sum(1).tolist(), "ever_tipping": len(who), "ever_still": len(still_who)}
    lines = []
    sky = json.loads((RAW / "lines.json").read_text(encoding="utf-8"))
    for c in sky["constellations"]:
        parts = [[hip_row[x] for x in part if isinstance(x, int) and x in hip_row] for part in c["lines"]]
        lines.append({"name": c["common_name"].get("english", c["common_name"].get("native", "")),
                      "latin": c["common_name"].get("native", ""), "lines": [p for p in parts if len(p) > 1]})
    out = {"stars": len(rows), "names": {str(k): v for k, v in sorted(names.items())}, "planets": {str(k): v for k, v in planets.items()},
           "zone": zone, "lines": lines, "counts": counts, "years": [int(YEARS[0]), int(YEARS[-1]), 10]}
    (OUT / "sky.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"{len(rows)} stars, {len(names)} names, {len(planets)} with planets, {len(zone)} in the strip at some time, {len(lines)} constellations")


def num(x):
    return round(float(x), 3) if x else None


def spans(seen):
    """First and last year in the strip. If a star starts or ends outside our 10,000 years, that is the edge."""
    y = YEARS[seen]
    return int(y[0]), int(y[-1])


def name_stars(gpos, hip_row):
    """Proper names like Vega, then Gliese numbers for close stars that have nothing better."""
    names, small, where = {}, [], []
    with open(RAW / "hyg.csv", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["proper"] == "Sol":
                continue
            best = r["proper"] or (f'{GREEK.get(r["bayer"].split("-")[0], "")} {r["con"]}'.strip() if r["bayer"] and GREEK.get(r["bayer"].split("-")[0]) else "")
            hip = int(float(r["hip"])) if r["hip"] else None
            if hip in hip_row:
                if best or (float(r["dist"]) < 100 and r["gl"]):
                    names.setdefault(hip_row[hip], best or r["gl"].strip())
            elif r["proper"] or r["gl"]:
                small.append(r["proper"] or r["gl"].strip())
                d = float(r["dist"])
                pm = place(np.array([float(r["ra"]) * 15]), np.array([float(r["dec"])]), d)
                v = speed(np.array([float(r["ra"]) * 15]), np.array([float(r["dec"])]), d, float(r["pmra"]), float(r["pmdec"]))
                where.append((pm + v * 16)[:, 0])
    match = close_pairs(unit(np.array(where).T), unit(gpos), 20 / 3600)
    for name, m in zip(small, match):
        if m >= 0:
            names.setdefault(1 + int(m), name)
    return names


GREEK = dict(zip("Alp Bet Gam Del Eps Zet Eta The Iot Kap Lam Mu Nu Xi Omi Pi Rho Sig Tau Ups Phi Chi Psi Ome".split(),
                 "Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau Upsilon Phi Chi Psi Omega".split()))

if __name__ == "__main__":
    main()

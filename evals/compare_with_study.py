"""Checks our star strip against the published one (Kaltenegger & Faherty, Nature 594, 505, 2021).

First with Earth's orbit held still, like the study's method describes, then with the slow tipping of
Earth's orbit included. Run: python -m evals.compare_with_study
"""
import numpy as np

from sky.catalogue import nearby, study
from sky.zone import EPOCH, place, speed, windows

s, theirs = nearby(), study()
pos, vel = place(s["ra"], s["dec"], s["dist"]), speed(s["ra"], s["dec"], s["dist"], s["pmra"], s["pmdec"])
years = np.arange(-5000, 5001, 10)
print(f"the study lists {len(theirs)} stars, we have {np.isin(list(theirs), s['id']).sum()} of them in our catalogue")
within = s["parallax"] >= 10
for name, tipping in (("orbit held still", False), ("orbit tipping", True)):
    who, seen = windows(pos, vel, EPOCH + years, tipping)
    ours = {s["id"][k]: years[seen[:, j]][[0, -1]] for j, k in enumerate(who)}
    both = set(ours) & set(theirs)
    enter = np.array([abs(ours[i][0] - theirs[i][0]) for i in both])
    leave = np.array([abs(ours[i][1] - theirs[i][1]) for i in both])
    n100 = within[who].sum()
    print(f"\n{name}: {len(ours)} stars, {n100} with a measured parallax of 10 or more")
    print(f"  now {seen[500].sum()}, in both lists {len(both)}, only in the study {len(set(theirs) - set(ours))}")
    print(f"  enter year differs by {np.median(enter):.0f} (middle), {np.mean(enter < 50):.0%} within 50 years")
    print(f"  leave year differs by {np.median(leave):.0f} (middle), {np.mean(leave < 50):.0%} within 50 years")

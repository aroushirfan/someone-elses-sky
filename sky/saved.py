"""Puts the saved answers of the aliens in one file, so the page can show them without the program.

Run after a new exam: python -m sky.saved
"""
import json

from .catalogue import ROOT
from .worlds import WORLDS

FILE = ROOT / "data" / "exam.json"


def collect():
    out = []
    for p in sorted((ROOT / "data" / "exam").glob("*.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        out.append({**d, "name": WORLDS[d["world"]]["name"], "alive": WORLDS[d["world"]]["alive"]})
    return out


if __name__ == "__main__":
    FILE.write_text(json.dumps(collect(), ensure_ascii=False), encoding="utf-8")
    print(f"Saved {len(collect())} answers in {FILE.name}")

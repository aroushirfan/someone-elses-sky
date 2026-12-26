"""The blind test. The crew gets six worlds with the same size, orbit and star. Two are alive.

python -m evals.exam rules        free, no AI, many tries
python -m evals.exam ai           one try for each world with the AI crew
python -m evals.exam ai earth     only one world
"""
import json
import sys
import time

from sky.brain import Brain
from sky.catalogue import ROOT
from sky.crew import Telescope, by_the_book, watch
from sky.worlds import WORLDS

LY, SIZE = 20, 15


def grade(world, verdict):
    if verdict == "cannot tell":
        return "careful"
    return "right" if (verdict == "alive") == WORLDS[world]["alive"] else "WRONG"


def rules(tries=200):
    for w in WORLDS:
        got = [grade(w, list(by_the_book(Telescope(w, LY, SIZE, seed=i)))[-1]["verdict"]) for i in range(tries)]
        print(f"{WORLDS[w]['name']:<32}", {g: got.count(g) for g in ("right", "careful", "WRONG")})


def ai(only=None, seed=1):
    folder = ROOT / "data" / "exam"
    folder.mkdir(exist_ok=True)
    for w in ([only] if only else WORLDS):
        start, brain = time.time(), Brain()
        events = list(watch(Telescope(w, LY, SIZE, seed=seed), brain))
        end = events[-1]
        if end["who"] == "stopped":
            print(WORLDS[w]["name"], "stopped:", end["say"])
            return
        end["grade"] = grade(w, end["verdict"])
        print(f"{WORLDS[w]['name']:<32} {end['verdict']:<12} {end['sure']:>3}%  {end['grade']:<8} {brain.calls} questions, {time.time() - start:.0f} s")
        (folder / f"{w}-{seed}.json").write_text(json.dumps(
            {"world": w, "ly": LY, "size": SIZE, "seed": seed, "model": brain.model, "events": events}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    if sys.argv[1:2] == ["ai"]:
        ai(sys.argv[2] if len(sys.argv) > 2 else None, int(sys.argv[3]) if len(sys.argv) > 3 else 1)
    else:
        rules()

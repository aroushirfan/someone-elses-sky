"""Three alien astronomers look at one far away dot and decide if anything lives there.

The Keeper owns the telescope time and chooses what to measure. The Finder argues that the dot is
alive. The Doubter argues that it is dead. Then the Keeper decides.

They only ever get numbers from the telescope code. They are never told which planet it is.
"""
import random

from . import telescope as tel
from .brain import Tired

NIGHTS = 40
ROUNDS = 6
LONGEST = 12                # nights in one look, so nobody spends everything on the first idea
VERDICTS = ("alive", "dead", "cannot tell")
GAS_NAMES = {"O2": "oxygen", "O3": "ozone", "H2O": "water vapour", "CO2": "carbon dioxide", "CH4": "methane"}

WORLD = ("You are an astronomer of a people who live on a planet around another star. You have never left home. "
         "Your crew studies one faint dot next to a far away yellow star. The dot is a planet of rock, as wide as 0.9% of "
         "its star, and gets enough warmth for liquid water if its air is right. Marks in its light tell which gases its air has. "
         "A mark counts as real only if it is at least 5 times the noise. Below 5 it may be chance. "
         "Use short, simple, everyday words. No jargon. Never use a dash in a sentence. ")
KEEPER = WORLD + ("You are the Keeper. You own the telescope time. Three colour ranges can be measured, one at a time: "
                  "violet (shows ozone), red (shows oxygen and water vapour), heat (shows carbon dioxide, methane and water vapour). "
                  "One look is 12 nights at most. Strong marks show after 2 or 3 nights, so glance at every colour first, and then spend "
                  "what is left on the mark that would change your answer. The notes tell you how many more nights a weak mark needs. "
                  'Answer in JSON: {"why": "one or two sentences", "look": "violet" or "red" or "heat" or "stop", "nights": whole number}. '
                  "Say stop only when more looking would not change your mind, or nothing useful is left.")
FINDER = WORLD + ("You are the Finder. You want this dot to be alive. Make the strongest honest case from the real marks only. "
                  'Answer in JSON: {"say": "two or three sentences"}.')
DOUBTER = WORLD + ("You are the Doubter. You think this dot is dead until the light forces you to think otherwise. "
                   "Answer the Finder. Explain the same marks without life if that is honestly possible, and say it plainly if it is not. "
                   'Answer in JSON: {"say": "two or three sentences"}.')
JUDGE = WORLD + ("You are the Keeper and now you decide. Wrongly telling your people that they are not alone is a serious mistake. "
                 "So is missing living neighbours. Dead means you looked well enough and no gas needs life to explain it. "
                 "Cannot tell is only for when a mark that matters is still unfinished. Think about which gases could last together for long without something making them again. "
                 'Answer in JSON: {"verdict": "alive" or "dead" or "cannot tell", "sure": 0 to 100, "why": "two or three sentences", '
                 '"message": "one sentence to tell your people"}.')


class Telescope:
    """Keeps the running result. More nights on the same colours add up, and every look has real noise."""

    def __init__(self, world, ly, size, nights=NIGHTS, seed=None):
        self.world, self.ly, self.size, self.left, self.total = world, ly, size, nights, nights
        self.dice = random.Random(seed)
        self.sums, self.spent = {}, dict.fromkeys(tel.BANDS, 0)

    def look(self, band, nights):
        nights = max(1, min(int(nights), self.left))
        self.left -= nights
        self.spent[band] += nights
        _, noise, usable = tel.measure(self.world, self.ly, self.size, nights * tel.NIGHT)
        usable = usable & tel.band_mask(band)
        blocked = not usable.any()
        out = {}
        for gas in SHOWS[band]:
            if blocked:
                break
            mark = tel.strength(self.world, gas, noise, usable) + self.dice.gauss(0, 1)
            total, n = self.sums.get((band, gas), (0.0, 0))
            total, n = total + mark * nights ** .5, n + nights
            self.sums[band, gas] = (total, n)
            out[gas] = round(total / n ** .5, 1)
        return {"band": band, "nights": nights, "blocked": blocked, "marks": out}

    def best(self):
        """The clearest mark of each gas so far."""
        out = {}
        for (_, gas), (total, n) in self.sums.items():
            out[gas] = max(out.get(gas, -9), round(total / n ** .5, 1))
        return out


SHOWS = {"violet": ["O3"], "red": ["O2", "H2O"], "heat": ["CO2", "CH4", "H2O"]}


def more_nights(scope, gas):
    """If this mark is real, how much more looking makes it certain? Noise falls with the square root of time."""
    band, n, x = max(((b, n, t / n ** .5) for (b, g), (t, n) in scope.sums.items() if g == gas), key=lambda r: r[2])
    return max(1, round(n * (tel.SURE / x) ** 2 - n))


def notes(scope):
    lines = [f"Nights left: {scope.left} of {scope.total}."]
    for band, n in scope.spent.items():
        lines.append(f"{band}: {n} nights so far" + ("" if n else ", not looked at yet"))
    best = scope.best()
    for gas in tel.GASES:
        if gas in best:
            x = best[gas]
            line = f"{GAS_NAMES[gas]}: {max(x, 0)} times the noise, " + ("REAL" if x >= tel.SURE else "not certain")
            if 1.5 <= x < tel.SURE:
                line += f", about {more_nights(scope, gas)} more nights would settle it if it is real"
            lines.append(line)
        else:
            lines.append(f"{GAS_NAMES[gas]}: never looked for")
    return "\n".join(lines)


def by_the_book(scope):
    """The same job without AI, as fixed rules. The AI crew has to beat this to be worth anything."""
    for band, nights in (("violet", 3), ("red", 5), ("heat", 32)):
        yield {"who": "rules", **scope.look(band, min(nights, scope.left) or 1)}
    b = {g: scope.best().get(g, 0) >= tel.SURE for g in tel.GASES}
    if b["CH4"] and (b["O2"] or b["O3"]):
        verdict, why = "alive", "Oxygen and methane destroy each other, so something must keep making them."
    elif b["CH4"] and b["CO2"] and b["H2O"]:
        verdict, why = "alive", "Methane with carbon dioxide on a wet world is hard to make without life."
    elif b["O2"] or b["O3"] or b["CH4"]:
        verdict, why = "dead", "One gas that could mean life, but its partner is missing."
    elif any(b.values()):
        verdict, why = "dead", "Air, but no gas that needs life."
    else:
        verdict, why = "cannot tell", "Nothing was clear enough."
    yield {"who": "verdict", "verdict": verdict, "sure": 60, "why": why, "message": "", "marks": scope.best()}


def watch(scope, brain):
    """Runs the AI crew and gives back one event at a time. If the AI can't go on, it says so and stops."""
    try:
        for _ in range(ROUNDS):
            if scope.left < 1:
                break
            plan = brain.ask(KEEPER, notes(scope))
            band = plan.get("look")
            if band == "stop" and any(scope.spent.values()):
                yield {"who": "keeper", "say": str(plan.get("why", ""))[:500], "look": None}
                break
            if band not in tel.BANDS:                  # a broken answer: take the colour with the fewest nights
                band = min(scope.spent, key=scope.spent.get)
            try:
                nights = int(plan.get("nights") or 5)
            except (TypeError, ValueError):
                nights = 5
            yield {"who": "keeper", "say": str(plan.get("why", ""))[:500], "look": band, "nights": max(1, min(nights, LONGEST, scope.left))}
            yield {"who": "telescope", **scope.look(band, min(nights, LONGEST)), "left": scope.left}
        facts = notes(scope)
        finder = str(brain.ask(FINDER, facts).get("say", ""))[:700]
        yield {"who": "finder", "say": finder}
        doubter = str(brain.ask(DOUBTER, f"{facts}\n\nThe Finder says: {finder}").get("say", ""))[:700]
        yield {"who": "doubter", "say": doubter}
        end = brain.ask(JUDGE, f"{facts}\n\nThe Finder says: {finder}\n\nThe Doubter says: {doubter}")
        yield check(end, scope)
    except Tired as e:
        yield {"who": "stopped", "say": str(e)}


def check(end, scope):
    """Code has the last word: nobody may say alive without at least one real mark of a gas that life makes."""
    verdict = end.get("verdict") if end.get("verdict") in VERDICTS else "cannot tell"
    marks = scope.best()
    real = [g for g in ("O2", "O3", "CH4") if marks.get(g, 0) >= tel.SURE]
    changed = verdict == "alive" and not real
    if changed:
        verdict = "cannot tell"
    try:
        sure = max(0, min(100, int(float(end.get("sure", 0)))))
    except (TypeError, ValueError):
        sure = 0
    return {"who": "verdict", "verdict": verdict, "sure": sure, "why": str(end.get("why", ""))[:700],
            "message": str(end.get("message", ""))[:300], "marks": marks, "changed_by_code": changed}

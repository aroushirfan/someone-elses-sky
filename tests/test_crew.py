"""The telescope and the crew, with a pretend AI, so no allowance is used."""
import pytest

from sky import crew, telescope as tel
from sky.brain import Tired


class Fake:
    def __init__(self, *answers): self.answers = list(answers)
    def ask(self, who, facts):
        a = self.answers.pop(0)
        if isinstance(a, Exception): raise a
        self.last = facts
        return a


END = {"verdict": "alive", "sure": 90, "why": "x", "message": "hi"}


def test_bigger_and_closer_is_easier():
    n = lambda ly, size: tel.nights_needed("earth", "O2", ly, size)
    assert n(20, 15) < n(20, 6) < n(40, 6)


def test_the_sun_hides_far_planets():
    assert tel.reach(100, 6) < tel.reach(20, 6)


def test_dead_worlds_have_no_life_marks():
    for world in ("venus", "mars"):
        scope = crew.Telescope(world, 20, 15, seed=1)
        scope.look("violet", 5); scope.look("red", 15); scope.look("heat", 20)
        assert all(scope.best()[g] < tel.SURE for g in ("O2", "O3", "CH4"))


def test_nights_run_out():
    scope = crew.Telescope("earth", 20, 15, nights=10, seed=1)
    scope.look("red", 99)
    assert scope.left == 0 and scope.spent["red"] == 10


def test_code_stops_a_false_alarm():
    scope = crew.Telescope("mars", 20, 15, seed=1)
    events = list(crew.watch(scope, Fake({"look": "red", "nights": 5}, {"look": "stop"}, {"say": "a"}, {"say": "b"}, END)))
    assert events[-1]["verdict"] == "cannot tell" and events[-1]["changed_by_code"]


def test_real_marks_may_count_as_alive():
    scope = crew.Telescope("earth", 20, 15, seed=1)
    events = list(crew.watch(scope, Fake({"look": "red", "nights": 10}, {"look": "stop"}, {"say": "a"}, {"say": "b"}, END)))
    assert events[-1]["verdict"] == "alive" and not events[-1]["changed_by_code"]


def test_strange_answers_do_not_break_it():
    scope = crew.Telescope("earth", 20, 15, seed=1)
    odd = [{"look": "blue", "nights": "many"}] * crew.ROUNDS
    events = list(crew.watch(scope, Fake(*odd, {}, {}, {"verdict": "maybe", "sure": "very"})))
    assert events[-1]["verdict"] == "cannot tell" and events[-1]["sure"] == 0


def test_one_look_is_not_everything():
    scope = crew.Telescope("earth", 20, 15, seed=1)
    events = list(crew.watch(scope, Fake({"look": "red", "nights": 40}, {"look": "stop"}, {}, {}, END)))
    assert events[1]["nights"] == crew.LONGEST


def test_tired_ai_says_so():
    events = list(crew.watch(crew.Telescope("earth", 20, 15), Fake(Tired("used up"))))
    assert events == [{"who": "stopped", "say": "used up"}]


def test_nobody_tells_them_which_planet():
    for text in (crew.KEEPER, crew.FINDER, crew.DOUBTER, crew.JUDGE, crew.notes(crew.Telescope("venus", 20, 15))):
        assert not any(w in text.lower() for w in ("venus", "mars", "titan", "earth"))

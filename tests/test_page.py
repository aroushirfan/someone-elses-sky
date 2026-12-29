"""The page must also work on GitHub Pages, where only plain files exist."""
import json
import re
import shutil
import subprocess

import pytest

from sky import telescope as tel
from sky.catalogue import ROOT
from sky.saved import FILE, collect


def test_saved_answers_are_up_to_date():
    assert json.loads(FILE.read_text(encoding="utf-8")) == collect()


def test_every_file_the_page_asks_for_exists():
    for path in re.findall(r'(?:src|href)="(web/[^"]+)"', (ROOT / "index.html").read_text(encoding="utf-8")):
        assert (ROOT / path).is_file(), path
    code = (ROOT / "web" / "main.js").read_text(encoding="utf-8")
    assert not re.search(r'fetch\(["`]/(?!api/crew)', code), "a path that starts with / breaks on GitHub Pages"


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_the_page_counts_like_the_program():
    pairs = [(ly, size) for ly in (4.3, 12, 19.7, 60, 150, 640) for size in (2.4, 6.5, 15, 100)]
    script = f"""import {{ readFileSync }} from "node:fs"; import {{ nightsNeeded }} from "./web/telescope.js";
const file = JSON.parse(readFileSync("data/worlds.json", "utf8"));
console.log(JSON.stringify({json.dumps(pairs)}.map(([ly, size]) => nightsNeeded(file, ly, size))));"""
    run = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True, check=True)
    for (ly, size), page in zip(pairs, json.loads(run.stdout)):
        for gas in tel.GASES:
            real = tel.nights_needed("earth", gas, ly, size)
            assert (page[gas] is None) == (real is None), (ly, size, gas)
            assert real is None or page[gas] == pytest.approx(real, rel=1e-6), (ly, size, gas)

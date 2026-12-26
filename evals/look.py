"""Takes pictures of the screens, to check them by eye. Uses the browser from the Five Strangers project.
Run: ../five-strangers/.venv/Scripts/python.exe evals/look.py FOLDER there|strip|phone"""
import sys
from playwright.sync_api import sync_playwright

out, part = sys.argv[1:3]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=d3d11", "--ignore-gpu-blocklist"])
    pg = b.new_page(viewport={"width": 390, "height": 800} if part == "phone" else {"width": 1440, "height": 900})
    bad = []
    pg.on("pageerror", lambda e: bad.append(str(e))); pg.on("console", lambda m: bad.append(m.text) if m.type == "error" else None)
    shot = lambda n: pg.screenshot(path=f"{out}/{part}-{n}.png")
    pg.goto("http://127.0.0.1:4350/"); pg.wait_for_selector(".pick button"); pg.wait_for_timeout(700); shot("0")
    if part == "strip":
        pg.click("#v-strip"); pg.wait_for_timeout(3500); shot("1"); pg.click("#v-exam"); pg.wait_for_timeout(2300); shot("2")
        pg.click(".test summary >> nth=0"); pg.wait_for_timeout(300); pg.evaluate("document.querySelector('#slip').scrollTop=420"); shot("3")
    else:
        pg.click("text=Asellus Australis"); pg.wait_for_timeout(3300); shot("fly1"); pg.wait_for_timeout(1900); shot("fly2")
        pg.wait_for_selector("text=Welcome to", timeout=60000); pg.wait_for_timeout(2000)
        for n in range(1, 6):
            shot(str(n))
            if n == 4:
                pg.click(".sizes button >> nth=2"); pg.wait_for_timeout(700); shot("4b")
            if n < 5:
                pg.click(".foot .go"); pg.wait_for_timeout(2600 if n == 2 else 1000)
    print(part, "errors:", bad or "none", "| sideways scroll:", pg.evaluate("document.documentElement.scrollWidth > innerWidth"))
    b.close()

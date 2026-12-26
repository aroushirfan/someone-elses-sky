"""Takes pictures of the screens, to check them by eye. Uses the browser from the Five Strangers project.
Run: ../five-strangers/.venv/Scripts/python.exe evals/look.py FOLDER there|strip|phone"""
import sys
from playwright.sync_api import sync_playwright

out, part = sys.argv[1:3]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=d3d11", "--ignore-gpu-blocklist"])
    size = {"width": 390, "height": 800} if part == "phone" else {"width": 1440, "height": 900}
    pg = b.new_page(viewport=size)
    bad = []
    pg.on("pageerror", lambda e: bad.append(str(e))); pg.on("console", lambda m: bad.append(m.text) if m.type == "error" else None)
    shot = lambda n: pg.screenshot(path=f"{out}/{part}-{n}.png")
    pg.goto("http://127.0.0.1:4350/"); pg.wait_for_selector(".pick button"); pg.wait_for_timeout(700); shot("1")
    if part in ("there", "phone"):
        pg.click("text=Asellus Australis"); pg.wait_for_timeout(4000); shot("2-flight")
        pg.wait_for_selector("text=You are at", timeout=60000); pg.wait_for_timeout(1500); shot("3-back")
        pg.evaluate("document.querySelector('#dip')?.scrollIntoView({block: 'start'})"); pg.wait_for_timeout(300); shot("4-dip")
    else:
        pg.click("#v-strip"); pg.wait_for_timeout(3500); now = pg.inner_text("#count"); shot("2-now")
        pg.evaluate("const y=document.querySelector('#year'); y.value=6900; y.oninput({target:y})"); pg.wait_for_timeout(400); a = pg.inner_text("#count"); shot("3-later")
        pg.check("#still"); pg.wait_for_timeout(400); print("stars in the strip: now", now, "| year 6900", a, "| orbit held still", pg.inner_text("#count"))
        pg.uncheck("#still"); pg.click("#v-exam"); pg.wait_for_timeout(2300); shot("4-exam")
    print(part, "errors:", bad or "none", "| sideways scroll:", pg.evaluate("document.documentElement.scrollWidth > innerWidth"))
    b.close()

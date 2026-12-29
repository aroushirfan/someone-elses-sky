"""The website, only on this computer. Run: python -m sky.app  then open http://127.0.0.1:4350"""
import json
import threading
import time

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .brain import Brain, Tired
from .catalogue import ROOT
from .crew import NIGHTS, Telescope, watch
from .worlds import WORLDS

PORT = 4350
HOME = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
RUNS = ROOT / "data" / "runs"
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(GZipMiddleware, minimum_size=2000)
job = {"id": 0, "running": False, "events": [], "info": {}}
lock = threading.Lock()


@app.middleware("http")
async def only_from_here(request: Request, call_next):
    """Other websites open in the same browser must not be able to start the crew."""
    origin = request.headers.get("origin")
    if request.headers.get("host") not in HOME or (origin and origin.removeprefix("http://") not in HOME):
        return FileResponse(ROOT / "web" / "no.txt", status_code=403)
    return await call_next(request)


class Wake(BaseModel):
    star: str = Field(max_length=60)
    ly: float = Field(ge=4, le=20000)
    size: float = Field(ge=1, le=200)
    mystery: bool = False


@app.post("/api/crew")
def wake(w: Wake):
    with lock:
        if job["running"]:
            raise HTTPException(409, "A crew is already working. Wait for their answer.")
        world = str(np.random.default_rng().choice(list(WORLDS))) if w.mystery else "earth"
        job.update(id=job["id"] + 1, running=True, events=[], info={"star": w.star, "ly": w.ly, "size": w.size, "mystery": w.mystery})
    threading.Thread(target=work, args=(world, w), daemon=True).start()
    return {"id": job["id"], "nights": NIGHTS}


def work(world, w):
    try:
        for event in watch(Telescope(world, w.ly, w.size), Brain()):
            if event["who"] == "verdict":
                event["world"], event["alive"] = WORLDS[world]["name"], WORLDS[world]["alive"]
            job["events"].append(event)
        if job["events"] and job["events"][-1]["who"] == "verdict":
            RUNS.mkdir(exist_ok=True)
            name = time.strftime("%Y%m%d-%H%M%S")
            (RUNS / f"{name}.json").write_text(json.dumps({"id": name, "world": world, **job["info"], "events": job["events"]}, indent=1), encoding="utf-8")
    except Tired as e:
        job["events"].append({"who": "stopped", "say": str(e)})
    except Exception as e:                       # the page must never wait forever
        job["events"].append({"who": "stopped", "say": f"something broke ({type(e).__name__})"})
    finally:
        job["running"] = False


@app.get("/api/crew")
def crew():
    return {**job, "events": list(job["events"])}


@app.get("/api/runs")
def runs():
    out = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(RUNS.glob("*.json"), reverse=True)[:12]] if RUNS.exists() else []
    return out


@app.get("/data/{name}")
def data(name: str):
    if name not in ("sky.bin", "sky.json", "worlds.json", "exam.json"):
        raise HTTPException(404)
    return FileResponse(ROOT / "data" / name, headers={"cache-control": "no-cache"})


@app.get("/")
def page():
    return FileResponse(ROOT / "index.html", headers={"cache-control": "no-cache"})


app.mount("/web", StaticFiles(directory=ROOT / "web"))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")

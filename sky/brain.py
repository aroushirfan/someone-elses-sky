"""The only place that talks to the AI. It counts every call and stops at the limit."""
import json
import os
import time

from dotenv import load_dotenv

from .catalogue import ROOT

BASE = "https://api.groq.com/openai/v1"
MODEL = "openai/gpt-oss-20b"


class Tired(RuntimeError):
    """The free allowance is used up, or the limit for this run is reached."""


class Brain:
    def __init__(self, client=None, most=12):
        if client is None:
            from openai import OpenAI
            load_dotenv(ROOT / ".env")
            key = os.environ.get("LLM_API_KEY")
            if not key:
                raise Tired("there is no AI key in the .env file")
            client = OpenAI(api_key=key, base_url=os.environ.get("LLM_BASE_URL", BASE), timeout=40, max_retries=0)
        self.client, self.most = client, most
        self.model = os.environ.get("LLM_MODEL", MODEL)
        self.calls = self.tokens = 0

    def ask(self, who, facts):
        """Returns a dict. A broken answer is asked for once more, then it counts as an empty one."""
        for attempt in range(3):
            if self.calls >= self.most:
                raise Tired("this crew has used all its questions")
            self.calls += 1
            try:
                r = self.client.chat.completions.create(
                    model=self.model, temperature=.4, max_tokens=1400, response_format={"type": "json_object"},
                    messages=[{"role": "system", "content": who}, {"role": "user", "content": facts}])
            except Exception as e:
                code = getattr(e, "status_code", None)
                if code == 429:
                    self.calls -= 1
                    wait = float(e.response.headers.get("retry-after", 20))
                    if wait > 65 or attempt == 2:
                        raise Tired("the free AI allowance is used up for now") from e
                    time.sleep(wait + 1)
                    continue
                if code == 400 and attempt < 2:
                    continue
                raise Tired(f"the AI service did not answer ({type(e).__name__})") from e
            self.tokens += r.usage.total_tokens if r.usage else 0
            out = read(r.choices[0].message.content)
            if out:
                return out
        return {}


def read(text):
    text = text or ""
    try:
        out = json.loads(text[text.find("{"):text.rfind("}") + 1])
        return out if isinstance(out, dict) else {}
    except ValueError:
        return {}

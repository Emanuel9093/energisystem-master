"""Kollar om studieplanerna på uu.se har ändrats.

Körs en gång i månaden av .github/workflows/watch-plans.yml. För varje sida sparas
texten i data/plan-watch/<id>.txt. Skiljer den sig från förra gången skrivs
ändringen in i data/plan-watch.json, och sidan visar då en röd lampa för
administratörer.

Kör lokalt: python scripts/watch_plans.py
"""

import datetime
import difflib
import html
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SNAP = DATA / "plan-watch"
STATE = DATA / "plan-watch.json"

PAGES = [
    {
        "id": "es-studieplan",
        "name": "Studieplan, Civilingenjörsprogrammet i energisystem",
        "url": "https://www.uu.se/utbildning/studieplan?query=10067",
        # Texten mellan de här raderna jämförs. Menyer och sidfot räknas inte.
        "start": "Civilingenjörsprogrammet i energisystem",
        "end": "* Obligatorisk",
    },
    {
        "id": "i-studieplan",
        "name": "Studieplan, Civilingenjörsprogrammet i industriell ekonomi",
        "url": "https://www.uu.se/utbildning/studieplan?query=aec2f35d-04f4-4a33-9a54-44d67d940e26",
        "start": "Civilingenjörsprogrammet i industriell ekonomi",
        "end": "Utbildningsplan",
    },
]

MAX_LINES = 40  # så många ändrade rader sparas för att visas på sidan


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (studieplansbevakning)"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def page_text(raw, start, end):
    raw = re.sub(r"(?s)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    text = html.unescape(re.sub(r"<[^>]+>", "\n", raw)).replace("\xa0", " ")
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.splitlines()]
    lines = [l for l in lines if l]
    try:
        i = next(i for i, l in enumerate(lines) if l == start)
        j = next(j for j in range(i, len(lines)) if lines[j] == end)
    except StopIteration:
        raise RuntimeError(f"Hittade inte '{start}' eller '{end}' på sidan. Har sidan byggts om?")
    return "\n".join(lines[i : j + 1]) + "\n"


def main():
    SNAP.mkdir(parents=True, exist_ok=True)
    state = json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {"pages": {}}
    today = datetime.date.today().isoformat()
    state["checked_at"] = today
    failed = False

    for p in PAGES:
        entry = state["pages"].setdefault(p["id"], {})
        entry.update(name=p["name"], url=p["url"])
        try:
            new = page_text(fetch(p["url"]), p["start"], p["end"])
        except Exception as e:  # sidan nere eller ombyggd: visa felet, men behåll förra bilden
            entry["error"] = str(e)
            failed = True
            print(f"{p['id']}: {e}", file=sys.stderr)
            continue
        entry.pop("error", None)
        snap = SNAP / f"{p['id']}.txt"
        old = snap.read_text(encoding="utf-8") if snap.exists() else None
        if old is None:
            print(f"{p['id']}: första bilden sparad")
        elif old != new:
            diff = [
                l for l in difflib.unified_diff(old.splitlines(), new.splitlines(), lineterm="", n=0)
                if l[:1] in "+-" and not l.startswith(("+++", "---"))
            ]
            entry["changed_at"] = today
            entry["diff"] = diff[:MAX_LINES]
            entry["diff_more"] = max(0, len(diff) - MAX_LINES)
            print(f"{p['id']}: ändrad, {len(diff)} rader")
        else:
            print(f"{p['id']}: oförändrad")
        snap.write_text(new, encoding="utf-8")

    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

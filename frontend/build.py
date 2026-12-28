#!/usr/bin/env python3
"""Write frontend/stores.json for the web page from the skill's stores.csv, fees included.

  python3 frontend/build.py [output file]

The page has no server: it loads this file and searches it in the browser. Fees come from the skill's fee.py, worked out here
for each whole hour, so the price rules exist once. The place search is a port of find.py: frontend/search.test.mjs compares the two.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "skills" / "starbucks-parking" / "scripts"))
from fee import fee  # noqa: E402
from find import COLLECTED, load  # noqa: E402

HOURS = (1, 2, 3, 4, 5, 6)
TEXT = ("name", "sido", "gugun", "dong", "address", "parkingType", "freeMinutes", "note")


def store(row: dict) -> dict:
    return {
        "id": row["storeCode"],
        **{k: row[k] for k in TEXT},
        "lat": float(row["lat"]),
        "lng": float(row["lng"]),
        "fees": [fee(row, h * 60) for h in HOURS],  # null: the note does not settle the price
    }


if __name__ == "__main__":
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "stores.json"
    data = {"collected": COLLECTED, "hours": HOURS, "stores": [store(r) for r in load()]}
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out}: {len(data['stores'])} stores")

#!/usr/bin/env python3
"""Find Starbucks Korea stores with parking near a place.

  find.py --near 공덕                       stores around 공덕 (구 name, then store name, then dong/address)
  find.py --near 판교 --type free --min-hours 2
  find.py --lat 37.544 --lng 126.951 --radius 1.5
  find.py --near 강남역 --stay 3            fee for 3 hours, cheapest first
  find.py --name 강남세곡DT                 one store's parking note
"""
from __future__ import annotations  # "float | None" on Python 3.9 (macOS system python)

import argparse
import csv
import math
import statistics
import sys
from functools import lru_cache
from pathlib import Path

from fee import fee

CSV = Path(__file__).resolve().parent.parent / "stores.csv"
COLLECTED = (CSV.parent / "collected-at.txt").read_text(encoding="utf-8").strip()
TYPES = {
    "any": {"FREE", "VALIDATION", "PAID", "UNKNOWN"},  # parking exists (drops 주차 불가)
    "free": {"FREE", "VALIDATION"},  # free, or free with a purchase / registration
    "free-only": {"FREE"},  # free without conditions
    "all": {"FREE", "VALIDATION", "PAID", "UNKNOWN", "UNAVAILABLE"},
}


def km(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> float:
    p = math.pi / 180
    h = math.sin((b_lat - a_lat) * p / 2) ** 2 + math.cos(a_lat * p) * math.cos(b_lat * p) * math.sin((b_lng - a_lng) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def norm(s: str) -> str:
    return s.replace(" ", "").lower()


def free_ok(row: dict, min_hours: float | None) -> bool:
    if not min_hours:  # None or 0: no time condition (the header prints none either)
        return True
    m = row["freeMinutes"]
    return m == "unlimited" or (m.isdigit() and int(m) >= min_hours * 60)


def free_label(m: str) -> str:
    if m == "unlimited":
        return "시간 제한 없음"
    if not m:
        return ""
    h, r = divmod(int(m), 60)
    return "무료 최대 " + " ".join(p for p in (f"{h}시간" if h else "", f"{r}분" if r else "") if p)


@lru_cache(maxsize=1)  # the MCP server keeps running; the CSV is a fixed snapshot
def load() -> list[dict]:
    with CSV.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def query(s: str) -> str:
    """What the user typed, without the words every store shares: "스타벅스 공덕점" → "공덕"."""
    q = " ".join(s.replace("스타벅스", " ").split()).removesuffix("점").strip()
    if not q:
        raise ValueError(f"'{s}'에 찾을 이름이 없습니다. 매장 이름 일부나 동·구를 넣으세요.")
    return q


def area(r: dict) -> str:
    return norm(r["dong"] + r["gugun"] + r["address"])


def center(rows: list[dict]) -> tuple[float, float, list[float]]:
    lat = statistics.median(float(r["lat"]) for r in rows)
    lng = statistics.median(float(r["lng"]) for r in rows)
    return lat, lng, [km(lat, lng, float(r["lat"]), float(r["lng"])) for r in rows]


def locate(rows: list[dict], near: str) -> list[dict]:
    """Stores whose center stands for the place. First rule that matches wins; [] if none does."""
    text = query(near)
    q = norm(text)
    *before, last = text.lower().split()
    # A 구/시/군 by its full name, so 마포구 is the district and not the one store named 마포구청역
    gu = [r for r in rows if r["gugun"].split()[-1] == last and all(t in norm(r["sido"]) + area(r) for t in before)]
    sidos = sorted({r["sido"] for r in gu})
    if len(sidos) > 1:
        raise ValueError(f"'{near}'는 여러 시도에 있습니다({', '.join(sidos)}). '{sidos[0]} {last}'처럼 시도를 붙이세요.")
    if gu:
        return gu
    hits = [r for r in rows if q in norm(r["name"])] or [r for r in rows if q in area(r)]
    if hits:
        return hits
    station = len(last) > 2 and last.endswith("역")
    word = last[:-1] if station else last  # 공덕역 → 공덕, looked up in store names only
    hits = [
        r for r in rows
        if word in norm(r["name"]) + ("" if station else area(r)) and all(w in norm(r["sido"] + r["name"]) + area(r) for w in before)
    ]
    if station and hits and statistics.median(center(hits)[2]) > 2:
        return []  # the name is a whole city (인천역 → 인천): its center is not the station
    return hits


def fee_line(row: dict, stay_hours: float) -> str:
    won = fee(row, math.ceil(stay_hours * 60))
    if won is None:
        return f"   {stay_hours:g}시간 주차비: 계산 못 함 (원문 확인)"
    return f"   {stay_hours:g}시간 주차비: " + (f"약 {won:,}원" if won else "0원") + " (무료 조건을 다 채웠을 때, 원문의 단가로 계산)"


def show(i: int, row: dict, dist: float | None, stay_hours: float | None = None) -> list[str]:
    free = free_label(row["freeMinutes"])
    head = f"{i}. 스타벅스 {row['name']}점" + (f" ({dist:.1f}km)" if dist is not None else "")
    return [
        f"{head} — {row['parking']}" + (f" · {free}" if free else ""),
        *([fee_line(row, stay_hours)] if stay_hours else []),
        f"   주소: {row['address']}",
        f"   주차 안내 원문: {row['note']}",
        f"   네이버 지도: {row['naverMap']}",
    ]


def search(
    near: str | None = None,
    lat: float | None = None,
    lng: float | None = None,
    name: str | None = None,
    parking_type: str = "any",
    min_hours: float | None = None,
    radius_km: float = 2.0,
    limit: int = 10,
    stay_hours: float | None = None,
) -> tuple[str, bool]:
    """(result text, found the place or store). Raises ValueError on input that cannot be searched."""
    if limit < 1:
        raise ValueError("limit은 1 이상이어야 합니다.")
    if not 0 < radius_km <= 500:  # also rejects nan
        raise ValueError("radius는 0보다 크고 500 이하인 km 값이어야 합니다.")
    if min_hours is not None and not min_hours >= 0:
        raise ValueError("min_hours는 0 이상이어야 합니다.")
    if stay_hours is not None and not 0 < stay_hours <= 24:
        raise ValueError("stay_hours는 0보다 크고 24 이하여야 합니다.")
    rows = load()

    if name:
        q = norm(query(name))
        found = [r for r in rows if q in norm(r["name"])]
        out = [f"데이터 기준일: {COLLECTED} · '{name}' 이름이 들어간 매장 {len(found)}곳 (주차 안내가 있는 매장만 데이터에 있음)"]
        for i, r in enumerate(found[:limit], 1):
            out += show(i, r, None, stay_hours)
        return "\n".join(out), bool(found)

    out = []
    if lat is not None and lng is not None:
        if not (33 <= lat <= 39 and 124 <= lng <= 132):
            raise ValueError(f"좌표 {lat}, {lng}는 한국 밖입니다. 위도(33~39)와 경도(124~132) 순서를 확인하세요.")
        origin = f"좌표 {lat}, {lng}"
    elif lat is not None or lng is not None:
        raise ValueError("lat과 lng는 함께 넣어야 합니다.")
    elif near:
        matches = locate(rows, near)
        if not matches:
            return f"'{near}'와 맞는 매장 이름·동·주소가 없음. 그 장소의 위도·경도를 --lat --lng로 넣어 다시 실행하세요.", False
        q = norm(query(near).split()[-1])
        unavailable = [r["name"] for r in matches if q in norm(r["name"]) and r["parkingType"] == "UNAVAILABLE"]
        if unavailable and parking_type != "all":  # say it: the store asked about would silently be missing below
            more = f" 외 {len(unavailable) - 5}곳" if len(unavailable) > 5 else ""
            out.append(f"이름이 맞지만 주차 불가라 아래 목록에서 뺀 매장: {', '.join(unavailable[:5])}{more}")
        lat, lng, dists = center(matches)
        origin = f"'{near}' 매칭 {len(matches)}곳의 중심"
        if max(dists) > 15:
            regions = sorted({f"{r['sido']} {r['gugun']}" for r in matches})
            out.append(f"주의: '{near}'가 여러 지역에 걸침({', '.join(regions[:6])}). 더 구체적인 이름이나 --lat --lng를 쓰세요.")
    else:
        raise ValueError("near, lat+lng, name 중 하나가 필요합니다.")

    by_distance = sorted(((km(lat, lng, float(r["lat"]), float(r["lng"])), r) for r in rows), key=lambda x: x[0])
    in_radius = [(d, r) for d, r in by_distance if d <= radius_km]
    hits = [(d, r) for d, r in in_radius if r["parkingType"] in TYPES[parking_type] and free_ok(r, min_hours)]
    if stay_hours:  # cheapest first, then nearest; stores whose fee is not known come last
        fees = {r["storeCode"]: fee(r, math.ceil(stay_hours * 60)) for _, r in hits}
        hits.sort(key=lambda x: math.inf if fees[x[1]["storeCode"]] is None else fees[x[1]["storeCode"]])
    out.append(f"데이터 기준일: {COLLECTED}")
    out.append(f"기준: {origin} · 반경 {radius_km}km · 조건: {parking_type}" + (f", 무료 {min_hours}시간 이상" if min_hours else ""))
    out.append(f"반경 안 주차 안내 매장 {len(in_radius)}곳 중 조건에 맞는 곳 {len(hits)}곳 ({f'{stay_hours:g}시간 주차비 싼 순' if stay_hours else '가까운 순'})\n")
    for i, (d, r) in enumerate(hits[:limit], 1):
        out += show(i, r, d, stay_hours)
    if not hits:
        out.append("조건에 맞는 매장이 없음. --radius를 늘리거나 --type/--min-hours를 완화해 보세요.")
    return "\n".join(out), True


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--near", help="place: store-name fragment, station, dong or gu (공덕, 공덕역, 성수동, 서울 중구)")
    ap.add_argument("--lat", type=float)
    ap.add_argument("--lng", type=float)
    ap.add_argument("--radius", type=float, default=2.0, help="km, default 2")
    ap.add_argument("--name", help="look up stores whose name contains this")
    ap.add_argument("--type", choices=TYPES, default="any")
    ap.add_argument("--min-hours", type=float, help="free parking for at least this many hours")
    ap.add_argument("--stay", type=float, help="hours you will park: shows the fee, cheapest first")
    ap.add_argument("--limit", type=int, default=10)
    a = ap.parse_args()
    try:
        text, found = search(a.near, a.lat, a.lng, a.name, a.type, a.min_hours, a.radius, a.limit, a.stay)
    except ValueError as e:
        ap.error(str(e))
    print(text)
    return 0 if found else 1


if __name__ == "__main__":
    sys.exit(main())

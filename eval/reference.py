"""정답 매장 계산: skills/starbucks-parking/stores.csv를 직접 읽어 find.py와 따로 다시 구현한다.

find.py를 import하지 않는다(같은 코드를 쓰면 같은 버그를 정답으로 삼게 됨). 규칙은 SKILL.md와 find_parking 설명에 적힌 대로다.
  - 기준점: near는 매장 이름에 들어 있으면 그 매장들, 없으면 동·구·주소 중 하나에 들어 있는 매장들의 위도·경도 중앙값
  - 거리: 대권 거리(atan2 꼴 하버사인, 지구 반지름 6371km)
  - 종류: any = 주차 불가 뺀 전부, free = 무료+조건부 무료, free-only = 무료, all = 전부
  - min_hours: 무료 시간이 그 시간 이상이거나 제한 없음. 0이나 없음은 조건 없음
"""
from __future__ import annotations

import csv
import math
from dataclasses import dataclass
from pathlib import Path
from statistics import median

CSV = Path(__file__).resolve().parent.parent / "skills" / "starbucks-parking" / "stores.csv"
KINDS = {
    "any": ("FREE", "VALIDATION", "PAID", "UNKNOWN"),
    "free": ("FREE", "VALIDATION"),
    "free-only": ("FREE",),
    "all": ("FREE", "VALIDATION", "PAID", "UNKNOWN", "UNAVAILABLE"),
}


def stores() -> list[dict]:
    with CSV.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    φ1, φ2 = math.radians(lat1), math.radians(lat2)
    dφ, dλ = φ2 - φ1, math.radians(lng2 - lng1)
    a = math.sin(dφ / 2) ** 2 + math.cos(φ1) * math.cos(φ2) * math.sin(dλ / 2) ** 2
    return 6371 * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def squash(s: str) -> str:
    return "".join(s.split()).lower()


def origin(rows: list[dict], near: str) -> tuple[float, float] | None:
    q = squash(near)
    if q.endswith("점"):
        q = q[:-1]
    picked = [r for r in rows if q in squash(r["name"])]
    if not picked:
        picked = [r for r in rows if any(q in squash(r[k]) for k in ("dong", "gugun", "address"))]
    if not picked:
        return None
    return median(float(r["lat"]) for r in picked), median(float(r["lng"]) for r in picked)


def long_enough(free_minutes: str, min_hours: float | None) -> bool:
    if not min_hours:
        return True
    if free_minutes == "unlimited":
        return True
    return free_minutes != "" and int(free_minutes) >= min_hours * 60


@dataclass
class Answer:
    in_radius: int  # 반경 안 매장 수(종류 무관)
    hits: list[tuple[str, float]]  # (매장 이름, 거리 km), 가까운 순, 거리가 같으면 CSV 순서
    edge: set[str]  # 반경 경계에서 1m 안쪽·바깥쪽이라 부동소수 차이로 갈릴 수 있는 매장


def answer(near: str | None = None, lat: float | None = None, lng: float | None = None,
           parking_type: str = "any", min_hours: float | None = None, radius_km: float = 2.0) -> Answer | None:
    rows = stores()
    if lat is None or lng is None:
        o = origin(rows, near or "")
        if o is None:
            return None
        lat, lng = o
    scored = [(distance_km(lat, lng, float(r["lat"]), float(r["lng"])), i, r) for i, r in enumerate(rows)]
    scored.sort(key=lambda x: (x[0], x[1]))
    inside = [(d, r) for d, _, r in scored if d <= radius_km]
    hits = [(r["name"], d) for d, r in inside if r["parkingType"] in KINDS[parking_type] and long_enough(r["freeMinutes"], min_hours)]
    edge = {r["name"] for d, _, r in scored if abs(d - radius_km) < 0.001}
    return Answer(len(inside), hits, edge)

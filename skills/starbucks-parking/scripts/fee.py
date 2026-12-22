"""Parking fee for a stay, worked out from a store's free-text parking note.

Only notes with one clear price are used. Anything else gives None, because a wrong price is worse than none.
"""
from __future__ import annotations

import math
import re

WON = r"(\d[\d,]*|\d*\s*천|\d*\s*만)\s*원(?!\s*(?:이상|이하|미만|당|부터|이용|구매|결제|권))"
# "10분당 500원", "1시간 1천원", "15분에 2,500원", "10분 초과시마다 1,000원"
RATE = re.compile(
    r"(?<![~\d])(\d+)\s*(분|시간)\s*(?:이내|당|마다|에|씩|초과\s*시?\s*(?:마다)?|기준)?\s*[:\-/(]?\s*(?:요금\s*)?(?:약\s*)?" + WON
)
FIRST = re.compile(r"(?:기본|최초|첫|최소)\s*(?:요금)?\s*[:\-]?\s*$")
BAND = re.compile(r"~\s*\d+\s*(?:분|시간)\s*(?:기본)?\s*(?:주차)?\s*(?:요금)?\s*[:\-]?\s*" + WON)  # "31~60분 5,000원"
FLAT = re.compile(r"기본\s*(?:주차)?\s*요금\s*[:\-]?\s*" + WON)  # an opening price without saying for how long
TURNAROUND = re.compile(r"회차\D{0,6}(\d+)\s*분|(\d+)\s*분\D{0,8}회차")  # free only when leaving again at once
DAY_MAX = re.compile(r"(?:1\s*일|일일?|하루|당일|종일)\s*(?:최대|최고)?\s*(?:요금)?\s*[:\-]?\s*" + WON)
# the free time or the price depends on the day or hour, or a valet fee comes on top
DEPENDS = re.compile(r"평일|주말|공휴일|주중|야간|주간|발렛|발레|\d\s*시\s*[~\-]|\d:\d\d")


def won(text: str) -> int:
    text = re.sub(r"[\s,]", "", text)
    for unit, value in (("천", 1000), ("만", 10000)):
        if text.endswith(unit):
            return int(text[:-1] or 1) * value
    return int(text)


def fee(row: dict, stay_minutes: int) -> int | None:
    """Won to pay after `stay_minutes`, taking the longest free time the store offers; None if the note does not settle it."""
    note = row["note"].split("[주차]")[-1]  # before it: opening hours of the pet zone
    kind, free = row["parkingType"], row["freeMinutes"]
    if kind not in ("FREE", "VALIDATION", "PAID") or DEPENDS.search(note) or BAND.search(note) or FLAT.search(note):
        return None
    if free == "unlimited":
        return 0
    if kind == "PAID":
        if "무료" in note:  # a grace period: whether it is taken off the bill is not said
            return None
        free_minutes = 0
    elif free.isdigit():
        free_minutes = int(free)
    else:
        return None
    if kind == "FREE" and any(free in m for m in TURNAROUND.findall(note)):
        return None
    left = stay_minutes - free_minutes
    if left <= 0:
        return 0

    first: tuple[int, int] | None = None
    rates: set[tuple[int, int]] = set()
    for m in RATE.finditer(note):
        rate = (int(m[1]) * (60 if m[2] == "시간" else 1), won(m[3]))
        if FIRST.search(note[: m.start()]):
            if first:
                return None
            first = rate
        else:
            rates.add(rate)
    if first and free_minutes:  # does the opening price still apply after free time? not said
        return None
    if first and not rates:
        return None
    if len(rates) != 1:
        return None
    unit, price = rates.pop()
    total = 0
    if first:
        total, left = first[1], max(0, left - first[0])
    total += math.ceil(left / unit) * price
    caps = {won(m[1]) for m in DAY_MAX.finditer(note)}
    if len(caps) > 1:
        return None
    return min([total, *caps])

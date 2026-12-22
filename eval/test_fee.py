"""주차비 계산 검사: 뜻이 분명한 안내문은 손으로 계산한 값과 같고, 애매하면 답하지 않는다."""
from __future__ import annotations

import csv
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "skills" / "starbucks-parking" / "scripts"))
from fee import fee  # noqa: E402
from find import search  # noqa: E402

CASES = [  # 분류, 무료 시간(분), 안내문, 머문 분, 낼 돈
    ("VALIDATION", "60", "구매시 1시간 무료, 이후 10분당 500원", 60, 0),
    ("VALIDATION", "60", "구매시 1시간 무료, 이후 10분당 500원", 61, 500),  # 1분만 넘어도 한 단위
    ("VALIDATION", "60", "구매시 1시간 무료, 이후 30분당 1천원", 180, 4000),
    ("VALIDATION", "60", "1만원 이상 구매시 1시간 무료", 180, None),  # 단가가 없음
    ("PAID", "", "유료(최초 30분 3,000원, 이후 10분당 1,000원)", 60, 6000),
    ("PAID", "", "10분당 1,000원 (1일 최대 20,000원)", 600, 20000),
    ("PAID", "", "10분당 500원, 회차 30분 무료", 60, None),  # 30분을 빼 주는지 알 수 없음
    ("FREE", "20", "유료, 10분당 2,000원 / 20분 이내 회차 무료", 180, None),
    ("FREE", "unlimited", "무료", 600, 0),
    ("VALIDATION", "120", "평일 1시간, 주말 2시간 무료, 이후 10분당 500원", 180, None),
    ("UNAVAILABLE", "", "주차불가, 인근 공영주차장 1시간 1천원", 60, None),
]


class Fee(unittest.TestCase):
    def test_by_hand(self) -> None:
        for kind, free, note, minutes, won in CASES:
            with self.subTest(note, minutes=minutes):
                self.assertEqual(fee({"parkingType": kind, "freeMinutes": free, "note": note}, minutes), won)

    def test_labeled_notes(self) -> None:
        """docs/EVAL.md의 표본 90개. 규칙을 바꿔 틀린 답이 늘면 여기서 걸린다."""
        with (ROOT / "skills" / "starbucks-parking" / "stores.csv").open(encoding="utf-8") as f:
            rows = {r["storeCode"]: r for r in csv.DictReader(f)}
        with (ROOT / "eval" / "fee_labels.tsv").open(encoding="utf-8") as f:
            labels = list(csv.DictReader(f, delimiter="\t"))
        got = [(fee(rows[x["storeCode"]], 180), x["won_after_3h"]) for x in labels]
        answered = [(won, label) for won, label in got if won is not None]
        right = sum(str(won) == label for won, label in answered)
        print(f"\n주차비 표본 {len(got)}개: 답함 {len(answered)}, 맞음 {right}")
        self.assertGreaterEqual(len(answered), 66)
        self.assertLessEqual(len(answered) - right, 2)

    def test_cheapest_first(self) -> None:
        text, _ = search(near="강남역", stay_hours=3, limit=100)
        fees = [line.split(": ")[1].split("원")[0] for line in text.splitlines() if "3시간 주차비: " in line]
        known = [int(x.replace("약 ", "").replace(",", "")) for x in fees if "못 함" not in x]
        self.assertTrue(known and known == sorted(known), fees)
        self.assertTrue(all("못 함" in x for x in fees[len(known):]), fees)  # 모르는 곳은 뒤에

    def test_rejects_stay(self) -> None:
        for bad in (0, -1, 25, float("nan")):
            with self.assertRaises(ValueError):
                search(near="공덕", stay_hours=bad)


if __name__ == "__main__":
    unittest.main()

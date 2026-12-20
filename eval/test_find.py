"""find.py / find_parking 결정적 검사: 질의마다 eval/reference.py(따로 다시 구현)가 낸 정답 매장 목록과 결과를 대조한다.

  python3 -m unittest eval/test_find.py                          find.py만 (표준 라이브러리)
  uv run --with "mcp>=2" python -m unittest eval/test_find.py    MCP 도구 함수 find_parking까지
"""
from __future__ import annotations

import re
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reference import answer  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FIND = ROOT / "skills" / "starbucks-parking" / "scripts" / "find.py"
ALL = 5000  # 결과를 자르지 않게

# 지명(매장 이름으로 잡힘)·동·구·좌표, 종류 4가지, 무료 시간, 반경을 섞었다
CASES: list[dict] = [
    {"near": "공덕"},
    {"near": "공덕점", "parking_type": "free"},
    {"near": "판교", "parking_type": "free", "min_hours": 2},
    {"near": "강남역", "parking_type": "all", "radius_km": 1},
    {"near": "성수동", "parking_type": "free-only"},  # 이름에 없음 → 동으로 잡힘
    {"near": "송파구", "radius_km": 3},  # 이름에 없음 → 구로 잡힘
    {"near": "해운대", "parking_type": "free", "radius_km": 3},
    {"lat": 37.544, "lng": 126.951, "radius_km": 1.5},
    {"lat": 37.3948, "lng": 127.1112, "parking_type": "free-only", "min_hours": 1.5},
    {"lat": 35.1587, "lng": 129.1604, "parking_type": "free", "min_hours": 3, "radius_km": 5},
    {"near": "공덕", "min_hours": 0},  # 0시간 = 조건 없음
]

LINE = re.compile(r"^\d+\. 스타벅스 (.+)점(?: \(([\d.]+)km\))? — ", re.M)
COUNT = re.compile(r"반경 안 주차 안내 매장 (\d+)곳 중 조건에 맞는 곳 (\d+)곳")


def cli_args(c: dict, limit: int) -> list[str]:
    args = ["--type", c.get("parking_type", "any"), "--radius", str(c.get("radius_km", 2.0)), "--limit", str(limit)]
    if "lat" in c:
        args += ["--lat", str(c["lat"]), "--lng", str(c["lng"])]
    else:
        args += ["--near", c["near"]]
    if c.get("min_hours") is not None:
        args += ["--min-hours", str(c["min_hours"])]
    return args


def run_cli(c: dict, limit: int = ALL) -> str:
    return subprocess.run([sys.executable, str(FIND), *cli_args(c, limit)], capture_output=True, text=True, check=True).stdout


def parse(out: str) -> tuple[list[str], list[float], tuple[int, int]]:
    names, dists = [], []
    for m in LINE.finditer(out):
        names.append(m.group(1))
        dists.append(float(m.group(2)))
    n = COUNT.search(out)
    assert n, out[:300]
    return names, dists, (int(n.group(1)), int(n.group(2)))


class FindMatchesReference(unittest.TestCase):
    def check(self, c: dict, out: str) -> None:
        ref = answer(**c)
        self.assertIsNotNone(ref, c)
        names, dists, (in_radius, n_hits) = parse(out)
        drop = ref.edge  # 반경 경계 1m 안쪽 매장은 비교에서 뺀다
        want = [n for n, _ in ref.hits if n not in drop]
        self.assertEqual([n for n in names if n not in drop], want, c)
        if not drop:
            self.assertEqual((in_radius, n_hits), (ref.in_radius, len(ref.hits)), c)
        for (n, d), shown in zip(ref.hits, dists):  # 거리는 소수 첫째 자리로 찍힘
            self.assertLessEqual(abs(round(d, 1) - shown), 0.1 + 1e-9, (c, n))

    def test_cli(self) -> None:
        for c in CASES:
            with self.subTest(**c):
                self.check(c, run_cli(c))

    def test_limit_keeps_nearest(self) -> None:
        c = CASES[0]
        names, _, _ = parse(run_cli(c, limit=3))
        self.assertEqual(names, [n for n, _ in answer(**c).hits[:3]])

    def test_every_case_has_answers(self) -> None:
        # 정답이 0곳인 질의는 대조할 것이 없으니 질의를 바꿔야 한다
        for c in CASES:
            self.assertTrue(answer(**c).hits, c)

    def test_mcp_tool(self) -> None:
        try:
            sys.path.insert(0, str(ROOT / "mcp"))
            import server  # needs the mcp package: uv run --with "mcp>=2"
        except ImportError:
            self.skipTest("mcp 패키지 없음")
        for c in CASES:
            with self.subTest(**c):
                self.check(c, server.find_parking(**c, limit=ALL))


if __name__ == "__main__":
    unittest.main()

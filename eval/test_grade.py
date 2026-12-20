"""채점기 검사: 매장 이름은 '점'까지 붙여 찾는다."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from grade import grade, named  # noqa: E402


class Named(unittest.TestCase):
    def test_store_name(self) -> None:
        self.assertTrue(named("공덕", "**스타벅스 공덕점** (0.2km)"))
        self.assertFalse(named("공덕", "스타벅스 공덕오거리점"))
        self.assertTrue(named("강남역5번출구호정빌딩", "스타벅스 강남역 5번출구 호정빌딩점"))

    def test_pass_needs_tool_and_all_stores(self) -> None:
        r = {"id": "x", "question": "", "steps": [{"name": "find_parking"}], "expected": ["공덕", "마포이마트"], "answer": "스타벅스 공덕점"}
        self.assertFalse(grade(r)["pass"])
        r["answer"] += ", 스타벅스 마포이마트점"
        self.assertTrue(grade(r)["pass"])
        self.assertFalse(grade({**r, "steps": []})["pass"])


if __name__ == "__main__":
    unittest.main()

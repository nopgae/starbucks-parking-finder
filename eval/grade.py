"""에이전트 평가 채점: eval/runs/*.json(실제 실행 기록과 그때 계산한 정답)을 읽어
① find_parking을 불렀나 ② 정답 매장 이름(가까운 최대 3곳)이 모두 답에 있나를 본다. 다시 돌려도 사용량이 들지 않는다.

  python3 eval/grade.py
"""
from __future__ import annotations

import json
from pathlib import Path

RUNS = Path(__file__).resolve().parent / "runs"


def squash(s: str) -> str:
    return "".join(s.split()).replace("*", "")


def named(store: str, text: str) -> bool:
    # "스타벅스 공덕점"처럼 '점'까지 붙여 찾는다: '공덕'이 '공덕오거리점'에 걸리지 않게
    return squash(store) + "점" in squash(text)


def grade(r: dict) -> dict:
    tools = [s["name"] for s in r["steps"]]
    tool_ok = "find_parking" in tools
    stores = [(n, named(n, r["answer"])) for n in r["expected"]]
    words_ok = any(w in r["answer"] for w in r["words"]) if "words" in r else True
    return {"id": r["id"], "question": r["question"], "tools": tools, "tool_ok": tool_ok, "stores": stores,
            "words_ok": words_ok, "pass": tool_ok and words_ok and all(ok for _, ok in stores)}


def main() -> None:
    recs = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(RUNS.glob("q*.json"))]
    gs = [grade(r) for r in recs]
    print("| # | 질문 | 도구 호출 | 정답 매장 | 결과 |\n|---|---|---|---|---|")
    for g, r in zip(gs, recs):
        calls = "<br>".join(json.dumps(s["input"], ensure_ascii=False) for s in r["steps"]) or "-"
        want = "<br>".join(f"{n} {'✓' if ok else '✗'}" for n, ok in g["stores"]) or f"주차 불가 안내 {'✓' if g['words_ok'] else '✗'}"
        print(f"| {g['id']} | {g['question']} | {calls} | {want} | {'통과' if g['pass'] else '실패'} |")
    n = [ok for g in gs for _, ok in g["stores"]]
    print(f"\n통과 {sum(g['pass'] for g in gs)}/{len(gs)} · 도구 {sum(g['tool_ok'] for g in gs)}/{len(gs)} · 매장 {sum(n)}/{len(n)}"
          f" · 도구 호출 {sum(len(g['tools']) for g in gs)}번")
    print(f"모델 {', '.join(sorted({r['model'] for r in recs}))} · 커밋 {', '.join(sorted({r['commit'] for r in recs}))}"
          f" · 실행 {min(r['ranAt'] for r in recs)} ~ {max(r['ranAt'] for r in recs)}")


if __name__ == "__main__":
    main()

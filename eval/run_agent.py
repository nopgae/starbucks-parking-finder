"""에이전트 평가 실행: 질문마다 ① eval/reference.py로 정답 매장을 계산하고 ② claude -p에 실제로 한 번 물어
eval/runs/<id>.json에 둘 다 남긴다. 이미 파일이 있는 질문은 건너뛴다(질문당 1회, 사용량이 듦). 채점은 eval/grade.py.

  python3 eval/run_agent.py            저장소 폴더에서. Claude Code 로그인과 uv가 필요하다.

claude -p는 빈 임시 폴더에서, 사용자 설정 없이(--setting-sources project), 내장 도구 없이(--tools "")
이 저장소의 MCP 서버(mcp/server.py)만 붙여 돌린다. 스킬(SKILL.md)은 붙이지 않는다: 스킬은 find.py를 셸로 부르라는
안내라 셸이 없는 이 환경과 맞지 않고, 도구 설명만으로 답하는지를 보려는 평가다.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reference import answer  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "eval" / "runs"

# call은 정답 계산용 조건(질문에 적힌 대로). 정답 = 조건에 맞는 가까운 매장 최대 3곳, 답에 모두 있어야 통과.
# words가 있으면 매장 이름 대신 답에 그중 하나가 있어야 한다(주차 불가 매장을 묻는 질문).
CASES: list[dict] = [
    {"id": "q01", "call": {"near": "공덕"},
     "question": "공덕역 근처에 주차되는 스타벅스 알려줘."},
    {"id": "q02", "call": {"near": "판교", "parking_type": "free", "min_hours": 2},
     "question": "판교에서 2시간 이상 무료로 주차되는 스타벅스 알려줘. 구매 조건이 붙어도 괜찮아."},
    {"id": "q03", "call": {"near": "성수동", "parking_type": "free-only"},
     "question": "성수동에서 구매 조건 없이 그냥 무료로 주차되는 스타벅스 있어?"},
    {"id": "q04", "call": {"near": "강남역", "radius_km": 1},
     "question": "강남역 1km 안에서 주차 되는 스타벅스 알려줘."},
    {"id": "q05", "call": {"lat": 37.5663, "lng": 126.9779, "parking_type": "free", "radius_km": 1},
     "question": "위도 37.5663, 경도 126.9779에서 1km 안에 무료나 조건부 무료로 주차되는 스타벅스를 가까운 순으로 3곳 알려줘."},
    {"id": "q06", "call": {"near": "해운대", "parking_type": "free", "min_hours": 3, "radius_km": 3},
     "question": "부산 해운대에서 3km 안에 3시간 이상 무료 주차(구매 조건 있어도 됨) 되는 스타벅스는?"},
    {"id": "q07", "call": {"near": "여의도", "parking_type": "free"},
     "question": "여의도에서 무료나 조건부 무료로 주차되는 스타벅스 알려줘."},
    {"id": "q08", "call": {"name": "가락본동"}, "words": ["불가", "안 됩", "안됩", "어렵"],
     "question": "스타벅스 가락본동점 주차 돼?"},
]


def kst_now() -> str:
    return datetime.now(timezone(timedelta(hours=9))).strftime("%Y-%m-%d %H:%M")


def parse_stream(jsonl: str) -> dict:
    """stream-json에서 공개해도 되는 칸만: 모델, 도구 호출(이름·입력·결과), 최종 답. 세션 ID·경로·사용량은 옮기지 않는다."""
    events = [json.loads(line) for line in jsonl.splitlines() if line.strip()]
    model = next((e.get("model") for e in events if e.get("type") == "system" and e.get("subtype") == "init"), "unknown")
    steps, by_id = [], {}
    for e in events:
        content = (e.get("message") or {}).get("content")
        if not isinstance(content, list):
            continue
        for b in content:
            if e["type"] == "assistant" and b.get("type") == "tool_use" and b["name"] != "ToolSearch":
                s = {"name": re.sub(r"^mcp__.+?__", "", b["name"]), "input": b.get("input"), "result": "", "isError": False}
                by_id[b["id"]] = s
                steps.append(s)
            if e["type"] == "user" and b.get("type") == "tool_result" and b.get("tool_use_id") in by_id:
                c = b.get("content")
                text = "".join(x.get("text", "") for x in c) if isinstance(c, list) else str(c or "")
                by_id[b["tool_use_id"]].update(result=text, isError=bool(b.get("is_error")))
    final = next((e.get("result", "") for e in events if e.get("type") == "result"), "")
    return {"model": model, "steps": steps, "answer": final}


def assert_public(rec: dict) -> None:
    s = json.dumps(rec, ensure_ascii=False)
    for bad in (r"/Users/", r"/home/", r"session_id", r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"):
        if re.search(bad, s):
            raise SystemExit(f"공개하면 안 되는 값이 기록에 있음: {bad}")


def run_claude(question: str) -> dict:
    with tempfile.TemporaryDirectory(prefix="agent-run-") as d:
        cfg = Path(d) / "mcp.json"
        cfg.write_text(json.dumps({"mcpServers": {"starbucks": {"command": "uv", "args": ["run", str(ROOT / "mcp" / "server.py")]}}}))
        r = subprocess.run(
            ["claude", "-p", question, "--mcp-config", str(cfg), "--strict-mcp-config", "--setting-sources", "project",
             "--tools", "", "--allowedTools", "mcp__starbucks__*", "--disable-slash-commands", "--no-session-persistence",
             "--output-format", "stream-json", "--verbose"],
            cwd=d, capture_output=True, text=True, timeout=600)
    if r.returncode != 0:
        raise SystemExit(f"claude -p 실패({r.returncode}): {(r.stderr or r.stdout)[-500:]}")
    return parse_stream(r.stdout)


def expected(c: dict) -> list[str]:
    if "words" in c:
        return []
    a = answer(**c["call"])
    assert a and a.hits, c
    return [n for n, _ in a.hits[:3]]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    version = subprocess.run(["claude", "--version"], capture_output=True, text=True, check=True).stdout.split()[0]
    commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    for c in CASES:
        out = OUT / f"{c['id']}.json"
        if out.exists():
            continue
        ranAt = kst_now()
        run = run_claude(c["question"])
        rec = {"id": c["id"], "question": c["question"], "call": c["call"], "expected": expected(c),
               **({"words": c["words"]} if "words" in c else {}),
               "ranAt": ranAt, "model": run["model"], "commit": commit,
               "setup": f"claude -p(Claude Code {version}), MCP 서버 starbucks-parking(mcp/server.py)만 연결, 내장 도구 없음, 스킬 없음",
               "steps": run["steps"], "answer": run["answer"]}
        assert_public(rec)
        out.write_text(json.dumps(rec, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"{c['id']}: {' → '.join(s['name'] for s in run['steps']) or '도구 없음'}")


if __name__ == "__main__":
    main()

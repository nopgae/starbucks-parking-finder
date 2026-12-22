# 0004. MCP 서버는 스킬의 검색 스크립트를 그대로 부름

- 상태: 채택
- 날짜: 2026-11-17 ([ed6a662](https://github.com/nopgae/starbucks-parking-finder/commit/ed6a662))

## 맥락

- 스킬([0003](0003-ai-readable-data-and-skill.md))은 Claude Code·Codex에서만 씁니다. MCP를 지원하는 다른 클라이언트(Claude Desktop 등)에서도 같은 검색을 도구로 부르게 하고 싶었습니다.

## 결정

- MCP 서버([mcp/server.py](../../mcp/server.py))의 도구는 `find_parking` 하나입니다. 이 도구는 스킬의 `skills/starbucks-parking/scripts/find.py`를 실행해 결과를 돌려줍니다. 검색 로직을 따로 만들지 않았습니다.
- `mcp/smoke_test.py`는 실제 MCP 클라이언트로 서버를 stdio로 띄우고 도구를 불러 봅니다.

## 검토한 대안

- 비교한 기록은 없습니다.

## 결과

- 검색 구현이 하나라서 스킬과 MCP 도구가 같은 답을 냅니다. 뒤의 답 대조 검사([0005](0005-answer-check-and-agent-eval.md))가 `find.py`와 MCP `find_parking`을 같이 확인합니다.
- 이 서버는 플러그인 마켓플레이스 [nopgae/claude-plugins](https://github.com/nopgae/claude-plugins)의 `starbucks-parking`에 들어 있습니다.
- 대가: 실행에 `uv`(Python 3.10 이상과 `mcp` 패키지)가 필요합니다.

## 바뀐 것 (2026-12-22)

- 도구를 부를 때마다 `find.py`를 새 프로세스로 띄우던 것을, 서버가 `find.py`의 `search()`를 import해서 부르게 바꿨습니다. 검색 구현은 여전히 하나입니다. 데이터는 첫 호출 때 한 번 읽으므로 `stores.csv`를 바꾸면 서버를 다시 켜야 합니다.

## 어떻게 정했나

- 누가 정했는지는 기록이 없습니다.
- 커밋은 Claude Code와 함께 작성됐습니다(커밋의 `Co-Authored-By`).

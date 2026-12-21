# 0005. 검색 답은 따로 만든 계산으로 대조하고, 에이전트 평가는 MCP 서버만 붙여 돌림

- 상태: 채택
- 날짜: 2026-12-21 ([14c2471](https://github.com/nopgae/starbucks-parking-finder/commit/14c2471), [45b6bfe](https://github.com/nopgae/starbucks-parking-finder/commit/45b6bfe))

## 맥락

- 파서에는 단위 테스트와 50개 표본이 있었습니다([0002](0002-rule-based-parking-parser.md)). 하지만 검색 결과(어느 매장이 어떤 순서로 나오는지)가 맞는지는 확인하지 않았습니다.
- AI가 도구를 제대로 불러 맞는 매장을 말하는지도 재 본 적이 없었습니다.

## 결정

- **답 대조**(14c2471):
  - `eval/reference.py`가 문서에 적힌 검색 규칙(출발점, 대원 거리, 주차 종류, 무료 시간)을 `find.py`를 가져다 쓰지 않고 다시 구현합니다.
  - `eval/test_find.py`가 질의 11개를 `find.py`와 MCP `find_parking`에 넣습니다. 나온 매장 목록 전체(순서 포함)와 개수가 같은지 봅니다. CI에서 돕니다.
- **에이전트 평가**(45b6bfe):
  - `eval/run_agent.py`가 질문 8개를 `claude -p`에 한 번씩 묻습니다. 빈 임시 폴더에서 사용자 설정·내장 도구·스킬 없이 `mcp/server.py`만 붙입니다.
  - `eval/grade.py`는 `find_parking`을 불렀는지와, 기대한 매장 이름이 답에 다 나오는지만 봅니다.
  - 질문마다 장소·반경·조건을 적어, 정답(가까운 최대 3곳)을 `reference.py`로 계산할 수 있게 했습니다.

## 검토한 대안

- 비교한 기록은 없습니다.

## 결과

- 답 대조에서 하나가 어긋났습니다. `min_hours 0`이면 시간 조건이 없다고 표시하면서도, 무료 시간이 적히지 않은 매장(공덕 같은 유료 매장)을 빼고 있었습니다. `find.py`가 0을 값 없음으로 보게 고쳤습니다.
- 에이전트 평가(2026-12-21, claude-fable-5-2, 코드 14c2471): 8/8 통과, 기대 매장 18/18, 도구 호출 9번([docs/EVAL.md](../EVAL.md), `eval/runs/`).
- 평가 답 하나(q03, 성수낙낙)가 파서의 오분류를 짚었습니다. 이것이 "무료 뒤 유료" 규칙으로 이어졌습니다([e395371](https://github.com/nopgae/starbucks-parking-finder/commit/e395371)). 그 수정 뒤 평가는 다시 돌리지 않았고, docs/EVAL.md에 데이터가 바뀌었다고 적었습니다.
- 대가(docs/EVAL.md 한계):
  - 질문은 Claude Code가 썼습니다.
  - 질문마다 한 번만 돌렸습니다.
  - 채점은 매장 이름이 답에 나오는지만 봅니다.

## 어떻게 정했나

- 답 대조와 에이전트 평가를 하기로 누가 정했는지는 저장소 기록에 없습니다.
- 질문은 Claude Code가 썼습니다(README 'Numbers', docs/EVAL.md).

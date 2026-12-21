# 0002. 주차 안내 원문을 규칙 기반 파서로 구조화

- 상태: 채택
- 날짜: 2026-04-07 ([00b2657](https://github.com/nopgae/starbucks-parking-finder/commit/00b2657)). 그 뒤 고친 것: [4a1b530](https://github.com/nopgae/starbucks-parking-finder/commit/4a1b530)·[2fd1e6a](https://github.com/nopgae/starbucks-parking-finder/commit/2fd1e6a)(2026-11-06), [e395371](https://github.com/nopgae/starbucks-parking-finder/commit/e395371)·[91b0899](https://github.com/nopgae/starbucks-parking-finder/commit/91b0899)(2026-12-21)

## 맥락

- 주차 안내는 매장이 쓴 한국어 자유 글입니다. 예: `구매 시 2시간 가능`, `30분무료, 이후 10분당 1,000원`.
- 거르고 정렬하려면 종류(무료·조건부 무료·유료·불가), 무료 시간, 위치, 대수, 조건 같은 칸이 필요합니다.

## 결정

- 규칙(정규식과 낱말 목록)으로 원문을 칸으로 나눕니다([api/src/utils/parkingParser.ts](../../api/src/utils/parkingParser.ts)).
  - 종류: FREE / VALIDATION(구매·등록 조건) / PAID / UNAVAILABLE / UNKNOWN
  - 무료 시간(`freeMinutes`): 요금·가격·초과 시간이 아닌 가장 긴 시간
- 라벨 규칙을 README에 적었습니다. 구매·결제·영수증·차량 등록·이용 고객 같은 조건이 적혀 있을 때만 VALIDATION입니다. 조건 없이 시간만 무료면 FREE입니다.
- 무작위 50개(시드 42)로 정확도를 잽니다([scraper/data/eval/parking-sample-50.tsv](../../scraper/data/eval/parking-sample-50.tsv), `api/scripts/parking-eval.ts`). 라벨은 Claude가 원문을 읽고 붙였습니다.
- 고친 것:
  - 2026-11-06: 분류 규칙과 무료 시간을 늘렸습니다(4a1b530). '이용 고객'을 VALIDATION으로 봤습니다(2fd1e6a, 45곳이 FREE → VALIDATION).
  - 2026-12-21: "무료 시간 뒤 유료"이면서 조건이 없는 글을 FREE로 바꿨습니다(e395371, 68곳이 VALIDATION → FREE). 사용자를 잘못 안내하던 오분류 세 가지도 고쳤습니다(91b0899).

## 검토한 대안

- 언어 모델로 분류하는 안을 비교한 기록은 없습니다.
- e395371에서는 "무료 뒤 유료" 81곳을 하나씩 읽었습니다. 조건이 숨어 있는 18곳("1만원당 1시간", "(등록시)" 등)은 VALIDATION으로 남기는 좁은 패턴을 따로 뒀습니다(커밋 메시지).

## 결과

- 50개 표본 정확도는 파서 작업 전 41/50, 작업 후 46/50, 지금 48/50입니다([README](../../README.md) 'Limitations').
  - 46/50은 라벨을 보지 않고 짠 파서의 점수입니다.
  - 48/50으로 올린 "무료 뒤 유료" 규칙은 라벨 규칙을 보고, 에이전트 평가의 답이 짚은 오분류(성수낙낙, [docs/EVAL.md](../EVAL.md))를 계기로 짰습니다.
- 2,199개 안내 중 39곳은 UNKNOWN으로 남습니다. 대개 위치와 대수만 있고 요금 말이 없는 글입니다.
- 대가:
  - 규칙에 없는 표현은 놓칩니다. 그래서 스킬과 지역 파일은 AI가 원문 안내를 근거로 답하게 합니다.
  - 무료 시간은 근처 다른 주차장 몫을 잡기도 합니다(예: 분당율동공원).
- 파서 단위 테스트가 있고 GitHub Actions에서 돕니다([c9b6516](https://github.com/nopgae/starbucks-parking-finder/commit/c9b6516), 2026-10-28, 지금 24개).

## 어떻게 정했나

- 규칙 기반으로 하기로 누가 정했는지는 기록이 없습니다.
- 표본 라벨은 Claude가 붙였습니다(README).
- "무료 뒤 유료" 규칙은 에이전트 평가 답이 짚은 것을 보고 고쳤습니다(e395371 커밋 메시지).

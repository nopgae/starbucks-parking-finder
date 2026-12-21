# 0001. 공식 매장 찾기 뒤의 공개되지 않은 JSON 엔드포인트로 수집

- 상태: 채택
- 날짜: 2026-04-07 ([1c04f64](https://github.com/nopgae/starbucks-parking-finder/commit/1c04f64))

## 맥락

- 스타벅스 코리아 공식 매장 찾기는 주차 정보를 매장마다 자유 글로만 보여 줍니다. "X 근처에서 2시간 이상 무료 주차" 같은 조건으로 거를 방법이 없습니다([README](../../README.md) 'How it works').
- 매장 목록과 주차 안내를 한꺼번에 받을 수 있는 공개 API나 문서는 없습니다.

## 결정

- 매장 찾기 페이지가 부르는 JSON 엔드포인트를 찾아 그대로 씁니다. 찾은 과정은 [REVERSE_ENGINEER.md](../../REVERSE_ENGINEER.md)에 있습니다.
  - `getStore.do`: 지역별 매장 목록
  - `getStoreView.do`: 매장 상세(주차 안내 `park_info` 포함)
- 엔드포인트를 찾고 요청 모양을 잡는 데는 Playwright로 페이지의 네트워크 요청을 가로챘습니다. 전체 수집은 axios로 했습니다([scraper/](../../scraper/)).
- 매장 테마 코드도 풀었습니다(T09 = 주차, T01 = 드라이브스루 등, 1c04f64 커밋 메시지).

## 검토한 대안

- 다른 방법(화면 HTML 긁기, 다른 데이터 출처)을 비교한 기록은 없습니다.

## 결과

- 첫 수집은 2,131개 매장이었습니다(1c04f64). 2026-11-06 다시 모아 2,212개 매장, 그중 주차 안내가 있는 곳은 2,199개입니다([README](../../README.md) 'Numbers').
- 대가:
  - 문서가 없는 엔드포인트라 예고 없이 바뀔 수 있습니다(README 'Limitations').
  - 자동으로 다시 모으지 않습니다. 데이터는 스냅샷이고 수집일은 `scraper/data/normalized/collected-at.txt`에 있습니다.
  - 매장 데이터의 권리는 출처에 있습니다. 코드의 MIT 라이선스에 들지 않는다고 README 'License'에 적었습니다([0fd55cb](https://github.com/nopgae/starbucks-parking-finder/commit/0fd55cb), 2026-12-21).

## 어떻게 정했나

- 누가 이 방식을 정했는지는 기록이 없습니다.
- 커밋은 Claude와 함께 작성됐습니다(커밋의 `Co-Authored-By`).

# 0003. 웹 지도·API 대신 AI가 읽는 데이터와 스킬로, 데이터를 스킬에 담아 네트워크 없이

- 상태: 채택
- 날짜: 2026-11-06 ([70fbcb1](https://github.com/nopgae/starbucks-parking-finder/commit/70fbcb1), [7dce194](https://github.com/nopgae/starbucks-parking-finder/commit/7dce194), [c7b69ac](https://github.com/nopgae/starbucks-parking-finder/commit/c7b69ac))

## 맥락

- 처음에는 Fastify + Prisma + PostgreSQL REST API와 지도 화면을 만들었습니다([00b2657](https://github.com/nopgae/starbucks-parking-finder/commit/00b2657), [534b9f5](https://github.com/nopgae/starbucks-parking-finder/commit/534b9f5)). Docker·Railway 배포 설정과 GitHub Pages 배포도 있었습니다([cd790b8](https://github.com/nopgae/starbucks-parking-finder/commit/cd790b8), [8ef2126](https://github.com/nopgae/starbucks-parking-finder/commit/8ef2126), 2026-04-08).
- 서버를 띄우려면 DB와 배포가 있어야 합니다. 지오코딩에는 네이버 검색 API 키도 필요합니다. 네이버 검색은 하루 상한을 두어 요금이 나가지 않게 했습니다([d64a22b](https://github.com/nopgae/starbucks-parking-finder/commit/d64a22b)).

## 결정

- 질문은 AI 어시스턴트에게 하게 하고, 데이터를 AI가 읽기 좋은 모양으로 내보냅니다(70fbcb1).
  - `data/index.md`: 답하는 법과 지역 목록. 저장소 링크만 받은 AI가 여기서 시작합니다.
  - `data/regions/`: 시·구마다 마크다운 파일 하나. 매장별 주차 안내 원문, 무료 시간, 네이버 지도 링크가 들어 있습니다.
  - `skills/starbucks-parking/`: Claude Code·Codex 스킬. 데이터(`stores.csv`)와 검색 스크립트(`scripts/find.py`, Python 표준 라이브러리만)를 같이 담아 네트워크 없이 돕니다. 장소는 `stores.csv` 안의 매장 이름·동·구·주소로 찾습니다.
- 내보내기는 지금 파서로 합니다(`api/scripts/export-data.ts`). CI는 내보낸 데이터가 지금 파서 결과와 다르면 실패합니다.
- REST API와 지도는 보관(archived) 상태로 두고 더 배포하지 않습니다. README를 AI 답변 중심으로 바꾸고(7dce194), GitHub Pages 배포 워크플로를 지웠습니다(c7b69ac).

## 검토한 대안

- **API와 지도를 계속 운영:** 버린 이유가 커밋에 따로 적혀 있지는 않습니다. 남은 것은 "웹 지도 보관"이라는 커밋 제목과 README의 "프로젝트가 AI 답변으로 옮겨 가 더는 배포·관리하지 않음"입니다.
- **스킬이 네트워크로 데이터를 받기:** 비교한 기록은 없습니다. 지금은 스냅샷을 스킬에 담습니다.

## 결과

- 설치 없이 저장소 링크만으로, 또는 스킬을 설치해 물을 수 있습니다([README](../../README.md) 'AI에게 물어보기').
- 대가:
  - 스킬에 담긴 데이터는 스냅샷입니다. 새 데이터를 받으면 `skills/install.sh`를 다시 돌려야 합니다.
  - `api/`의 파서는 데이터를 만드는 데 계속 쓰므로 저장소에 남아 있습니다.

## 어떻게 정했나

- 누가 정했는지는 기록이 없습니다.
- 커밋은 Claude Code와 함께 작성됐습니다(커밋의 `Co-Authored-By`).

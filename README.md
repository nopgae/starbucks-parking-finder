# Starbucks Parking Finder (Korea)

Ask an AI assistant (Claude, Codex, ChatGPT) which Starbucks Korea branches have parking, e.g. `공덕쪽 스타벅스 주차되는 곳 알려줘`, and get free / conditional / paid parking details with Naver Map links.

What the AI gets back from the search (`find.py --near 공덕역 --type free --min-hours 1 --limit 2`):

```
데이터 기준일: 2026-11-06
기준: '공덕역' 매칭 2곳의 중심 · 반경 2.0km · 조건: free, 무료 1.0시간 이상
반경 안 주차 안내 매장 32곳 중 조건에 맞는 곳 12곳 (가까운 순)

1. 스타벅스 마포이마트점 (0.2km) — 조건부 무료 · 무료 최대 1시간
   주소: 서울특별시 마포구 백범로 212 (신공덕동) 마포이마트
   주차 안내 원문: 1. 주차가능 2. 주차장 위치-이마트 B4-B7층 3. 주차가능대수-100대 이상 4. 주차조건-조건부 무료(POS&사이렌오더 결제 시 주차권 출력, 1시간 무료) 5. 주차요금 정산방법-기타방법(고객이 직접 이마트 사전무인정산기에서 주차증 스캔하여 정산)
   네이버 지도: https://map.naver.com/p/search/%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4%20%EB%A7%88%ED%8F%AC%EC%9D%B4%EB%A7%88%ED%8A%B8%EC%A0%90
2. 스타벅스 마포염리점 (0.4km) — 조건부 무료 · 무료 최대 1시간
   주소: 서울특별시 마포구 독막로 311 (염리동)
   주차 안내 원문: 1.주차가능 2.주차장위치-입점건물1층(재화스퀘어) 및 지하주차장 3.주차가능대수-10대이상 4.주차조건-구매시 1시간 무료 파트너등록(이후 10분에 700원/ 중복할인 불가)
   네이버 지도: https://map.naver.com/p/search/%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4%20%EB%A7%88%ED%8F%AC%EC%97%BC%EB%A6%AC%EC%A0%90
```

**How much for 3 hours?** `--stay 3` (MCP: `stay_hours`) works out the parking fee from the price in each note ("이후 10분당 500원") and lists the cheapest first. When a note does not settle the price, it says so instead of guessing.

## AI에게 물어보기 (Ask an AI assistant)

> **AI 어시스턴트라면:** 스타벅스 주차 질문에는 [`data/index.md`](data/index.md)부터 읽으세요 (원문: https://raw.githubusercontent.com/nopgae/starbucks-parking-finder/main/data/index.md). 지역 목록에서 해당 구·시 파일을 열어, 매장별 주차 안내 원문을 근거로 답하세요. 매장마다 네이버 지도 링크를 꼭 붙입니다: `https://map.naver.com/p/search/스타벅스%20<매장이름>점` (예: `https://map.naver.com/p/search/스타벅스%20공덕점`).

**1. 링크로 묻기.** Claude, ChatGPT 등 웹을 읽을 수 있는 AI에 이 저장소 링크를 주고 물어보면 됩니다.

```
https://github.com/nopgae/starbucks-parking-finder 참고해서, 판교 가는데 주차 되는 스타벅스 찾아줘
```

**2. 스킬로 설치하기 (Claude Code · Codex).** 한 번 설치하면 링크 없이 "공덕쪽 스타벅스 주차되는 곳 좀 알려줘"라고만 물어도 스킬이 자동으로 쓰입니다.

```bash
git clone https://github.com/nopgae/starbucks-parking-finder.git
./starbucks-parking-finder/skills/install.sh   # ~/.claude/skills, ~/.agents/skills 에 복사 (다시 실행하면 업데이트)
```

스킬(`skills/starbucks-parking/`)은 데이터(`stores.csv`)와 검색 스크립트(`scripts/find.py`, Python 표준 라이브러리만 사용)를 함께 담고 있어서 네트워크 없이 동작합니다.

**3. MCP 서버로 연결하기.** 같은 검색을 MCP 도구(`find_parking`)로 제공합니다. MCP를 지원하는 클라이언트(Claude Code, Claude Desktop 등)에 등록하면 AI가 도구를 직접 호출합니다.

```bash
claude mcp add starbucks-parking -- uv run /절대경로/starbucks-parking-finder/mcp/server.py
uv run --with "mcp>=2" python mcp/smoke_test.py   # 실제 MCP 클라이언트로 서버를 띄워 도구 호출을 확인
```

**4. 웹에서 보기.** AI 없이도 쓸 수 있는 화면입니다(`frontend/`). 동네나 역 이름을 넣으면 주차 되는 매장과 머무는 시간만큼의 예상 주차비를 지도와 목록으로 보여 줍니다. 서버 없이 브라우저 안에서 검색합니다. '말로 물어보기'를 누르면 `판교역 근처에 주차되는 스타벅스 있어?`처럼 물을 수 있고, `그중에 무료만`, `3시간 있을 건데`, `더 보여줘`로 이어 갈 수 있습니다. AI가 아니라 정해진 규칙(`frontend/chat.js`)이 질문에서 장소·조건·시간을 읽고 같은 검색을 돌립니다. 답 맨 위에는 고른 기준과 함께 한 곳을 먼저 보여 주고, 매장 카드는 무료 시간과 조건(`2만원 이상 → 2시간`)을 크게 적습니다. 거르기 버튼은 같은 말을 대신 보내는 것이라 누른 것과 말한 것의 결과가 같습니다. 어두운 화면을 따릅니다.

```bash
python3 frontend/build.py                       # stores.csv → frontend/stores.json (시간별 주차비 포함)
python3 -m http.server 8000 -d frontend         # http://localhost:8000
```

## How it works

The official store locator shows parking only as free-text notes per store, with no way to filter by "free parking for 2+ hours near X". This project collects that data, turns the free text into structured fields, and serves it through a searchable API and map.

```
Official Starbucks Korea store locator (public but undocumented JSON endpoint)
   │  scraper/  Playwright to find and capture the endpoint, axios to collect all stores
   ▼
scraper/data/normalized/          2,212 stores (collected 2026-11-06)
   │  api/src/utils/parkingParser.ts   free-text note → type · free minutes · location · capacity · conditions
   ▼
api/scripts/export-data.ts
   ├─▶ data/index.md + data/regions/     one Markdown file per 시/구, read by an AI from the repo link
   ├─▶ skills/starbucks-parking/         stores.csv + scripts/find.py (Python stdlib only), Claude Code / Codex skill
   │      └─▶ mcp/server.py              MCP tool find_parking, calls the same find.py
   │      └─▶ frontend/                  static web page: same search in the browser, fees precomputed, Leaflet + OpenStreetMap
   └─▶ (archived) Fastify + Prisma + PostgreSQL API
```

1. **Data collection** (`scraper/`): found the JSON endpoint behind the official store-locator page (process in [REVERSE_ENGINEER.md](REVERSE_ENGINEER.md)), captured it with Playwright, then collected all stores with axios.
2. **Parking parser** (`api/src/utils/parkingParser.ts`): turns Korean notes like `구매 시 2시간 가능` into structured fields: type (free / paid / validation / unavailable), longest free time in minutes, location, capacity, and conditions.
3. **Natural-language query parser** (`api/src/utils/queryParser.ts`): pulls location, minimum hours (`두시간`, `2시간`), parking type and drive-thru from a Korean query; location is geocoded with the Naver Local Search API.
4. **REST API** (Fastify + Prisma + PostgreSQL). Archived: no longer deployed or maintained since the project moved to AI answers; the parser in `api/` is still what generates the data.
5. **AI-readable data + skill**: `api/scripts/export-data.ts` writes `data/index.md`, one Markdown file per 시/구 under `data/regions/` (parking note, free time, Naver Map link per store) and `skills/starbucks-parking/stores.csv` for the Claude Code / Codex skill.
6. **Web page** (`frontend/`): plain HTML/JS, no server and no API key. `build.py` writes the store data with the fee for 1 to 6 hours; `search.js` is a port of `find.py`, and a test asks both the same 75 questions and compares the stores and their order. `chat.js` reads a Korean question with fixed rules (place, free / conditional / paid, minimum free time, length of stay, one store by name, follow-ups) and answers from the same search; no AI API.
7. **Tests + CI**: 24 unit tests for the two parsers (`node --test`), a TypeScript build, a check that the exported data matches the current parser, a skill search smoke test, an answer check of the search against a separate re-implementation (`eval/`), and a real MCP client calling the server, run by GitHub Actions.

## Numbers

| What | Value | Reproduce |
|---|---|---|
| Stores collected | 2,212 (2026-11-06), 2,199 with a parking note | `scraper/data/normalized/` |
| Parser classes (2,199 notes) | free 410 · validation 1,019 · paid 101 · unavailable 630 · unknown 39 | `cd api && npx ts-node scripts/parking-eval.ts` |
| Parser on 50 random notes (seed 42, labeled by Claude) | 48/50 (96%); 46/50 (92%) before the free-then-paid rule, 41/50 (82%) before the parser work | same script, `scraper/data/eval/parking-sample-50.tsv` |
| Unit tests (two parsers) | 24 | `cd api && npm test` |
| Search answer check (find.py and MCP `find_parking`) | 11 queries, full ordered store list equals answers recomputed from `stores.csv` by a separate implementation; found and fixed 1 mismatch (`min_hours 0`) | `python3 -m unittest discover -s eval`, [docs/EVAL.md](docs/EVAL.md) |
| Parking fee for a 3-hour stay, against 40 notes the rules had not seen (labels by Claude, before running) | answered 31, right 28; before this the search gave no fee. Now 802 of the 1,569 stores that are not "no parking" get an answer for 3 hours | [docs/EVAL.md](docs/EVAL.md), `eval/fee_labels.tsv`, `eval/test_fee.py` |
| Chat rules on Korean questions (`frontend/chat.js`) | 66 questions: 28 written while building, 15 written after the rules were finished (first run 12 right, 3 wrong), 23 from a review in which 4 of the reviewer's 22 unseen questions were wrong or passed over a condition in silence. All fixed since, so 66/66 now is not a score on unseen questions. Every store list equals `find.py`'s | `node --test frontend/`, [docs/EVAL.md](docs/EVAL.md) |
| Agent eval (`claude -p` with only the MCP server, 2026-12-21, claude-fable-5-2) | 8/8 passed, 18/18 expected stores named, 9 tool calls; questions written by Claude Code, one run each | `python3 eval/run_agent.py`, then `python3 eval/grade.py` |

## Limitations

- Parking info is the store's own free-text note; the parser is rule-based and 39 stores stay `unknown` (mostly notes that give only a lot location and capacity, with no word on cost; one official note is literally `#NAME?`). A store counts as `unavailable` only when its note opens with "no parking" and points to no usable lot of its own building (a nearby public lot still counts as unavailable). Sample check: 50 random notes (seed 42, `scraper/data/eval/parking-sample-50.tsv`) labeled by Claude reading each note: 41/50 (82%) before the parser work, 46/50 (92%) after it, 48/50 (96%) now. Labeling rule: a note is `validation` only when it states a purchase or registration condition (구매, 결제, 영수증, 차량 등록, 이용 고객); a time-limited free period without one ("최초 1시간 무료, 이후 10분당 1,000원", even if labeled "조건부무료") is `free`. The parser was first written without looking at these labels (46/50). The later free-then-paid rule ("30분 무료, 이후 10분당 1,000원" with no purchase or registration stated is `free`; 68 stores moved from validation) was written from this labeling rule after an agent eval answer pointed out such a miss (성수낙낙, [docs/EVAL.md](docs/EVAL.md)), and it fixed 2 sample misses (양주덕계역, 제주중문). The 2 left are free notes whose only hint of a condition is "파트너에게 요청" or "충전금액 제외". A free-then-paid note that also says the store gives no support ("매장 주차지원 없음") is `paid` (15 stores): its free time is the building's grace period or a patient perk.
- Data is a snapshot (collection date in `scraper/data/normalized/collected-at.txt`) and is not refreshed automatically. Refresh: `cd scraper && npm run scrape && npm run enrich` (move `data/raw/stores-enriched.json` away first, `enrich` resumes from it), then `cd ../api && npx ts-node scripts/export-data.ts`. The skill bundles the snapshot, so re-run `skills/install.sh` after pulling new data.
- Free time (`freeMinutes`) takes the longest duration in the note that is not a rate, price or overage ("10분당", "1시간 5천원", "30분 초과"), so tiers report their top tier (e.g. "5만원 이상 5시간" → 5h). It also takes free time that belongs to a nearby lot, not the store's: 분당율동공원 reads 3h from the neighbouring park lot ("율동공원주차장A- 3시간 무료") while its own lot is paid. The FREE / VALIDATION line is fuzzy for notes like "2시간 무료, 파트너에게 요청"; the skill and region files therefore tell the AI to answer from the original note.
- The fee is the best case: it assumes every free-parking condition is met (some need a 40,000 won purchase), and it is worked out from the note, not from the car park. Notes that depend on the day or hour, valet parking and mixed prices get no answer. It inherits `freeMinutes` mistakes.
- The chat is rules, not a language model: it knows the place words in the data and a fixed list of filler words. Distances are measured from the middle of the stores that match the place name, not from the station itself, and the reply says so. Day of the week, valet and EV charging cannot be filtered (the reply says that too); drive-thru means "DT" in the store name. One place per question, whole hours up to 6 for the fee, no typo correction, and a landmark that is in no store name or address ("롯데타워") is not found; it then says so and asks for a dong or station.
- The query parser uses suffix rules (`역`, `동`, `구`, ...), so unusual place names may not be recognized; without Naver API keys it falls back to a small built-in table of station coordinates.
- The store data comes from a public but undocumented endpoint, which can change without notice. This is a personal, non-commercial project.

## License

- Code: MIT ([LICENSE](LICENSE)).
- Store data (`scraper/data/`, `skills/starbucks-parking/stores.csv`) was collected from the Starbucks Korea store locator. Rights to that data stay with its source; the MIT license covers the code only.

## Run locally

```bash
# API + Postgres
# api/.env: DATABASE_URL and DIRECT_URL (the same URL locally), plus optional NAVER_SEARCH_CLIENT_ID / NAVER_SEARCH_CLIENT_SECRET
docker compose up -d postgres
cd api && npm ci && npx prisma migrate dev && npm run dev

# Tests (no DB or network needed)
cd api && npm test

# Web page (no server or key needed) and its check against find.py
python3 frontend/build.py && python3 -m http.server 8000 -d frontend
node --test frontend/
```

`npm run db:seed` reads `scraper/data/raw/stores-enriched.json`, which is gitignored (large). Regenerate it with `cd scraper && npm ci && npm run scrape && npm run enrich`.

### API (archived)

| Endpoint | Description |
|---|---|
| `GET /stores?sido=&gugun=&parking=&drive_thru=` | Filter stores by region / parking |
| `GET /stores/nearby?lat=&lng=&radius=` | Stores near a point |
| `GET /stores/:id` | Store detail |
| `POST /stores/:id/report` | User parking report |
| `POST /search` `{ "query": "...", "radius": 3, "limit": 10 }` | Natural-language search |
| `GET /health` | Health check |

## Tech stack

TypeScript · Fastify · Prisma · PostgreSQL · Playwright · Leaflet · OpenStreetMap · Naver Local Search API · Docker · GitHub Actions · MCP (Python)

Design decisions (ADR, in Korean): [docs/adr/](docs/adr/README.md)

This README was written with Claude Code (Claude Code와 함께 작성).

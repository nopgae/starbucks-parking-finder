// The browser search must give the same stores, in the same order, as the skill's find.py.
//   node --test frontend/
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { around, center, locate } from './search.js';

const here = import.meta.dirname, file = join(mkdtempSync(join(tmpdir(), 'stores-')), 'stores.json');
execFileSync('python3', [join(here, 'build.py'), file]);
const { stores } = JSON.parse(readFileSync(file, 'utf8'));

const PLACES = ['공덕', '공덕역', '스타벅스 공덕점', '성수동', '판교', '강남역', '서울 강남구', '마포구', '중구', '서울 중구', '부산 해운대구',
  '인천역', '인천', '제주', '수원시', '분당구', '강남세곡DT', '63 sky', '서울 신사동', '없는곳이름', '스타벅스', '역', '점', ' 홍대  입구역 ', '여의도 역'];
const CASES = PLACES.flatMap((near) => [
  { near, type: 'any', hours: 2, sort: 'near', radius: 2 },
  { near, type: 'free', hours: 3, sort: 'fee', radius: 5 },
  { near, type: 'free-only', hours: 1, sort: 'fee', radius: 1 },
]);
// the same steps as find.search, but the store codes instead of the text
const PY = `
import json, math, sys
sys.path.insert(0, sys.argv[1])
from find import TYPES, center, km, load, locate
from fee import fee
rows, out = load(), []
for c in json.load(sys.stdin):
    try:
        m = locate(rows, c["near"])
    except ValueError:
        out.append(None); continue
    if not m:
        out.append(None); continue
    lat, lng, _ = center(m)
    by = sorted(((km(lat, lng, float(r["lat"]), float(r["lng"])), r) for r in rows), key=lambda x: x[0])
    hits = [r for d, r in by if d <= c["radius"] and r["parkingType"] in TYPES[c["type"]]]
    if c["sort"] == "fee":
        def key(r):
            f = fee(r, c["hours"] * 60)
            return math.inf if f is None else f
        hits.sort(key=key)
    out.append([r["storeCode"] for r in hits])
print(json.dumps(out))`;

test('same stores in the same order as find.py', () => {
  const want = JSON.parse(execFileSync('python3', ['-c', PY, join(here, '../skills/starbucks-parking/scripts')], { input: JSON.stringify(CASES), encoding: 'utf8' }));
  let found = 0;
  CASES.forEach((c, i) => {
    const { rows } = locate(stores, c.near);
    const got = rows.length ? around(stores, { ...center(rows), ...c }).hits.map((x) => x.r.id) : null;
    assert.deepEqual(got, want[i], JSON.stringify(c));
    if (got?.length) found++;
  });
  assert.ok(found > 40, `only ${found} cases found stores`);
});

test('a district in several provinces asks which one', () => {
  assert.ok(locate(stores, '중구').sidos.includes('서울 중구'));
});

// The chat's rules on Korean questions: what each question is read as, and that the stores it lists are the ones find.py lists.
//   node --test frontend/
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ask, terms } from './chat.js';

const here = import.meta.dirname, file = join(mkdtempSync(join(tmpdir(), 'stores-')), 'stores.json');
execFileSync('python3', [join(here, 'build.py'), file]);
const { stores } = JSON.parse(readFileSync(file, 'utf8'));
const nameOf = Object.fromEntries(stores.map((r) => [r.id, r.name]));

// Each array is one conversation; [question, what the reply must be]. kind is the reply's, the rest is its state.
// Written while building the rules.
const BUILT = [
  [['내가 판교역쪽으로 가는데 그 근처에 주차가 되는 스타벅스가 있어?', { kind: 'list', near: '판교역', type: 'any' }],
    ['그중에 무료만', { kind: 'list', near: '판교역', type: 'free' }],
    ['2시간 있을 건데', { kind: 'list', near: '판교역', type: 'free', stay: 2 }],
    ['더 보여줘', { kind: 'list', near: '판교역', shown: 10 }]],
  [['강남역 2시간 무료 주차 되는 곳', { kind: 'list', near: '강남역', type: 'free', min: 2 }],
    ['유료도 상관없어', { kind: 'list', near: '강남역', type: 'any', min: undefined }]],
  [['가로수길점 주차 돼?', { kind: 'store', first: '가로수길', firstType: 'UNAVAILABLE' }],
    ['이 근처 주차되는 다른 곳', { kind: 'list', type: 'any' }]],
  [['성수동에서 3시간 있으면 주차비 얼마야?', { kind: 'list', near: '성수동', stay: 3 }],
    ['그럼 공덕역은?', { kind: 'list', near: '공덕역', stay: 3 }]],
  [['중구 스타벅스 주차', { kind: 'which' }], ['서울 중구', { kind: 'list', near: '서울 중구' }]],
  [['오늘 날씨 어때', { kind: 'help' }]],
  [['무료만', { kind: 'need-place' }]],
  [['제주도 주차되는 스타벅스', { kind: 'which' }]],
  [['평양역 근처 스타벅스', { kind: 'unknown-place' }]],
  [['없는점 주차 돼?', { kind: 'no-store' }]],
  [['공덕쪽 스타벅스 주차되는 곳 좀 알려줘', { kind: 'list', near: '공덕', type: 'any' }]],
  [['부산 해운대구에 조건 없이 무료인 곳', { kind: 'list', near: '부산 해운대구', type: 'free-only' }]],
  [['홍대입구역 근처 유료 주차장 있는 스타벅스', { kind: 'list', near: '홍대입구역', type: 'paid' }]],
  [['서울 강남구 조건부 무료인 매장', { kind: 'list', near: '서울 강남구', type: 'validation' }]],
  [['여의도에서 1시간 반 주차할 건데 싼 곳', { kind: 'list', near: '여의도', stay: 1.5, cheap: true }]],
  [['수원시 스타벅스 주차 5km 안', { kind: 'list', near: '수원시', radius: 5 }], ['더 넓혀줘', { kind: 'list', near: '수원시', radius: 10 }]],
  [['강남세곡DT점 주차 되나요', { kind: 'store', first: '강남세곡DT' }]],
  [['스타벅스 마포이마트점 근처', { kind: 'list', near: '마포이마트점' }]],
  [['분당구 30분 무료', { kind: 'list', near: '분당구', type: 'free', min: 0.5 }]],
  [['내 주변 주차되는 스타벅스', { kind: 'here' }]],
];

const run = (talks) => {
  const lists = [], wrong = [];
  for (const talk of talks) {
    let prev = {};
    for (const [text, want] of talk) {
      const reply = ask(stores, text, prev), s = reply.state;
      if (want.says) { assert.match(reply.lines.join('\n'), want.says, text); delete want.says; }
      const { kind, first, firstType, ...state } = want;
      const got = { kind: reply.kind, ...Object.fromEntries(Object.keys(state).map((k) => [k, s[k]])), ...(first ? { first: reply.cards[0]?.r.name } : {}), ...(firstType ? { firstType: reply.cards[0]?.r.parkingType } : {}) };
      try { assert.deepEqual(got, want); } catch { wrong.push({ text, want, got }); }
      if (reply.kind === 'list' && s.near) lists.push({ text, near: s.near, type: s.type, min: s.min ?? null, radius: s.radius, stay: s.cheap ? Math.min(6, Math.ceil(s.stay ?? 2)) : null, dt: !!s.dt, names: reply.all.map((id) => nameOf[id]) });
      prev = s;
    }
  }
  return { lists, wrong };
};

// find.search() itself, asked what the chat understood; 조건부·유료 are find.py's "any" narrowed to that kind
const PY = `
import json, re, sys
sys.path.insert(0, sys.argv[1])
from find import load, search
kind = {r["name"]: r["parkingType"] for r in load()}
out = []
for c in json.load(sys.stdin):
    only = {"validation": {"VALIDATION"}, "paid": {"PAID"}, "no-validation": {"FREE", "PAID", "UNKNOWN"}}.get(c["type"])
    text, _ = search(near=c["near"], parking_type="any" if only else c["type"], min_hours=c["min"], radius_km=c["radius"], limit=5000, stay_hours=c["stay"])
    names = re.findall(r"^\\d+\\. 스타벅스 (.+)점 \\([\\d.]+km\\) — ", text, re.M)
    out.append([n for n in names if (not only or kind[n] in only) and (not c["dt"] or "DT" in n)])
print(json.dumps(out))`;
const sameAsFind = (lists) => {
  const want = JSON.parse(execFileSync('python3', ['-c', PY, join(here, '../skills/starbucks-parking/scripts')], { input: JSON.stringify(lists), encoding: 'utf8' }));
  lists.forEach((c, i) => assert.deepEqual(c.names, want[i], c.text));
};

test('questions written while building the rules', () => {
  const { lists, wrong } = run(BUILT);
  assert.deepEqual(wrong, []);
  assert.ok(lists.length >= 15, `${lists.length} lists`);
  sameAsFind(lists);
});

// Written after the rules above were finished, expectations first, then run once. First run: see docs/EVAL.md.
const HELD = [
  [['잠실역 근처에 차 댈 수 있는 스타벅스 어디야', { kind: 'list', near: '잠실역', type: 'any' }]],
  [['일산 쪽으로 가려는데 주차 무료인 스벅 추천해줘', { kind: 'list', near: '일산', type: 'free' }]],
  [['합정역에서 가까운 스타벅스 중에 세 시간 무료 되는 데 있나요?', { kind: 'list', near: '합정역', type: 'free', min: 3 }]],
  [['대전 둔산동 스타벅스 주차 가능한가요', { kind: 'list', near: '대전 둔산동' }]],
  [['광화문에서 4시간 정도 머물 건데 주차비 제일 싼 곳', { kind: 'list', near: '광화문', stay: 4, cheap: true }]],
  [['판교알파돔타워점 주차 가능해?', { kind: 'store', first: '판교알파돔타워' }]],
  [['코엑스 근처', { kind: 'list', near: '코엑스' }]],
  [['해운대에 유료 말고 무료만 보여줘', { kind: 'list', near: '해운대', type: 'free' }]],
  [['송도 스타벅스 주차 되는 곳 3km 이내로', { kind: 'list', near: '송도', radius: 3 }]],
  [['주차비 안 내고 오래 있을 수 있는 광교 매장', { kind: 'list', near: '광교', type: 'free' }]],
  [['신촌 스타벅스 주차', { kind: 'list', near: '신촌' }], ['조건 없는 곳만', { kind: 'list', near: '신촌', type: 'free-only' }], ['한 시간만 있을 거야', { kind: 'list', near: '신촌', type: 'free-only', stay: 1 }]],
  [['아메리카노 얼마야?', { kind: 'help' }]],
  [['건대입구역 말고 성수역 근처로 알려줘', { kind: 'list', near: '성수역' }]],
];

// The leader's review of cd3942b (2026-12-30): 4 of their 22 unseen questions were wrong or passed over a condition in silence.
// The first four conversations start with those; the rest are the negatives asked for with the fix. `says` must be in the reply text.
const REVIEW = [
  [['분당 서현역 스타벅스 주차', { kind: 'list', near: '분당 서현역', type: 'any', says: /거리는 '분당 서현역'에 맞는 매장 한 곳/ }],
    ['유료는 빼줘', { kind: 'list', type: 'free' }], ['조건부는 빼줘', { kind: 'list', type: 'free-only' }],
    ['유료도 상관없어', { kind: 'list', type: 'any' }], ['조건부는 빼줘', { kind: 'list', type: 'no-validation' }],
    ['무료는 빼줘', { kind: 'unsure', type: 'no-validation' }], ['유료로 되는 곳 말고', { kind: 'unsure' }],
    ['유료 주차장은 제외해줘', { kind: 'list', type: 'free' }], ['무료 아니어도 돼', { kind: 'list', type: 'any' }],
    ['유료만 아니면 돼', { kind: 'list', type: 'free' }], ['유료 싫어', { kind: 'list', type: 'free' }],
    ['조건부 없이 유료만', { kind: 'list', type: 'paid' }], ['유료 빼면 몇 곳이야', { kind: 'list', type: 'free' }], ['조건부 말고 그냥 무료', { kind: 'list', type: 'free-only' }]],
  [['판교역 주차비 안 드는 스타벅스', { kind: 'list', near: '판교역', type: 'free', says: /'판교역'에 맞는 매장 2곳의 가운데에서 잰 어림값/ }],
    ['돈 안 들고 주차되는 곳', { kind: 'list', type: 'free' }], ['주차비 안 나오는 데', { kind: 'list', type: 'free' }]],
  [['강남역 토요일에 무료주차', { kind: 'list', near: '강남역', type: 'free', says: /토요일 조건은 거르지 못했습니다/ }],
    ['발렛 되는 곳', { kind: 'list', says: /발렛 조건은 거르지 못했습니다/ }], ['전기차 충전 되는 데는?', { kind: 'list', says: /전기차 충전 조건은 거르지 못했습니다/ }]],
  [['수원시 드라이브스루 주차', { kind: 'list', near: '수원시', dt: true, says: /이름에 DT가 들어간 곳만/ }]],
  [['인천공항 스타벅스 주차', { kind: 'none', near: '인천공항', says: /6곳은 주차가 안 된다고 안내합니다: 인천공항T1/ }]],
  [['유료 말고', { kind: 'need-place' }]],
];

test('questions from the review of the first version', () => {
  const { lists, wrong } = run(REVIEW);
  assert.deepEqual(wrong, []);
  sameAsFind(lists);
});

test('questions written after the rules were finished', () => {
  const { lists, wrong } = run(HELD);
  assert.deepEqual(wrong, []);
  sameAsFind(lists);
});

test('the card shows the steps of a note and the reply names one store with the reason', () => {
  assert.deepEqual(terms('4.주차조건-조건부 무료(영수증 1만원이상 1시간, 2만원이상 2시간, 5만원이상 3시간 무료)'), ['1만원 이상 → 1시간', '2만원 이상 → 2시간', '5만원 이상 → 3시간']);
  assert.deepEqual(terms('4.주차조건-구매시 1시간 무료 파트너등록(이후 10분에 700원)'), ['구매 시 → 1시간']);
  assert.deepEqual(terms('4.주차조건: 유료주차 (최초 30분 : 3,000원 / 추가 10분당 : 1,000원)'), []); // a price list is not a condition
  // a step that drops the least amount says "buy anything"; a note split by day is not one rule: these give the note itself, not a step
  assert.deepEqual(terms('4.주차조건-만원이상 구매고객 1시간 무료'), ['만원 이상 → 1시간']);
  assert.deepEqual(terms('4.주차조건: 12,000원 이상 제품 구매 시 1시간 무료'), ['12,000원 이상 → 1시간']);
  assert.deepEqual(terms('4.주차조건-평일 무료 / 주말 1만원 이상 구매 시 2시간 무료'), []);
  assert.deepEqual(terms('4.주차조건-1만원 이상 구매시 1시간 무료(1만원당 1시간, 최대 4시간)'), []);
  assert.deepEqual(terms('4.주차조건 - 구매시 최대 1시간 30분, 이후 10분당 500원'), ['구매 시 → 1시간 30분']);
  assert.deepEqual(terms('4.주차조건- 유료(영수증제출시최초 1시간 4천원 이후 30분당 2천원 추가요금 )'), []);
  assert.deepEqual(terms('구매 시 1시간, 1만원 이상 2시간, 2만원 이상 최대 3시간 지원 가능'), []); // the steps alone would hide the first one
  const made = stores.filter((r) => terms(r.note).length), part = (r) => r.note.split('[주차]').pop();
  assert.ok(made.length > 300, `${made.length} stores with steps`);
  assert.deepEqual(made.filter((r) => /원\s*(이상|이하|미만)/.test(part(r)) && !terms(r.note).some((x) => x.includes('원'))).map((r) => r.name), []);
  assert.deepEqual(made.filter((r) => /평일|주말|공휴일|휴일|주중|요일/.test(part(r))).map((r) => r.name), []);
  const reply = ask(stores, '판교역 근처 주차'), { best } = reply, fee = (r) => r.fees[reply.hours - 1];
  assert.equal(best.why, '가장 가까운 무료 주차');
  assert.deepEqual([best.r.parkingType, fee(best.r)], ['FREE', 0]);
  const byId = Object.fromEntries(stores.map((r) => [r.id, r]));
  // nothing in the answer is cheaper, and no other free store with a 0 won fee is nearer: the reason given is true of the whole list
  assert.ok(reply.all.every((id) => fee(byId[id]) === null || fee(byId[id]) >= 0));
  assert.equal(reply.all.find((id) => byId[id].parkingType === 'FREE' && fee(byId[id]) === 0), best.r.id);
  assert.equal(ask(stores, '더 보여줘', reply.state).best, undefined);
});

// Answers a Korean parking question from the store data with fixed rules: no AI, no server.
// ask() reads the question; the place search, distance and fees are search.js (the port of find.py). chat.test.mjs holds the questions.
import { around, center, feeFor, locate } from './search.js';

export const PAGE = 5;
const KINDS = { validation: ['VALIDATION'], paid: ['PAID'], 'no-validation': ['FREE', 'PAID', 'UNKNOWN'] }; // asked for by name; the rest are search.js TYPES
const TYPE_WORDS = { any: '주차되는', free: '무료(조건부 포함)로 주차되는', 'free-only': '조건 없이 무료로 주차되는', validation: '조건부 무료인', paid: '유료 주차인', 'no-validation': '조건부 무료를 뺀, 주차되는' };
const NUM = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };
const HOURS = /(\d+(?:\.\d+)?|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*시간(\s*반)?|(\d+)\s*분|반\s*시간/;
const STAY = /있을|있으려|있다가|있을건|머물|머무|동안|세워|세울|댈|대려|대놓|주차할|주차하면|주차하려|얼마|요금|주차비|비용|가격/;
const MORE = /^(조금만?\s*)?(더|다음|나머지|계속)\s*(보여|알려|없|있|줘|$)|더\s*보여|더\s*알려|다음\s*(거|것|곳)|나머지/;
const WIDER = /넓혀|넓게|더\s*멀리|멀어도|범위/;
const HERE = /^(내|제|여기|현재)\s*(위치|주변|근처|근방)|(내|현재)\s*위치/;
const NEARBY = /근처|주변|부근|인근|근방|쪽/;
// words of a question that are never a place; a token is dropped when the whole of it matches
const STOP = new RegExp('^(' + [
  '내가', '나', '난', '저', '제가', '저는', '우리', '지금', '오늘', '내일', '이따', '이따가', '주말.*', '평일.*', '공휴일.*', '휴일.*', '[월화수목금토일]요일.*', '발렛.*', '발레.*', '전기차.*', '충전.*', '야간.*', '심야.*', '새벽.*', '밤에', '장애인.*', '드라이브.*', '스루.*', 'DT.*', 'dt.*', '대형.*', '기계식.*', '저녁에?', '아침에?', '혹시', '좀', '한번', '그', '그럼', '그러면', '그리고', '그런데', '근데', '그중에?', '거기서?', '중에서?',
  '주차.*', '무료.*', '유료.*', '공짜.*', '조건.*', '돈', '안', '내고', '내는', '드는', '들고', '나오는', '빼.*', '제외.*', '싫.*', '아니.*', '않.*', '가는데.*', '가려는데.*', '가려고.*', '갈건데.*', '갈', '건데.*', '거야', '거에요', '거예요', '가요', '가', '가고', '가서', '가면',
  '근처.*', '주변.*', '부근.*', '인근.*', '근방.*', '쪽.*', '있.*', '없.*', '되.*', '돼.*', '됨', '될까.*', '가능', '가능[한해하할함].*', '알려.*', '찾아.*', '찾고.*', '찾는.*', '보여.*', '추천.*', '어디.*', '어때.*', '어떤.*', '어느.*',
  '곳.*', '데', '매장.*', '지점.*', '차', '차를', '차가', '차로', '차는', '얼마.*', '요금.*', '주차비.*', '비용.*', '가격.*', '정도', '이상', '넘게', '더', '만', '다', '전부', '모두', '싼', '싸게', '저렴.*', '가까운', '제일', '가장', '순으로', '순',
  '하는데', '할건데', '하려는데', '하고', '싶.*', '커피.*', '카페.*', '마시.*', '약속.*', '미팅.*', '친구.*', '세울.*', '세워.*', '댈.*', '머물.*', '머무.*', '동안', '다른', '말고', '빼고', '뭐.*', '왜.*', '언제.*', '누구.*', '안녕.*', '고마.*', '감사.*', '날씨.*', '메뉴.*', '영업.*', '몇.*',
].join('|') + ')$');
const PARTICLE = /(쪽으로|쪽에서|쪽에는|쪽에|쪽은|쪽이|쪽|근처에서|근처에는|근처에|근처는|근처|주변에|주변|부근에|부근|인근에|인근|에서는|에서|에는|으로|이랑|이나|에도|인데요|인데|이에요|예요|입니다|이야|이요|에|로|은|는|이|가|을|를|의|도|엔|요)$/;

const norm = (s) => s.replaceAll(' ', '').toLowerCase();
const dur = (m) => [Math.floor(m / 60) && `${Math.floor(m / 60)}시간`, m % 60 && `${m % 60}분`].filter(Boolean).join(' ');
const uniq = (xs) => [...new Set(xs)];
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c < 0 || c > 11171 ? `${a}(${b})` : c % 28 ? a : b); }; // 판교역은, 성수는

let vocabOf = null, vocab = null; // exact place words of the data: 구로 and 을지로 are places, not 구 + 로
const words = (stores) => {
  if (vocabOf !== stores) {
    vocabOf = stores;
    vocab = new Set(stores.flatMap((r) => [r.name, r.dong, r.dong.replace(/[동읍면가]$/, ''), r.sido, ...r.gugun.split(' ').flatMap((g) => [g, g.replace(/[시군구]$/, '')]), ...r.address.replace(/[()]/g, ' ').split(/\s+/)]).map(norm));
  }
  return vocab;
};

/** "판교역쪽으로" → "판교역": the form of a token to look up, '' when no form of it is in the data. */
const bare = (stores, token) => {
  const forms = [token];
  for (let t = token, m; forms.length < 3 && (m = t.match(PARTICLE)) && t.length - m[0].length > 1;) forms.push(t = t.slice(0, -m[0].length));
  const known = forms.find((f) => words(stores).has(norm(f)));
  if (known) return known;
  return forms.reverse().find((f) => { const m = locate(stores, f); return m.rows.length || m.sidos; }) ?? '';
};

const hoursOf = (text) => {
  const m = text.match(HOURS);
  if (!m) return null;
  if (m[3]) return +m[3] / 60;
  if (!m[1]) return 0.5;
  return (NUM[m[1]] ?? +m[1]) + (m[2] ? 0.5 : 0);
};

// A kind word can be wanted or thrown out ("유료는 빼줘"). Reading that backwards is the worst mistake here, so a negative that is not plainly tied to one kind gives `unsure` and the chat asks.
const NEG = '(?:빼|말고|없이|제외|싫|아닌|아니|않|거르|걸러)';
const TIED = new RegExp('^(?:\\s*(?:주차장?|주차|매장|곳|데|인|은|는|도|이|가|만|을|를))*\\s*' + NEG);
const typeOf = (text) => {
  if (/(무료|유료|조건부|공짜)[이가]?\s*아니(어도|여도|라도)|유료\s*(도|여도|라도|포함)|상관\s*없|전부|모두|다\s*보여|아무\s*데나/.test(text)) return { type: 'any' };
  const yes = new Set(), no = new Set();
  let t = text.replace(/조건\s*(이|은|도)?\s*없[가-힣]*|그냥\s*무료|완전\s*무료|무조건\s*무료|아무\s*조건/, () => { yes.add('free-only'); return ' '; });
  if (/(돈|주차비|요금)\s*(이|을|를|은)?\s*안\s*(내|들|드|나오|나와|받)/.test(t)) yes.add('free');
  for (const [kind, word] of [['validation', /조건부(\s*무료)?/], ['paid', /유료/], ['free', /무료|공짜/]]) {
    const m = t.match(word);
    if (!m) continue;
    const rest = t.slice(m.index + m[0].length);
    if (TIED.test(rest)) no.add(kind);
    else if (new RegExp(NEG).test(rest.slice(0, 12))) return { unsure: true };
    else yes.add(kind);
    t = t.slice(0, m.index) + ' ' + rest;
  }
  if (no.has('free')) return yes.has('paid') ? { type: 'paid' } : yes.has('validation') ? { type: 'validation' } : { unsure: true }; // without 무료: with or without 조건부 무료?
  if (no.has('paid') && no.has('validation')) return { type: 'free-only' };
  if (no.has('paid')) return { type: yes.has('validation') ? 'validation' : yes.has('free-only') ? 'free-only' : 'free' };
  if (no.has('validation')) return yes.has('paid') ? { type: 'paid' } : yes.has('free') || yes.has('free-only') ? { type: 'free-only' } : { drop: 'validation' };
  if (yes.has('free-only')) return { type: 'free-only' };
  if (yes.has('free') && yes.has('paid')) return { type: 'any' };
  for (const k of ['validation', 'free', 'paid']) if (yes.has(k)) return { type: k };
  return {};
};

// asked for, but not in the data as something to filter by: the reply says so instead of passing over it
const CANNOT = [[/[월화수목금토일]요일|평일|주말|공휴일|휴일/, null], [/발렛|발레/, '발렛'], [/전기차|충전/, '전기차 충전'], [/야간|심야|새벽|밤에/, '시간대'], [/장애인/, '장애인 주차'], [/대형\s*차|SUV|suv|기계식/, '차 크기']];
const DT = /드라이브\s*스루|(?<![가-힣A-Za-z])DT(?![A-Za-z])/i;

/** What a question asks for: { near | name | here, type | drop | unsure, min, stay, cheap, dt, cannot, radius, more, wider, lost }. Only what the text says is set. */
export const read = (stores, text) => {
  const q = {}, said = text.replace(/[?!.,~…"'“”‘’()]/g, ' ').replace(/스타벅스|스벅|별다방/g, ' ').trim();
  if (MORE.test(said)) q.more = true;
  if (WIDER.test(said)) q.wider = true;
  if (HERE.test(said)) q.here = true;
  const km = said.match(/(\d+(?:\.\d+)?)\s*(km|킬로|키로)/i);
  if (km) q.radius = Math.min(10, Math.max(0.5, +km[1]));
  const hours = hoursOf(said);
  Object.assign(q, typeOf(said));
  if (DT.test(said)) q.dt = true;
  q.cannot = CANNOT.filter(([re]) => re.test(said)).map(([re, word]) => word ?? said.match(re)[0]);
  if (/싼|싸게|저렴|제일\s*적게/.test(said)) q.cheap = true;
  if (hours && /무료|공짜/.test(said) && !STAY.test(said)) { q.min = hours; q.type ??= 'free'; } else if (hours) q.stay = hours;
  else if (STAY.test(said) && /얼마|요금|주차비|비용|가격/.test(said)) q.fee = true; // asks the price without saying how long

  const tokens = said.replace(new RegExp(HOURS, 'g'), ' ').replace(/\d+(?:\.\d+)?\s*(km|킬로|키로)/gi, ' ').split(/\s+/).filter(Boolean);
  // "공덕점 주차 돼?" is about that store; "공덕점 근처" is a place
  const at = tokens.findIndex((t) => /.점(은|는|이|에|도|에는|의|이요|요)?$/.test(t) && !/^(지점|매장|어느|어떤)/.test(t));
  if (at >= 0 && !NEARBY.test(tokens.slice(at).join(' ').replace(/점[^ ]*/, ''))) {
    const name = tokens.slice(Math.max(0, at - 1), at + 1).join(' ').replace(/점[^점]*$/, ''), one = tokens[at].replace(/점[^점]*$/, '');
    q.name = stores.some((r) => norm(r.name).includes(norm(name))) ? name : one; // "강남 R점" is one name, "그럼 공덕점" is not
    return q;
  }
  const left = tokens.filter((t, i) => t.length > 1 && !STOP.test(t) && !/^(말고|빼고|아니고|대신)/.test(tokens[i + 1] ?? '')); // "건대입구역 말고 성수역": the second one
  for (let n = Math.min(3, left.length); n > 0 && !q.near; n--) {
    for (let i = 0; i + n <= left.length && !q.near; i++) {
      const last = bare(stores, left[i + n - 1]);
      if (last.length < 2) continue;
      const span = [...left.slice(i, i + n - 1), last].join(' '), m = locate(stores, span);
      if (m.rows.length || m.sidos) q.near = span;
    }
  }
  // a word that reads like a place but is not in the data: say so instead of answering something else
  if (!q.near && !q.here) {
    q.lost = tokens.map((t, i) => [t.replace(PARTICLE, ''), t, tokens[i + 1] ?? '']).find(([t, raw, next]) => !STOP.test(raw) && t.length > 1
      && ((t.length > 2 && /[역동구시군읍면]$/.test(t)) || /(쪽|근처|주변|부근|인근)[가-힣]*$/.test(raw) || /^(근처|주변|부근|인근|근방|쪽|가는데|가려|갈)/.test(next)))?.[0] ?? '';
  }
  return q;
};

const sentence = (r) => {
  const m = r.freeMinutes, most = m === 'unlimited' ? '시간 제한 없이' : m ? `최대 ${dur(+m)}` : '';
  return {
    FREE: `${most || '주차가'} 무료입니다.`,
    VALIDATION: `조건을 채우면 ${most ? most + ' ' : ''}무료입니다. 조건은 아래 안내에 있습니다.`,
    PAID: '유료 주차입니다.',
    UNKNOWN: '주차장은 있지만 요금 안내가 없습니다.',
    UNAVAILABLE: '주차가 안 된다고 안내한 매장입니다.',
  }[r.parkingType];
};

/**
 * The purchase steps of a note as short lines: "2만원 이상 → 2시간". [] unless every step is certain: a wrong short line misleads more than
 * the note does, so a note that depends on the day, prices per amount ("1만원당"), or has an amount this cannot pair with a time gives [].
 */
export const terms = (note) => {
  const t = note.split('[주차]').pop();
  if (/평일|주말|공휴일|휴일|주중|[월화수목금토일]요일|원\s*당|유료/.test(t)) return [];
  const TIME = '(\\d+\\s*시간(?:\\s*\\d+\\s*분)?|\\d+\\s*분)(?!\\s*(?:당|마다|초과|이내|이후|\\d[\\d,]*\\s*[천만]?\\s*원))'; // not a rate, not a price for that time
  const steps = [...t.matchAll(new RegExp('(\\d[\\d,]*\\s*(?:만|천)?\\s*원|만\\s*원|천\\s*원)\\s*(이상|이하|미만)[^0-9/,→]{0,12}?' + TIME, 'g'))].map((m) => `${m[1].replace(/\s/g, '')} ${m[2]} → ${m[3].replace(/\s+/g, ' ')}`);
  const amounts = t.match(/원\s*(이상|이하|미만)/g)?.length ?? 0;
  const plain = [...t.matchAll(new RegExp('(구매|결제|영수증|차량\\s*등록)[^0-9/,원]{0,8}?' + TIME, 'g'))].filter((m) => !/원\s*(이상|이하|미만)/.test(t.slice(Math.max(0, m.index - 14), m.index))); // a time for buying anything
  if (amounts) return steps.length === amounts && !plain.length ? uniq(steps) : []; // "구매 시 1시간, 1만원 이상 2시간": steps alone would drop the first
  const m = plain[0];
  return m ? [`${{ 구매: '구매 시', 결제: '결제 시', 영수증: '영수증 제시' }[m[1]] ?? '차량 등록'} → ${m[2].replace(/\s+/g, ' ')}`] : [];
};

/** The one store to look at first, and in words how it was chosen. Only the fee worked out from the note, the kind and the distance decide. */
export const bestOf = (hits, hours) => {
  const known = hits.filter(({ r }) => feeFor(r, hours) != null);
  if (!known.length) return { ...hits[0], why: '가장 가까운 곳', rule: `고른 기준: 안내문만으로 ${hours}시간 주차비를 계산할 수 있는 곳이 없어, 가장 가까운 곳입니다.` };
  const key = ({ r, d }) => [feeFor(r, hours), r.parkingType === 'FREE' ? 0 : 1, d];
  const top = known.reduce((a, b) => { const x = key(a), y = key(b); return (y[0] - x[0] || y[1] - x[1] || y[2] - x[2]) < 0 ? b : a; });
  const f = feeFor(top.r, hours), left = hits.length - known.length;
  return {
    ...top,
    why: f ? `${hours}시간 예상 주차비가 가장 적은 곳` : top.r.parkingType === 'FREE' ? '가장 가까운 무료 주차' : `조건을 채우면 ${hours}시간 0원인 가장 가까운 곳`,
    rule: `고른 기준: ${hours}시간 예상 주차비가 가장 적은 곳, 같으면 조건부가 아닌 무료, 그다음 가까운 곳.${left ? ` 주차비를 계산하지 못한 ${left}곳은 빼고 골랐습니다.` : ''}`,
  };
};

const HELP = ['이렇게 물어보세요: 동네·역·매장 이름과 함께 무료인지, 몇 시간 머무는지.', '주차 말고 다른 것(메뉴, 영업시간, 실시간 빈자리)은 자료에 없어 답하지 못합니다.'];
export const EXAMPLES = ['판교역 근처에 주차되는 스타벅스 있어?', '강남역 2시간 무료 주차 되는 곳', '성수동에서 3시간 있으면 주차비 얼마야?', '가로수길점 주차 돼?'];

/**
 * One turn. `prev` is the `state` of the reply before (follow-ups build on it); `point` = { lat, lng, label } answers around a position.
 * Reply: { kind, lines, cards: [{ r, d, plain }], best, hours, at, radius, none, picks, all (every matching store id, in order), state }.
 */
export const ask = (stores, text, prev = {}, point = null) => {
  const q = read(stores, text), reply = (kind, lines, extra = {}) => ({ kind, lines, cards: [], none: [], picks: [], all: [], state: prev, ...extra });
  if (q.here && !point) return reply('here', []);

  if (q.name) { // one store by name, parking or not
    const key = norm(q.name), found = stores.filter((r) => norm(r.name).includes(key)), exact = found.filter((r) => norm(r.name) === key);
    const rows = exact.length ? exact : found, hours = Math.min(6, Math.ceil(q.stay ?? prev.stay ?? 2));
    if (!rows.length) {
      const like = stores.filter((r) => norm(r.name).startsWith(key.slice(0, 2))).slice(0, 5).map((r) => `${r.name}점 주차 돼?`);
      return reply('no-store', [`'${q.name}점'은 자료에 없습니다. 주차 안내가 있는 매장만 모았습니다.`, ...(like.length ? ['이름이 비슷한 매장:'] : [])], { picks: like });
    }
    const lines = rows.length === 1
      ? [`${rows[0].name}점: ${sentence(rows[0])}`]
      : [`이름에 '${josa(q.name, "'이", "'가")} 들어간 매장이 ${rows.length}곳 있습니다.${rows.length > PAGE ? ` ${PAGE}곳만 보여 드립니다. 매장 이름을 더 정확히 넣어 주세요.` : ''}`];
    if (q.cannot.length) lines.push(`${q.cannot.join(', ')} 조건은 따로 확인하지 못했습니다. 안내문을 확인하세요.`);
    return reply('store', lines, {
      cards: rows.slice(0, PAGE).map((r) => ({ r, d: null, plain: sentence(r) })), hours, all: rows.map((r) => r.id),
      picks: rows.length === 1 ? ['이 근처 주차되는 다른 곳'] : [],
      state: { ...(rows.length === 1 ? { point: { lat: rows[0].lat, lng: rows[0].lng, label: `${rows[0].name}점` } } : {}), type: 'any', radius: 2, shown: PAGE, stay: q.stay ?? prev.stay },
    });
  }

  const fee = q.fee && (prev.near || prev.point || /주차|요금/.test(text)); // "아메리카노 얼마야?" is not about parking
  const asked = q.type || q.drop || q.unsure || q.dt || q.cannot.length || q.min || q.stay || fee || q.cheap || q.radius || q.wider || q.more;
  const follow = !q.near && !point && (asked || NEARBY.test(text) || /다른/.test(text)); // builds on the question before
  if (!q.near && !point && q.lost) return reply('unknown-place', [`'${josa(q.lost, "'을", "'를")} 자료에서 찾지 못했습니다. 동 이름이나 가까운 역 이름으로 물어보세요.`], { picks: uniq(stores.filter((r) => r.name.startsWith(q.lost.slice(0, 2))).map((r) => r.name)).slice(0, 4).map((n) => `${n} 근처`) });
  if (follow && !prev.near && !prev.point) return reply('need-place', ['어느 동네인지 알려 주세요. 예: 판교역, 성수동, 서울 강남구'], { state: { ...prev, ...pickOf(q) } });
  if (!q.near && !point && !follow) return reply('help', HELP, { picks: EXAMPLES });
  if (follow && q.unsure && !prev.near && !prev.point) return reply('need-place', ['어느 동네인지 알려 주세요. 예: 판교역, 성수동, 서울 강남구']);

  const keep = follow || !prev.near || /^(그럼|그러면|그리고)/.test(text.trim()) || point; // a new place starts over, unless it continues ("그럼 강남역은?")
  const s = { type: 'any', radius: 2, ...(keep ? prev : {}), ...pickOf(q), shown: PAGE };
  if (q.drop) s.type = s.type === 'free' || s.type === 'free-only' ? 'free-only' : s.type === 'validation' ? 'any' : 'no-validation';
  if (q.unsure) {
    return reply('unsure', ['무료·조건부 무료·유료 중 무엇을 넣고 뺄지 확실하지 않습니다. 반대로 답하지 않도록 여쭙니다. 어느 쪽인가요?'],
      { picks: ['무료만', '조건 없이 무료만', '조건부 무료만', '유료만', '유료도 상관없어'], state: q.near ? { ...s, near: q.near, point: undefined } : prev });
  }
  if (q.near) { s.near = q.near; delete s.point; }
  if (point) { s.point = point; delete s.near; }
  if (q.type === 'any') { delete s.min; if (!q.dt) delete s.dt; } // "유료도 상관없어" drops the free-time wish too
  if (q.fee && !s.stay) s.stay = 2;
  if (q.wider) s.radius = s.radius < 5 ? 5 : 10;

  let at = s.point, notes = [], basis = '';
  if (!at) {
    const m = locate(stores, s.near);
    if (m.sidos) return reply('which', [`${josa(s.near, '은', '는')} 여러 지역에 있는 이름입니다. 어디인가요?`], { picks: m.sidos, state: { ...s, near: undefined } });
    const c = center(m.rows), sorted = [...c.dists].sort((a, b) => a - b);
    if (sorted[sorted.length >> 1] > 5) { // the matches are spread over a region: their middle is nowhere
      const n = {}; m.rows.forEach((r) => { const g = `${r.sido} ${r.gugun}`; n[g] = (n[g] ?? 0) + 1; });
      const groups = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 6);
      return reply('which', [`${josa(s.near, '은', '는')} 범위가 넓습니다. 구나 역 이름으로 좁혀 주세요.`], { picks: groups, state: { ...s, near: undefined } });
    }
    if (Math.max(...c.dists) > 15) notes.push('같은 이름이 다른 지역에도 있습니다. 시·구를 붙이면 더 정확합니다.');
    at = { lat: c.lat, lng: c.lng, label: s.near };
    basis = m.rows.length > 1 ? `거리는 자료에서 '${s.near}'에 맞는 매장 ${m.rows.length}곳의 가운데에서 잰 어림값입니다. ${josa(s.near, '이', '가')} 실제로 있는 자리와 다를 수 있습니다.`
      : `거리는 '${s.near}'에 맞는 매장 한 곳(${m.rows[0].name}점)에서 잰 값입니다.`;
  }

  const hours = Math.min(6, Math.ceil(s.stay ?? 2));
  const found = around(stores, { ...at, radius: s.radius, type: KINDS[s.type] ? 'any' : s.type, hours, sort: s.cheap ? 'fee' : 'near' });
  const hits = found.hits.filter(({ r }) => (!KINDS[s.type] || KINDS[s.type].includes(r.parkingType))
    && (!s.min || r.freeMinutes === 'unlimited' || +r.freeMinutes >= s.min * 60) && (!s.dt || r.name.includes('DT')));
  if (s.dt) notes.push('드라이브스루는 매장 이름에 DT가 들어간 곳만 골랐습니다.');
  if (q.cannot.length) notes.push(`${q.cannot.join(', ')} 조건은 거르지 못했습니다. 매장마다 안내문을 확인하세요.`);
  if (basis && !q.more) notes.push(basis);
  const count = (k) => hits.filter(({ r }) => r.parkingType === k).length, where = `${at.label} ${s.point ? '' : '근처 '}${s.radius}km 안`;
  const kinds = [['FREE', '무료'], ['VALIDATION', '조건부 무료'], ['PAID', '유료'], ['UNKNOWN', '요금 안내 없음']].filter(([k]) => count(k)).map(([k, w]) => `${w} ${count(k)}곳`).join(' · ');
  const want = (s.dt ? '드라이브스루(DT)이고 ' : '') + TYPE_WORDS[s.type] + (s.min ? `, 무료 시간이 ${dur(s.min * 60)} 이상인` : '');
  const from = q.more ? prev.shown ?? PAGE : 0, state = { ...s, shown: from + PAGE };
  if (!hits.length) {
    const off = found.none.map(({ r }) => r.name);
    return reply('none', [`${where}에는 ${want} 스타벅스가 자료에 없습니다.`,
      ...(off.length ? [`이 범위에 자료가 있는 매장 가운데 ${off.length}곳은 주차가 안 된다고 안내합니다: ${off.slice(0, 6).join(', ')}${off.length > 6 ? ` 외 ${off.length - 6}곳` : ''}`] : []), ...notes], {
      at, radius: s.radius, hours, state, // the stores without parking are in the text above, not folded away
      picks: [...(s.radius < 10 ? [`${s.radius < 5 ? 5 : 10}km까지 넓혀줘`] : []), ...(s.type !== 'any' || s.min ? ['유료도 상관없어'] : [])], cannot: q.cannot,
    });
  }
  if (q.more && from >= hits.length) return reply('end', [`더 없습니다. ${where}에서 조건에 맞는 곳은 ${hits.length}곳이 전부입니다.`], { state, picks: s.radius < 10 ? [`${s.radius < 5 ? 5 : 10}km까지 넓혀줘`] : [] });
  const page = hits.slice(from, state.shown);
  const lines = [
    q.more ? `${page.length > 1 ? `${from + 1}번째부터 ` : ''}${from + page.length}번째입니다(모두 ${hits.length}곳).`
      : `${where}에 ${want} 스타벅스가 ${hits.length}곳 있습니다.${hits.length > page.length ? ` ${s.cheap ? '주차비가 싼' : '가까운'} 순으로 ${page.length}곳입니다.` : ''}`,
    ...(q.more ? [] : [kinds]),
    `오른쪽 금액은 ${hours}시간 머물 때 예상 주차비입니다(무료 조건을 다 채웠을 때).`
      + (s.stay && s.stay > 6 ? ' 6시간까지만 계산합니다.' : s.stay && s.stay !== hours ? ` ${dur(s.stay * 60)}은 ${hours}시간으로 올려 계산했습니다.` : ''),
    ...notes,
  ];
  return reply('list', lines, {
    ...(q.more ? {} : { best: bestOf(hits, hours) }),
    cards: page.map(({ r, d }) => ({ r, d, plain: sentence(r) })), hours, at, radius: s.radius, state, all: hits.map(({ r }) => r.id), none: found.none.map(({ r }) => r.name),
    picks: [...(hits.length > state.shown ? ['더 보여줘'] : []), ...(s.type === 'any' && !q.more ? ['그중에 무료만'] : []), ...(!s.stay && !q.more ? ['3시간 있을 건데'] : [])],
  });
};

const pickOf = (q) => Object.fromEntries(['type', 'min', 'stay', 'cheap', 'radius', 'dt'].filter((k) => q[k] !== undefined).map((k) => [k, q[k]]));

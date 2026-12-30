import { ask, EXAMPLES, terms } from './chat.js';
import { around, center, feeFor, locate, placeText } from './search.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }; // text only: notes never become HTML
const link = (text, href) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
const KIND = { FREE: '무료', VALIDATION: '조건부 무료', PAID: '유료', UNKNOWN: '요금 안내 없음', UNAVAILABLE: '주차 안 됨' };
const USUAL = { hours: '2', type: 'any', radius: '2', sort: 'near' };
const opt = $('form').elements; // opt.hours.value etc., radio group and selects alike
let stores = [], at = null; // at: { lat, lng, label, text } = what is being looked around; text only for a typed place
let pins = {}, rows = {}, chosen = ''; // the pin and the card of each store on screen

const map = window.L?.map('map', { zoomControl: false }).setView([37.55, 126.99], 12); // the list works without the map
if (map) {
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  map.on('zoomend', () => declutter());
  map.on('dragend', () => { $('again').hidden = !stores.length || document.body.classList.contains('chat'); });
} else $('map').append('지도를 불러오지 못했습니다. 목록은 그대로 쓸 수 있습니다.');
const layer = map && L.layerGroup().addTo(map);

const won = (n) => (n ? `${n.toLocaleString('ko-KR')}원` : '0원');
const freeText = (m) => {
  if (m === 'unlimited') return '시간 제한 없음';
  const h = Math.floor(m / 60), r = m % 60;
  return m ? `무료 최대 ${[h && `${h}시간`, r && `${r}분`].filter(Boolean).join(' ')}` : '';
};
// "0원" alone would hide the condition (건대스타시티: spend 50,000 won)
const feeWords = (r, f) => (f === null ? ['안내문 확인', ''] : [(f ? '약 ' : '') + won(f), r.parkingType === 'VALIDATION' ? '조건 채우면 ' : '']);
const lines = (note) => note.split(/\s+(?=[2-9]\s?\.+\s*[가-힣])/); // the notes are numbered lists written in one line
// what decides the visit: price, condition, days it is closed, cars it does not take. The full note stays one tap away
const KEY = /조건|무료|유료|\d\s*원|만원|천원|평일|주말|공휴일|불가|제외|기계식|소형|만\s*가능|시간/;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const say = (text, ...more) => $('status').replaceChildren(el('p', '', text), ...(more.length ? [el('p', '', ...more)] : []));
const choices = (texts, run) => $('picks').replaceChildren(...texts.map((t) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => run(t); return b; }));

// Prices that would cover each other: the first in the list (nearest or cheapest) and the chosen one keep theirs, the others shrink to a dot
const declutter = () => {
  const put = [], ids = Object.keys(pins).sort((a, b) => (b === chosen) - (a === chosen) || pins[a].rank - pins[b].rank);
  for (const id of ids) {
    const e = pins[id].getElement(), { x, y } = map.latLngToContainerPoint(pins[id].getLatLng());
    e.classList.remove('dot');
    const w = e.offsetWidth / 2, box = [x - w, y - 14, x + w, y + 14];
    if (put.some((b) => box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3])) e.classList.add('dot'); else put.push(box);
    pins[id].setZIndexOffset(id === chosen ? 1000 : e.classList.contains('dot') ? -1000 : 0); // a dot never covers a price
  }
};

const pick = (id, from) => {
  chosen = id;
  document.querySelectorAll('.on').forEach((e) => e.classList.remove('on'));
  rows[id]?.classList.add('on');
  Object.entries(pins).forEach(([k, p]) => { if (k === id) p.getElement().classList.add('on'); });
  if (from !== 'list') rows[id]?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  if (from !== 'map' && pins[id]) map.panTo(pins[id].getLatLng());
  if (map) declutter();
};

// One store: kind as a coloured word, the free time and its steps large, the fee for the stay, then where to go. The note itself opens on request.
const card = ({ r, d }, hours) => { // d: null for a store asked by name
  const off = r.parkingType === 'UNAVAILABLE', f = feeFor(r, hours), name = el('button', '', r.name); name.type = 'button';
  const all = lines(r.note), steps = off ? [] : terms(r.note), key = all.filter((t) => KEY.test(t)).map((t) => t.replace(/^\d\s?\.+\s*/, ''));
  const free = freeText(r.freeMinutes), big = off ? '주차가 안 된다고 안내한 매장' : free || { PAID: '유료 주차', VALIDATION: '조건을 채우면 무료', FREE: '무료 주차', UNKNOWN: '요금 안내가 없음' }[r.parkingType];
  const way = link('길찾기', `https://map.kakao.com/link/to/${encodeURIComponent(`스타벅스 ${r.name}점`)},${r.lat},${r.lng}`); way.className = 'way';
  const more = el('button', '', '안내문 원문'), full = el('p', 'note all', ...all.map((t) => el('span', '', t))); more.type = 'button'; full.hidden = true; more.ariaExpanded = 'false';
  more.onclick = (e) => { e.stopPropagation(); full.hidden = !full.hidden; more.ariaExpanded = String(!full.hidden); };
  const li = el('li', r.parkingType,
    el('div', 'top', el('span', 'chip', KIND[r.parkingType]), el('h2', '', name), ...(d === null ? [] : [el('span', 'dist', `${d.toFixed(1)}km`)])),
    el('p', 'big', big),
    ...(steps.length ? [el('p', 'steps', ...steps.map((t) => el('span', '', t)))] : off || !key.length ? [] : [el('p', 'note', ...key.slice(0, 2).map((t) => el('span', '', t)))]),
    ...(off ? [] : [el('p', 'pay', el('span', '', `${hours}시간 예상 주차비`),
      f === null ? el('b', 'no', '안내문만으로는 계산 못 함') : el('b', '', ...(r.parkingType === 'VALIDATION' && !f ? [el('small', '', '조건 채우면 ')] : []), (f ? '약 ' : '') + won(f)))]),
    el('div', 'go', way, link('네이버 지도', 'https://map.naver.com/p/search/' + encodeURIComponent(`스타벅스 ${r.name}점`)), more), full);
  rows[r.id] = li;
  li.onclick = (e) => { if (!e.target.closest('a, .all')) pick(r.id, 'list'); };
  return li;
};

const render = (fit) => {
  rows = {}; $('picks').replaceChildren(); $('list').replaceChildren(); $('none').hidden = $('again').hidden = true;
  if (!at) return draw();
  const hours = +opt.hours.value, radius = +opt.radius.value;
  const { hits, none } = around(stores, { ...at, radius, hours, type: opt.type.value, sort: opt.sort.value });
  const cheap = hits.filter(({ r }) => feeFor(r, hours) !== null).sort((a, b) => feeFor(a.r, hours) - feeFor(b.r, hours) || a.d - b.d)[0];
  if (hits.length) {
    say(`${at.label} ${radius}km 안 ${hits.length}곳`, ...(cheap ? [`${hours}시간 가장 싼 곳: `, el('b', '', cheap.r.name), ' ' + feeWords(cheap.r, feeFor(cheap.r, hours)).reverse().join('')] : []));
  } else {
    say(`${at.label} ${radius}km 안에는 조건에 맞는 곳이 없습니다.`);
    const next = radius < 5 ? 5 : 10;
    if (radius < 10) choices([`${next}km까지 넓히기`], () => { opt.radius.value = next; update(true); });
  }
  $('list').replaceChildren(...hits.map((x) => card(x, hours)));
  if (none.length) {
    $('none').hidden = false;
    $('none').firstElementChild.textContent = `주차가 안 된다고 안내한 매장 ${none.length}곳`;
    $('none').lastElementChild.replaceChildren(...none.map(({ r, d }) => el('li', '', `${r.name} (${d.toFixed(1)}km)`)));
  }
  draw(at, radius, hits, hours, fit);
};

// the map for a result of the search or of the chat; radius 0: one store asked by name
const draw = (at, radius, hits, hours, fit) => {
  layer?.clearLayers(); pins = {}; chosen = '';
  if (!map || !at) return;
  if (radius) L.circle(at, { radius: radius * 1000, color: '#17203a', weight: 1.5, opacity: .45, dashArray: '5 6', fill: false, interactive: false }).addTo(layer);
  if (at.me) L.marker(at, { icon: L.divIcon({ className: 'me' }), title: '내 위치', keyboard: false }).addTo(layer);
  hits.forEach(({ r }, rank) => {
    const f = feeFor(r, hours), [fee, before] = feeWords(r, f);
    pins[r.id] = L.marker(r, { icon: L.divIcon({ className: 'pin ' + r.parkingType, html: f == null ? 'P' : won(f), iconSize: null }), title: `${r.name}, ${KIND[r.parkingType]}, ${before}${fee}`, riseOnHover: true })
      .on('click', () => pick(r.id, 'map')).addTo(layer);
    pins[r.id].rank = rank;
  });
  if (fit) map.fitBounds(hits.length ? L.latLngBounds(hits.map(({ r }) => [r.lat, r.lng])).extend(at) : L.latLng(at).toBounds((radius || 1) * 2000), { padding: [36, 36], maxZoom: 16, animate: false });
  declutter();
};

// the address keeps a typed search, so a result can be shared; a position from the device or the map is never put there
const update = (fit) => {
  const p = new URLSearchParams();
  if (at?.text) p.set('q', at.text);
  for (const k in USUAL) if (opt[k].value !== USUAL[k]) p.set(k, opt[k].value);
  history.replaceState(null, '', p.size ? '?' + p : location.pathname);
  render(fit);
};

const find = (text) => {
  opt.q.value = text;
  const { rows, sidos } = locate(stores, text);
  at = rows.length ? { ...center(rows), label: placeText(text), text: text.trim() } : null;
  update(true);
  if (sidos) { say('여러 지역에 있는 이름입니다. 어디인가요?'); choices(sidos, find); }
  else if (!at) say(text.trim() ? `'${text.trim()}'에 맞는 곳을 찾지 못했습니다. 동 이름이나 가까운 역 이름으로 찾아보세요.` : '동네나 역 이름을 넣어 주세요.');
  else if (Math.max(...at.dists) > 15) $('status').append(el('p', '', '같은 이름이 여러 지역에 있습니다. 시·구를 붙이면 더 정확합니다.'));
};
const findAt = (point, fit) => { opt.q.value = ''; at = point; update(fit); };

$('form').onsubmit = (e) => { e.preventDefault(); if (stores.length) { find(opt.q.value); opt.q.blur(); } };
$('form').onchange = (e) => { if (at && e.target.name in USUAL) update(e.target.name === 'radius'); };
$('again').onclick = () => { const { lat, lng } = map.getCenter(); findAt({ lat, lng, label: '지도 가운데' }, false); };

// chat: chat.js works out the reply from the same data; here it only becomes elements (text nodes, so nothing typed or stored runs as HTML)
let talk = {}, shown = null; // talk: what the last reply was about, for follow-ups; shown: the reply on the map
const bubble = (cls, ...kids) => { const b = el('div', 'msg ' + cls, ...kids); $('log').append(b); return b; };
const CHIPS = ['그중에 무료만', '3시간 있을 건데']; // the filter bar says these
const sayReply = (reply) => {
  talk = reply.state; rows = {};
  const loud = (t, i) => i < 2 || /거르지 못했|확인하지 못했|DT가 들어간/.test(t); // what was not done must not sink below the cards
  const b = bubble(reply.cards.length ? 'bot' : 'bot aside', ...reply.lines.filter(loud).map((t, i) => el('p', i > 1 ? 'warn' : '', t)));
  if (reply.best) {
    const { r, d, why, rule } = reply.best, go = el('button', '', `${r.name}점`); go.type = 'button'; go.onclick = () => pick(r.id, 'best');
    b.append(el('div', 'best', el('p', 'why', why), el('p', 'who', go, ` ${d.toFixed(1)}km`, ...[freeText(r.freeMinutes), terms(r.note)[0]].filter(Boolean).map((t) => ` · ${t}`)), el('p', 'rule', rule)));
  }
  if (reply.cards.length) b.append(el('ol', 'cards', ...reply.cards.map((c) => card(c, reply.hours))));
  if (reply.none.length) b.append(el('details', '', el('summary', '', `주차가 안 된다고 안내한 매장 ${reply.none.length}곳`), el('p', '', reply.none.join(', '))));
  const picks = reply.picks.filter((t) => !CHIPS.includes(t));
  if (picks.length) b.append(el('div', 'picks', ...picks.map((t) => { const x = el('button', '', t); x.type = 'button'; x.onclick = () => send(t); return x; })));
  b.append(...reply.lines.filter((t, i) => !loud(t, i)).map((t) => el('p', 'fine', t)));
  if (reply.cards.length) b.append(el('p', 'fine', `자료 기준일 ${$('collected').textContent} · 실제와 다를 수 있으니 가기 전에 매장에 확인하세요.`));
  if (reply.cards.length || reply.at) { shown = { reply, rows }; document.body.classList.add('mapped'); map?.invalidateSize(); drawShown(); }
  filters();
};
const drawShown = () => draw(shown.reply.at ?? shown.reply.cards[0].r, shown.reply.radius ?? 0, shown.reply.cards, shown.reply.hours, true);
// the filter bar is the conversation's state: pressing a button sends the same words a person would type
const filters = () => {
  $('filters').hidden = !(talk.near || talk.point);
  document.querySelectorAll('#filters [data-type]').forEach((x) => { x.ariaPressed = String(x.dataset.type === (talk.type ?? 'any')); });
  $('stay').value = talk.stay && talk.stay <= 6 ? String(Math.ceil(talk.stay)) : '';
};
document.querySelectorAll('#filters [data-say]').forEach((x) => { x.onclick = () => send(x.dataset.say); });
$('stay').onchange = () => { if ($('stay').value) send(`${$('stay').value}시간 있을 건데`); };
$('maptoggle').onclick = () => { const off = document.body.classList.toggle('nomap'); $('maptoggle').ariaPressed = String(!off); map?.invalidateSize(); if (!off && shown) drawShown(); };
const send = (text) => {
  if (!stores.length || !text.trim()) return;
  const mine = bubble('ask', el('span', 'sr', '질문: '), text.trim());
  const reply = ask(stores, text, talk);
  if (reply.kind === 'here') {
    const wait = bubble('bot aside', el('p', '', '내 위치를 확인하는 중…'));
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude: lat, longitude: lng } }) => { wait.remove(); sayReply(ask(stores, text, talk, { lat, lng, label: '내 위치', me: true })); },
      () => wait.replaceChildren(el('p', '', '내 위치를 알 수 없습니다. 브라우저에서 위치 권한을 허용하거나 동네 이름으로 물어보세요.')), { timeout: 10000 });
  } else sayReply(reply);
  mine.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
};
$('askform').onsubmit = (e) => { e.preventDefault(); const t = $('ask').value; $('ask').value = ''; if (matchMedia('(pointer: coarse)').matches) $('ask').blur(); send(t); };
const mode = (chat) => {
  document.body.classList.toggle('chat', chat);
  $('mode-find').ariaPressed = String(!chat); $('mode-chat').ariaPressed = String(chat);
  map?.invalidateSize();
  if (!chat) render(false);
  else { $('again').hidden = true; rows = shown?.rows ?? {}; if (shown) drawShown(); else draw(); $('ask').focus({ preventScroll: true }); }
};
$('mode-find').onclick = () => mode(false);
$('mode-chat').onclick = () => mode(true);

$('here').onclick = () => {
  if (!stores.length) return;
  say('내 위치를 확인하는 중');
  navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude: lat, longitude: lng } }) => findAt({ lat, lng, label: '내 주변', me: true }, true),
    () => say('내 위치를 알 수 없습니다. 브라우저에서 위치 권한을 허용하거나 동네 이름으로 찾아보세요.'), { timeout: 10000 });
};

try {
  const res = await fetch('stores.json');
  if (!res.ok) throw new Error(res.status);
  const data = await res.json(), p = new URLSearchParams(location.search);
  stores = data.stores;
  $('collected').textContent = data.collected;
  const names = [...new Set(stores.map((r) => `${r.sido} ${r.gugun}`)), ...new Set(stores.map((r) => r.dong).filter((d) => /[동읍면]$/.test(d))), ...stores.map((r) => r.name)];
  $('q').oninput = () => {
    const q = opt.q.value.trim();
    $('names').replaceChildren(...(q ? names.filter((n) => n.includes(q)).sort((a, b) => a.indexOf(q) - b.indexOf(q) || a.length - b.length).slice(0, 8) : []).map((n) => { const o = el('option'); o.value = n; return o; }));
  };
  for (const k in USUAL) { const had = opt[k].value; if (p.get(k)) { opt[k].value = p.get(k); if (!opt[k].value) opt[k].value = had; } } // an unknown value in the address: keep the usual one
  const hi = bubble('bot aside', el('p', '', '어디에 주차할지 말로 물어보세요.'), el('p', '', '동네·역·매장 이름, 무료인지, 몇 시간 머무는지 알아듣습니다.'));
  hi.append(el('div', 'picks', ...EXAMPLES.map((t) => { const x = el('button', '', t); x.type = 'button'; x.onclick = () => send(t); return x; })));
  if (p.get('q')) find(p.get('q'));
  else { say('어디에 주차할까요?', '머무는 시간만큼의 예상 주차비를 비교해 드립니다.'); choices(['강남역', '성수동', '판교', '홍대입구역', '부산 해운대구'], find); }
} catch {
  say('매장 정보를 불러오지 못했습니다. 새로고침해 주세요.');
}

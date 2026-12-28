import { around, center, feeFor, locate, placeText } from './search.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }; // text only: notes never become HTML
const KIND = { FREE: '무료', VALIDATION: '조건부 무료', PAID: '유료', UNKNOWN: '요금 안내 없음' };
const OPTS = ['hours', 'type', 'radius', 'sort'];
let stores = [], at = null; // at: { lat, lng, label, me } = what is being looked around
let pins = {};

const map = window.L?.map('map', { zoomControl: false }).setView([37.55, 126.99], 12); // the list works without the map
if (map) {
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
} else $('map').append('지도를 불러오지 못했습니다. 목록은 그대로 쓸 수 있습니다.');
const layer = map && L.layerGroup().addTo(map);

const won = (n) => (n ? `${n.toLocaleString('ko-KR')}원` : '0원');
const freeText = (m) => {
  if (m === 'unlimited') return '시간 제한 없음';
  const h = Math.floor(m / 60), r = m % 60;
  return m ? `무료 최대 ${[h && `${h}시간`, r && `${r}분`].filter(Boolean).join(' ')}` : '';
};
// "0원" alone would hide the condition (건대스타시티: spend 50,000 won)
const feeText = (r, f) => (f === null ? '안내문 확인' : (r.parkingType === 'VALIDATION' ? '조건 채우면 ' : '') + (f ? `약 ${won(f)}` : won(f)));
const lines = (note) => note.split(/\s+(?=[2-9]\s?\.\s*[가-힣])/); // the notes are numbered lists written in one line
const naver = (r) => 'https://map.naver.com/p/search/' + encodeURIComponent(`스타벅스 ${r.name}점`);

const pick = (id, from) => {
  document.querySelectorAll('.on').forEach((e) => e.classList.remove('on'));
  const li = $('s' + id), pin = pins[id];
  li?.classList.add('on');
  pin?.getElement()?.classList.add('on');
  if (from === 'map') li?.scrollIntoView({ block: 'start' });
  else if (pin) map.panTo(pin.getLatLng());
};

const card = ({ r, d }, hours) => {
  const f = feeFor(r, hours), name = el('button', '', r.name); name.type = 'button';
  const go = el('a', 'go', '네이버 지도에서 보기'); go.href = naver(r); go.target = '_blank'; go.rel = 'noopener';
  const li = el('li', '',
    el('div', 'top', el('h2', '', name), el('span', f === null ? 'fee no' : 'fee', feeText(r, f))),
    el('p', 'meta ' + r.parkingType, el('b', '', KIND[r.parkingType]), [freeText(r.freeMinutes), `${d.toFixed(1)}km`].filter(Boolean).map((t) => ` · ${t}`).join('')),
    el('p', 'note', ...lines(r.note).map((t) => el('span', '', t))), go);
  li.id = 's' + r.id;
  li.onclick = (e) => { if (!e.target.closest('a')) pick(r.id, 'list'); };
  return li;
};

const choices = (texts, run) => $('picks').replaceChildren(...texts.map((t) => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => run(t); return b; }));

const render = (fit) => {
  layer?.clearLayers(); pins = {}; $('picks').replaceChildren(); $('list').replaceChildren(); $('none').hidden = true;
  if (!at) return;
  const [hours, radius] = [+$('hours').value, +$('radius').value];
  const { hits, none } = around(stores, { ...at, radius, hours, type: $('type').value, sort: $('sort').value });
  $('status').textContent = hits.length ? `${at.label} ${radius}km 안 ${hits.length}곳, ${hours}시간 예상 주차비` : `${at.label} ${radius}km 안에는 조건에 맞는 곳이 없습니다.`;
  if (!hits.length && radius < 10) choices([`${radius < 5 ? 5 : 10}km까지 넓히기`], () => { $('radius').value = radius < 5 ? 5 : 10; update(true); });
  $('list').replaceChildren(...hits.map((x) => card(x, hours)));
  if (none.length) {
    $('none').hidden = false;
    $('none').firstElementChild.textContent = `주차가 안 된다고 안내한 매장 ${none.length}곳`;
    $('none').lastElementChild.replaceChildren(...none.map(({ r, d }) => el('li', '', `${r.name} (${d.toFixed(1)}km)`)));
  }
  if (!map) return;
  if (at.me) L.marker(at, { icon: L.divIcon({ className: 'me' }), title: '내 위치', keyboard: false }).addTo(layer);
  for (const { r } of hits) {
    const f = feeFor(r, hours), label = f === null ? 'P' : won(f);
    pins[r.id] = L.marker(r, { icon: L.divIcon({ className: 'pin ' + r.parkingType, html: label, iconSize: null }), title: `${r.name}, ${KIND[r.parkingType]}, ${feeText(r, f)}`, riseOnHover: true }).on('click', () => pick(r.id, 'map')).addTo(layer);
  }
  if (fit) map.fitBounds(hits.length ? L.latLngBounds(hits.map(({ r }) => [r.lat, r.lng])).extend(at) : L.latLng(at).toBounds(radius * 2000), { padding: [40, 40], maxZoom: 16 });
};

// the address keeps the search, so a result can be shared; a position from the device is never put there
const update = (fit) => {
  const p = new URLSearchParams();
  if (at && !at.me) p.set('q', $('q').value.trim());
  for (const k of OPTS) if ($(k).value !== $(k).querySelector('[selected]').value) p.set(k, $(k).value);
  history.replaceState(null, '', p.size ? '?' + p : location.pathname);
  render(fit);
};

const find = (text) => {
  $('q').value = text;
  const { rows, sidos } = locate(stores, text);
  at = rows.length ? { ...center(rows), label: placeText(text) } : null;
  update(true);
  if (sidos) { $('status').textContent = '여러 지역에 있는 이름입니다. 어디인가요?'; choices(sidos, find); }
  else if (!at) $('status').textContent = text.trim() ? `'${text.trim()}'에 맞는 곳을 찾지 못했습니다. 동 이름이나 가까운 역 이름으로 찾아보세요.` : '동네나 역 이름을 넣어 주세요.';
  else if (Math.max(...at.dists) > 15) $('status').textContent += '. 같은 이름이 여러 지역에 있으니 시·구를 붙이면 더 정확합니다.';
};

$('form').onsubmit = (e) => { e.preventDefault(); if (stores.length) { find($('q').value); $('q').blur(); } };
for (const k of OPTS) $(k).onchange = () => { if (at) update(k === 'radius'); };
$('here').onclick = () => {
  if (!stores.length) return;
  $('status').textContent = '내 위치를 확인하는 중';
  navigator.geolocation.getCurrentPosition(
    ({ coords: { latitude: lat, longitude: lng } }) => { $('q').value = ''; at = { lat, lng, label: '내 주변', me: true }; update(true); },
    () => { $('status').textContent = '내 위치를 알 수 없습니다. 브라우저에서 위치 권한을 허용하거나 동네 이름으로 찾아보세요.'; }, { timeout: 10000 });
};

try {
  const res = await fetch('stores.json');
  if (!res.ok) throw new Error(res.status);
  const data = await res.json(), p = new URLSearchParams(location.search);
  stores = data.stores;
  $('collected').textContent = data.collected;
  for (const k of OPTS) if ([...$(k).options].some((o) => o.value === p.get(k))) $(k).value = p.get(k);
  if (p.get('q')) find(p.get('q'));
  else { $('status').textContent = '어디에 주차할까요?'; choices(['강남역', '성수동', '판교', '홍대입구역', '부산 해운대구'], find); }
} catch {
  $('status').textContent = '매장 정보를 불러오지 못했습니다. 새로고침해 주세요.';
}

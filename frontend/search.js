// Place search in the browser: a port of skills/starbucks-parking/scripts/find.py (km, query, locate, center, search).
// Change both together; search.test.mjs asks both the same questions and compares the store lists.
export const TYPES = {
  any: ['FREE', 'VALIDATION', 'PAID', 'UNKNOWN'], // parking exists
  free: ['FREE', 'VALIDATION'], // free, or free with a purchase / registration
  'free-only': ['FREE'],
};

export const km = (aLat, aLng, bLat, bLng) => {
  const p = Math.PI / 180;
  const h = Math.sin(((bLat - aLat) * p) / 2) ** 2 + Math.cos(aLat * p) * Math.cos(bLat * p) * Math.sin(((bLng - aLng) * p) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const norm = (s) => s.replaceAll(' ', '').toLowerCase();
const area = (r) => norm(r.dong + r.gugun + r.address);
const words = (s) => s.split(/\s+/).filter(Boolean);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** "스타벅스 공덕점" → "공덕"; '' when nothing is left to look for. */
export const placeText = (s) => words(s.replaceAll('스타벅스', ' ')).join(' ').replace(/점$/, '').trim();

export const center = (rows) => {
  const lat = median(rows.map((r) => r.lat)), lng = median(rows.map((r) => r.lng));
  return { lat, lng, dists: rows.map((r) => km(lat, lng, r.lat, r.lng)) };
};

/** Stores whose center stands for the place: { rows } or { sidos } when a district name exists in several provinces. */
export const locate = (stores, near) => {
  const text = placeText(near);
  if (!text) return { rows: [] };
  const q = norm(text), parts = words(text.toLowerCase()), last = parts.pop();
  const gu = stores.filter((r) => words(r.gugun).at(-1) === last && parts.every((t) => (norm(r.sido) + area(r)).includes(t)));
  const sidos = [...new Set(gu.map((r) => r.sido))].sort();
  if (sidos.length > 1) return { rows: [], sidos: sidos.map((s) => `${s} ${last}`) };
  if (gu.length) return { rows: gu };
  let hits = stores.filter((r) => norm(r.name).includes(q));
  if (!hits.length) hits = stores.filter((r) => area(r).includes(q));
  if (hits.length) return { rows: hits };
  const station = last.length > 2 && last.endsWith('역'), word = station ? last.slice(0, -1) : last;
  hits = stores.filter((r) => (norm(r.name) + (station ? '' : area(r))).includes(word)
    && parts.every((w) => (norm(r.sido + r.name) + area(r)).includes(w)));
  if (station && hits.length && median(center(hits).dists) > 2) return { rows: [] }; // 인천역 → 인천: a whole city, not the station
  return { rows: hits };
};

/** The fee for a whole number of hours, null when the note does not settle it. */
export const feeFor = (r, hours) => r.fees[hours - 1];

/** Stores around a point: { hits, none } with hits sorted by distance or fee, none = stores that say parking is not possible. */
export const around = (stores, { lat, lng, radius, type = 'any', hours = 2, sort = 'near' }) => {
  const near = stores.map((r) => ({ r, d: km(lat, lng, r.lat, r.lng) })).filter((x) => x.d <= radius).sort((a, b) => a.d - b.d);
  const hits = near.filter((x) => TYPES[type].includes(x.r.parkingType));
  if (sort === 'fee') hits.sort((a, b) => (feeFor(a.r, hours) ?? Infinity) - (feeFor(b.r, hours) ?? Infinity) || a.d - b.d);
  return { hits, none: near.filter((x) => x.r.parkingType === 'UNAVAILABLE') };
};

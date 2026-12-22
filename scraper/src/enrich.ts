/**
 * Phase 2: Enrich raw store data with park_info from getStoreView.do
 * Reads data/raw/stores-raw.json, calls getStoreView.do for each store,
 * saves enriched result to data/raw/stores-enriched.json
 */

import axios from "axios";
import fs from "fs";
import path from "path";

const BASE = "https://www.starbucks.co.kr";
const HEADERS = {
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
  Accept: "application/json, text/javascript, */*; q=0.01",
  "X-Requested-With": "XMLHttpRequest",
  Referer: "https://www.starbucks.co.kr/store/store_map.do",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
};

const RAW_DIR = path.resolve(__dirname, "../data/raw");
const NORM_DIR = path.resolve(__dirname, "../data/normalized");

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchStoreView(bizCd: string): Promise<{ park_info: string | null; notice: string | null }> {
  const params = new URLSearchParams({ in_biz_cd: bizCd });
  const res = await axios.post(`${BASE}/store/getStoreView.do`, params.toString(), {
    headers: HEADERS,
    timeout: 8000,
  });
  const view = res.data.view ?? [];
  if (view.length === 0) return { park_info: null, notice: null };
  return {
    park_info: view[0].park_info ?? null,
    notice: view[0].notice ?? null,
  };
}

async function run() {
  const rawPath = path.join(RAW_DIR, "stores-raw.json");
  const enrichedPath = path.join(RAW_DIR, "stores-enriched.json");
  const normPath = path.join(NORM_DIR, "stores-parking.json");

  if (!fs.existsSync(rawPath)) {
    console.error("[ERROR] stores-raw.json not found — run npm run scrape first");
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(rawPath, "utf-8"));
  console.log(`[INFO] Loaded ${raw.length} stores from stores-raw.json`);

  // Resume support: load partially enriched file if it exists
  let enriched: Record<string, unknown>[] = [];
  const enrichedCodes = new Set<string>();
  if (fs.existsSync(enrichedPath)) {
    enriched = JSON.parse(fs.readFileSync(enrichedPath, "utf-8"));
    enriched.forEach((s: Record<string, unknown>) => enrichedCodes.add(s.s_biz_code as string));
    console.log(`[INFO] Resuming — ${enriched.length} stores already enriched`);
  }

  const remaining = raw.filter((s: Record<string, unknown>) => !enrichedCodes.has(s.s_biz_code as string));
  console.log(`[INFO] ${remaining.length} stores to enrich\n`);

  let done = 0;
  let errors = 0;

  for (const store of remaining) {
    const bizCd = store.s_biz_code as string;
    if (!bizCd) {
      enriched.push({ ...store, park_info: null, notice: null });
      continue;
    }

    try {
      const detail = await fetchStoreView(bizCd);
      enriched.push({ ...store, park_info: detail.park_info, notice: detail.notice });
      done++;

      if (done % 50 === 0) {
        // Save checkpoint every 50 stores
        fs.writeFileSync(enrichedPath, JSON.stringify(enriched, null, 2), "utf-8");
        console.log(`  [checkpoint] ${done + enrichedCodes.size}/${raw.length} done`);
      }
    } catch (err) {
      errors++;
      console.log(`  [WARN] Failed for ${store.s_name} (${bizCd}): ${(err as Error).message}`);
    }

    await sleep(120); // ~120ms between requests
  }

  // Final save
  fs.writeFileSync(enrichedPath, JSON.stringify(enriched, null, 2), "utf-8");
  console.log(`\n[DONE] Enriched ${enriched.length} stores → ${enrichedPath}`);
  if (errors > 0) {
    // A failed store saved as "no note" would be skipped by the resume check and vanish from the data
    console.error(`[ERROR] ${errors} stores failed; run npm run enrich again to retry them. ${normPath} not updated.`);
    process.exit(1);
  }

  // Build parking-specific normalized output
  // Keep every store that has a note, "주차 불가" included: the API parser classifies it, and dropping it
  // would make "OO점 주차 돼?" read as "no info" instead of "no parking".
  const parking = enriched
    .filter((s: Record<string, unknown>) => (s.park_info as string | null)?.trim())
    .map((s: Record<string, unknown>) => ({
      storeCode: s.s_code,
      bizCode: s.s_biz_code,
      name: s.s_name,
      address: s.addr,
      roadAddress: s.doro_address,
      lat: parseFloat(s.lat as string) || 0,
      lng: parseFloat(s.lot as string) || 0,
      sido: s.sido_name,
      gugun: s.gugun_name,
      phone: s.tel,
      parking: { info: s.park_info },
      notice: s.notice,
      themeState: s.theme_state,
    }));

  fs.mkdirSync(NORM_DIR, { recursive: true });
  fs.writeFileSync(normPath, JSON.stringify(parking, null, 2), "utf-8");
  fs.writeFileSync(path.join(NORM_DIR, "collected-at.txt"), new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) + "\n");

  console.log(`\n[STATS] Stores with a parking note: ${parking.length} → ${normPath}`);
}

run().catch((err) => {
  console.error("[FATAL]", err.message);
  process.exit(1);
});

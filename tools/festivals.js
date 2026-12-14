// 지역마다 근처 축제·행사 목록을 받아 regions/<id>/festivals.js 로 써요.
//   node tools/festivals.js            # 모든 지역
//   node tools/festivals.js aewol busan  # 고른 지역만
// 자료: 한국관광공사 국문 관광정보 서비스(TourAPI 4.0, KorService2) "행사정보 조회"(searchFestival2)
//   열쇠: .env 또는 환경 변수의 DATA_GO_KR_KEY (공공데이터포털에서 이 서비스 활용 신청이 되어 있어야 해요)
// 넣는 것: 행사 이름·기간·주소·위치만 (사진·소개 글은 넣지 않아요). 화면에 "자료: 한국관광공사"를 밝혀요.
// 어떤 행사를 넣나: 오늘 이후에 끝나고 90일 안에 시작하는 행사 중, 그 지역 장소 가운데 가장 가까운 곳이 5km 안인 것
// 주간 점검 때 다시 돌려요 (기간이 지난 행사는 저절로 빠져요). 모르는 값은 null로 둬요.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const UA = { "User-Agent": "swimpyo-course-builder/1.0 (static travel site)" };
const NEAR_KM = 5, AHEAD_DAYS = 90;

const envFile = fs.existsSync(path.join(ROOT, ".env")) ? read(".env") : "";
const key = (process.env.DATA_GO_KR_KEY || envFile.match(/^DATA_GO_KR_KEY=(.*)$/m)?.[1] || "").trim().replace(/"/g, "");
if (!key) { console.error("DATA_GO_KR_KEY가 없어요 (.env나 환경 변수에 넣어 주세요)"); process.exit(1); }

const REGIONS = new Function(read("regions.js") + ";return REGIONS;")();
const want = process.argv.slice(2);
const regions = want.length ? REGIONS.filter((r) => want.includes(r.id)) : REGIONS;
if (want.length && regions.length !== want.length) { console.error(`모르는 지역: ${want.filter((id) => !REGIONS.some((r) => r.id === id)).join(", ")}`); process.exit(1); }

// 한국 시간 기준 날짜
const kstDay = (plus = 0) => new Date(Date.now() + 9 * 3600e3 + plus * 864e5).toISOString().slice(0, 10);
const today = kstDay(), ahead = kstDay(AHEAD_DAYS), since = kstDay(-120);
const ymd = (s) => s.replace(/-/g, "");
const iso = (s) => /^\d{8}$/.test(s ?? "") ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : null;
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos(a.lat * Math.PI / 180));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      const t = await r.text();
      try { return JSON.parse(t); } catch { if (i === 3) throw new Error(`JSON이 아닌 답: ${t.slice(0, 200)}`); }
    } catch (e) { if (i === 3) throw e; }
    await sleep(1500);
  }
}

// 전국 행사를 한 번에 받아 지역마다 가까운 것만 골라요 (지역 번호 체계가 바뀌어도 위치로 고르니 안전해요)
async function fetchAll() {
  const all = [];
  for (let page = 1; page <= 30; page++) {
    const q = new URLSearchParams({ serviceKey: key, MobileOS: "ETC", MobileApp: "swimpyo", _type: "json", numOfRows: "500", pageNo: String(page), arrange: "A", eventStartDate: ymd(since) });
    const j = await getJson(`https://apis.data.go.kr/B551011/KorService2/searchFestival2?${q}`);
    const head = j?.response?.header;
    if (head && head.resultCode !== "0000") throw new Error(`관광공사 답 오류 ${head.resultCode}: ${head.resultMsg}`);
    const body = j?.response?.body;
    if (!body) throw new Error(`알 수 없는 답: ${JSON.stringify(j).slice(0, 200)}`);
    const it = body.items?.item ?? [];
    all.push(...(Array.isArray(it) ? it : [it]));
    if (page * 500 >= Number(body.totalCount ?? 0)) break;
  }
  return all;
}

(async () => {
  const raw = await fetchAll();
  const fest = raw.map((x) => ({
    id: String(x.contentid), name: String(x.title ?? "").trim(),
    from: iso(String(x.eventstartdate ?? "")), to: iso(String(x.eventenddate ?? "")),
    addr: String(x.addr1 ?? "").trim() || null,
    lat: Number(x.mapy) || null, lng: Number(x.mapx) || null
  })).filter((f) => f.name && f.from && f.to && f.lat && f.lng && f.to >= today && f.from <= ahead);
  console.log(`관광공사 행사 ${raw.length}건 중 기간·위치가 맞는 것 ${fest.length}건 (${today} ~ ${ahead})`);

  for (const r of regions) {
    const PLACES = new Function(read(`regions/${r.id}/places.js`) + ";return PLACES;")().filter((p) => p.lat !== null);
    const near = fest.filter((f) => PLACES.some((p) => km(p, f) <= NEAR_KM)).sort((a, b) => a.from.localeCompare(b.from) || a.name.localeCompare(b.name, "ko"));
    const lines = near.map((f) => `  ${JSON.stringify(f).replace(/,"/g, ", \"").replace(/":/g, "\": ")}`);
    const out = `// 이 지역 근처(장소에서 ${NEAR_KM}km 안) 축제·행사. node tools/festivals.js가 만들어요 — 손으로 고치지 않아요.
// 자료: 한국관광공사 국문 관광정보 서비스(TourAPI) 행사정보. 이름·기간·주소·위치만 담아요.
const FESTIVALS_AT = "${today}";
const FESTIVALS = [
${lines.join(",\n")}
];
`;
    fs.writeFileSync(path.join(ROOT, `regions/${r.id}/festivals.js`), out);
    console.log(`${r.id}: ${near.length}건${near.length ? ` (${near.slice(0, 3).map((f) => f.name).join(", ")}${near.length > 3 ? " …" : ""})` : ""}`);
  }
  console.log("화면에 반영하려면 index.html의 REGION_VERSION과 sw.js의 VERSION을 올려요");
})().catch((e) => { console.error("실패:", e.message); process.exit(1); });

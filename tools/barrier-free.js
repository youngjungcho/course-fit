// 휠체어 정보(stepFree) 채우기: 한국관광공사 무장애 여행정보로 "계단 없이 들어갈 수 있음"이 확인된 곳만 true로 바꿔요.
//   node tools/barrier-free.js                 # 모든 지역, 바꾸지 않고 보고서만 (reports/barrier-free/<날짜>.md)
//   node tools/barrier-free.js aewol busan     # 고른 지역만
//   node tools/barrier-free.js --apply         # 확인된 곳을 places.js에 반영 (stepFree: null → true, note·sources에 출처 더하기)
// 자료: 한국관광공사 무장애 여행정보 서비스(TourAPI, KorWithService2). 열쇠: .env 또는 환경 변수의 DATA_GO_KR_KEY
//   (공공데이터포털에서 "한국관광공사_무장애 여행 정보" 활용 신청이 되어 있어야 해요)
// 규칙 (tools/AGENT_RULES.md): stepFree는 공식 무장애 정보나 카카오 시설정보로만, true로만 바꿔요. false로는 바꾸지 않아요.
//   - 이미 true·false인 곳은 건드리지 않아요 (null인 곳만 봐요).
//   - 출입로·이동 통로 안내에 경사로·단차 없음 같은 말이 있고, 계단·단차 있음 같은 말이 없을 때만 true예요.
//   - 그 밖에 무장애 정보가 있긴 한데 애매한 곳은 보고서의 "사람이 볼 곳"에 적어요 (바꾸지 않아요).
// 장소 찾기: sources의 "관광공사 국문 관광정보 API <번호>"를 먼저 쓰고, 없으면 위치 300m 안에서 이름이 같은 곳을 찾아요.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const UA = { "User-Agent": "swimpyo-course-builder/1.0 (static travel site)" };
const APPLY = process.argv.includes("--apply");
const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));

const envFile = fs.existsSync(path.join(ROOT, ".env")) ? read(".env") : "";
const key = (process.env.DATA_GO_KR_KEY || envFile.match(/^DATA_GO_KR_KEY=(.*)$/m)?.[1] || "").trim().replace(/"/g, "");
if (!key) { console.error("DATA_GO_KR_KEY가 없어요 (.env나 환경 변수에 넣어 주세요)"); process.exit(1); }

const REGIONS = new Function(read("regions.js") + ";return REGIONS;")();
const regions = want.length ? REGIONS.filter((r) => want.includes(r.id)) : REGIONS;
if (want.length && regions.length !== want.length) { console.error(`모르는 지역: ${want.filter((id) => !REGIONS.some((r) => r.id === id)).join(", ")}`); process.exit(1); }
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BASE = "https://apis.data.go.kr/B551011/KorWithService2";
async function api(op, params) {
  const q = new URLSearchParams({ serviceKey: key, MobileOS: "ETC", MobileApp: "swimpyo", _type: "json", ...params });
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`${BASE}/${op}?${q}`, { headers: UA, signal: AbortSignal.timeout(30000) });
      const t = await r.text();
      const j = JSON.parse(t);
      const head = j?.response?.header;
      if (head && head.resultCode !== "0000") throw new Error(`관광공사 답 오류 ${head.resultCode}: ${head.resultMsg}`);
      const it = j?.response?.body?.items?.item ?? [];
      await sleep(150); // 너무 빨리 부르지 않게
      return Array.isArray(it) ? it : [it];
    } catch (e) { if (i === 3 || /답 오류/.test(e.message)) throw e; await sleep(1500); }
  }
}

// 이름 비교: 띄어쓰기·괄호·"점"·"본점" 같은 꼬리를 떼고 같으면 같은 곳으로 봐요
const norm = (s) => String(s ?? "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\s+/g, "").replace(/(본점|직영점|[가-힣]+점)$/, "").toLowerCase();
const sameName = (a, b) => { const x = norm(a), y = norm(b); return x.length >= 2 && y.length >= 2 && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)))); };

// 계단 없이 들어갈 수 있는지: 출입로(exit)·이동 통로(route)·그 밖의 안내(handicapetc)만 봐요 (휠체어 "대여"만으로는 아니에요)
const YES = /(경사로|단차\s*(가\s*)?없|턱\s*(이\s*)?없|무단차|평지|평탄|휠체어\s*(로\s*)?(접근|출입|진입|이동)\s*(이\s*)?가능)/;
const NO = /(계단만|계단\s*있|계단\s*이용|단차\s*(가\s*)?있|턱\s*(이\s*)?있|접근\s*(이\s*)?(불가|어려)|출입\s*(이\s*)?(불가|어려)|이용\s*(이\s*)?불가|진입\s*불가)/;
const clean = (s) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
function judge(d) {
  const parts = { 출입로: clean(d.exit), "이동 통로": clean(d.route), 기타: clean(d.handicapetc) };
  const text = Object.values(parts).join(" ");
  const any = ["exit", "route", "wheelchair", "elevator", "restroom", "parking", "handicapetc"].some((k) => clean(d[k]));
  if (!any) return { verdict: "none" };
  const quote = Object.entries(parts).filter(([, v]) => v).map(([k, v]) => `${k} "${v.slice(0, 40)}"`).join(", ");
  if (YES.test(text) && !NO.test(text)) return { verdict: "yes", quote };
  return { verdict: "review", quote: quote || `휠체어 "${clean(d.wheelchair).slice(0, 40)}"` };
}

// places.js에서 한 장소 덩어리만 골라 고쳐요 (다른 칸은 그대로)
function applyTo(src, id, contentId, quote) {
  const a = src.indexOf(`id: "${id}"`);
  if (a < 0) return src;
  const nextId = src.indexOf('id: "', a + 5), b = nextId < 0 ? src.length : nextId;
  let block = src.slice(a, b);
  if (!/stepFree: null/.test(block)) return src;
  block = block.replace("stepFree: null", "stepFree: true");
  const memo = ` 관광공사 무장애 여행정보(${today}): ${quote.replace(/"/g, "'")} → 계단 없이 출입 가능.`;
  block = block.replace(/note: "((?:[^"\\]|\\.)*)"/, (m, t) => `note: ${JSON.stringify(t + memo)}`);
  const srcTag = `관광공사 무장애 여행정보 API ${contentId}`;
  if (!block.includes(srcTag)) block = block.replace(/sources: \[(.*?)\]/, (m, inner) => `sources: [${inner ? inner + ", " : ""}${JSON.stringify(srcTag)}]`);
  return src.slice(0, a) + block + src.slice(b);
}

(async () => {
  const report = [`# 휠체어 정보(stepFree) 점검 ${today}`, "", "자료: 한국관광공사 무장애 여행정보. stepFree가 null인 곳만 봤어요.", ""];
  let total = { yes: 0, review: 0, none: 0, nomatch: 0 };
  for (const r of regions) {
    const file = `regions/${r.id}/places.js`;
    let src = read(file);
    const PLACES = new Function(src + ";return PLACES;")();
    const yes = [], review = [], nomatch = [];
    for (const p of PLACES.filter((x) => x.stepFree === null && x.lat !== null)) {
      let cid = (p.sources ?? []).map((s) => String(s).match(/관광공사 국문 관광정보 API (\d+)/)?.[1]).find(Boolean) ?? null;
      let how = "출처의 번호";
      if (!cid) {
        const near = await api("locationBasedList2", { mapX: String(p.lng), mapY: String(p.lat), radius: "300", numOfRows: "50", pageNo: "1", arrange: "E" });
        const hit = near.find((x) => sameName(x.title, p.name));
        if (hit) { cid = String(hit.contentid); how = `위치·이름("${hit.title}")`; }
      }
      if (!cid) { nomatch.push(p); total.nomatch++; continue; }
      const d = (await api("detailWithTour2", { contentId: cid }))[0];
      const j = d ? judge(d) : { verdict: "none" };
      total[j.verdict]++;
      if (j.verdict === "yes") { yes.push({ p, cid, how, quote: j.quote }); if (APPLY) src = applyTo(src, p.id, cid, j.quote); }
      else if (j.verdict === "review") review.push({ p, cid, how, quote: j.quote });
    }
    if (APPLY && yes.length) fs.writeFileSync(path.join(ROOT, file), src);
    console.log(`${r.id}: 확인됨 ${yes.length}곳${APPLY && yes.length ? "(반영)" : ""}, 사람이 볼 곳 ${review.length}곳, 관광공사 자료 못 찾음 ${nomatch.length}곳`);
    report.push(`## ${r.name} (${r.id})`, "",
      `### 계단 없이 출입 확인 ${yes.length}곳${APPLY ? " — 반영함" : " — --apply로 반영"}`, ...yes.map((x) => `- ${x.p.name} (${x.p.id}) · 콘텐츠 ${x.cid} · ${x.how} · ${x.quote}`), "",
      `### 사람이 볼 곳 ${review.length}곳 (무장애 정보는 있지만 계단 없음이 분명하지 않아요 — 바꾸지 않았어요)`, ...review.map((x) => `- ${x.p.name} (${x.p.id}) · 콘텐츠 ${x.cid} · ${x.quote}`), "",
      `### 관광공사 자료를 못 찾은 곳 ${nomatch.length}곳`, nomatch.map((p) => p.name).join(", ") || "-", "");
  }
  fs.mkdirSync(path.join(ROOT, "reports/barrier-free"), { recursive: true });
  const out = `reports/barrier-free/${today}.md`;
  fs.writeFileSync(path.join(ROOT, out), report.join("\n"));
  console.log(`\n모두: 확인됨 ${total.yes} · 사람이 볼 곳 ${total.review} · 무장애 정보 없음 ${total.none} · 자료 못 찾음 ${total.nomatch}\n보고서: ${out}`);
  if (APPLY && total.yes) console.log("반영했어요. node tools/lint-places.js → bash tools/ci-check.sh → 화면 버전(REGION_VERSION·VERSION)을 올려요");
})().catch((e) => { console.error("실패:", e.message); process.exit(1); });

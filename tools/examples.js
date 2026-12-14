// 첫 화면 추천 코스 모음 채우기: index.html의 EXAMPLES 조건(q)으로 실제 코스를 짜서 stops·foot·checked를 채워요.
//   node tools/examples.js          # 달라진 곳만 index.html에 고쳐 써요 (ci-check.sh가 자동으로 돌려요)
//   node tools/examples.js --check  # 고치지 않고 달라졌는지만 알려요 (달라졌으면 끝 코드 1)
// 날짜는 다가오는 토요일이에요(화면에서 "이 코스 열어 보기"도 다가오는 토요일로 열어요).
// 코스가 그대로면 아무것도 바꾸지 않아요 (확인 날짜만 바뀌어 커밋이 생기지 않게).
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..");
const read = (f) => fs.existsSync(`${dir}/${f}`) ? fs.readFileSync(`${dir}/${f}`, "utf8") : "";
const CHECK = process.argv.includes("--check");

const html = read("index.html");
const START = "// <추천 코스 시작>\n", END = "// <추천 코스 끝>";
const a = html.indexOf(START), b = html.indexOf(END);
if (a < 0 || b < 0) { console.error("index.html에서 추천 코스 표시(<추천 코스 시작>·<추천 코스 끝>)를 못 찾았어요"); process.exit(1); }
const EXAMPLES = new Function(html.slice(a + START.length, b) + ";return EXAMPLES;")();

// check.js와 같은 방법으로 화면 코드를 node에서 불러와요
const main = html.split("<script>").find((s) => s.includes("function applyRegion")).split("// ----- 시작 -----")[0];
const stub = `
const el = () => ({ style: {}, setAttribute() {}, querySelectorAll: () => [], addEventListener() {}, set onclick(v) {}, set textContent(v) {}, set innerHTML(v) {}, hidden: false });
const document = { getElementById: el, querySelector: el, querySelectorAll: () => [], createElement: el, head: { append() {} }, body: el() };
const window = { scrollTo() {}, addEventListener() {} }; const track = () => {}; const gtag = () => {}; const navigator = {};
const history = { pushState() {}, replaceState() {}, state: null }; const location = { search: "", pathname: "/" };
`;
function engine(rg) {
  const DATA = new Function(read(`regions/${rg}/places.js`) + read(`regions/${rg}/travel.js`) + read(`regions/${rg}/transit.js`) +
    ";return { PLACES, STARTS, COASTLINE, TRAVEL, INLAND_NORTH: typeof INLAND_NORTH !== \"undefined\" && INLAND_NORTH };")();
  return new Function("DATA", read("regions.js") + stub + main +
    `;applyRegion(REGIONS.find((r) => r.id === ${JSON.stringify(rg)}), DATA);return { makeCourse, readQuery, nextSaturday, toHHMM, REGION, state };`)(DATA);
}

const won = (n) => `${(Math.round(n / 1000) * 1000).toLocaleString("ko-KR")}원`;
const moveWord = (how, region) => how === "walk" ? (region.subway ? "지하철·버스·걷기 이동" : "버스·걷기 이동")
  : how === "bike" ? "자전거 이동" : how === "any" ? "걷기·택시 이동" : "차로 이동";
// 식당은 점심·저녁, 노을까지 보기의 마지막 곳은 노을이라고 붙여요
const note = (s, glow) => glow === s.place ? " (노을)" : s.place.type !== "식당" ? "" : s.begin >= 1020 ? " (저녁)" : s.begin >= 660 && s.begin <= 840 ? " (점심)" : "";

let changed = 0, date = null;
const lines = [];
for (const ex of EXAMPLES) {
  const rg = new URLSearchParams(ex.q).get("region");
  const T = engine(rg);
  date ??= T.nextSaturday();
  T.readQuery(`?${ex.q}&date=${date}&step=3`);
  const r = T.makeCourse();
  if (!r.stops.length) { console.log(`주의: 추천 코스 "${ex.tab}"이(가) 빈 코스예요 — 조건(q)을 바꿔 주세요`); lines.push(ex); continue; }
  const stops = r.stops.map((s) => [T.toHHMM(s.begin), s.place.type, s.place.name + note(s, r.glow)]);
  const foot = `${stops.length}곳 · ${moveWord(T.state.how, T.REGION)} · 1명 약 ${won(r.spent)}`;
  const same = JSON.stringify(stops) === JSON.stringify(ex.stops) && foot === ex.foot;
  if (!same) { changed++; console.log(`추천 코스 "${ex.tab}" 바뀜: ${stops.map((x) => x[2]).join(" → ")} · ${foot}`); }
  lines.push(same ? ex : { ...ex, stops, foot, checked: date });
}

const q = (v) => JSON.stringify(v);
const body = "const EXAMPLES = [\n" + lines.map((ex) =>
  `  { id: ${q(ex.id)}, emoji: ${q(ex.emoji)}, tab: ${q(ex.tab)}, title: ${q(ex.title)}, sub: ${q(ex.sub)},\n` +
  `    q: ${q(ex.q)},\n` +
  `    stops: [${ex.stops.map((s) => q(s).replace(/","/g, "\", \"")).join(", ")}],\n` +
  `    foot: ${q(ex.foot)}, checked: ${q(ex.checked)} }`).join(",\n") + "\n];\n";

if (!changed) { console.log(`추천 코스 ${EXAMPLES.length}개 그대로예요 (${date} 토요일 기준)`); process.exit(0); }
if (CHECK) { console.log(`추천 코스 ${changed}개가 달라졌어요: node tools/examples.js 를 돌려 주세요`); process.exit(1); }
fs.writeFileSync(`${dir}/index.html`, html.slice(0, a + START.length) + body + html.slice(b));
console.log(`추천 코스 ${changed}개를 새로 맞췄어요 (${date} 토요일 기준). index.html이 바뀌었으니 버전을 올려 주세요`);

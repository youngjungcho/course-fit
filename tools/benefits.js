// 지역 여행 혜택(대한민국 반값여행)을 공식 안내 페이지에서 읽어 regions/benefits.js 로 써요.
//   node tools/benefits.js          # 읽고, 우리 지역에 해당하는 것만 써요
//   node tools/benefits.js --check  # 쓰지 않고 무엇이 바뀌는지만 보여 줘요
// 자료: 한국관광공사 대한민국 구석구석 "대한민국 반값여행" 안내 (https://korean.visitkorea.or.kr/dgtourcard/tour50.do)
//   열쇠가 필요 없어요. 페이지에 적힌 지역 이름·회차·여행 기간·신청 상태만 옮겨요 (지어내지 않아요).
// 어느 지역에 붙이나: 페이지의 시군구 번호(data-signgucd)가 아래 TOWNS의 번호와 같거나, 이름이 NAMES와 같을 때만
// 주간 점검 때 다시 돌려요 (회차·상태가 자주 바뀌어요). 바뀌면 REGION_VERSION·sw.js VERSION을 올려요.
// 디지털관광주민증은 페이지가 접속 대기열을 거쳐야 열려서 아직 읽지 못해요 (컴퓨터에서 직접 확인).
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "regions", "benefits.js");
const URL_HALF = "https://korean.visitkorea.or.kr/dgtourcard/tour50.do";
const UA = { "User-Agent": "swimpyo-course-builder/1.0 (static travel site)" };
const check = process.argv.includes("--check");

// 우리 지역 ↔ 시군구 번호 (강원·전북은 특별자치도가 되며 번호가 바뀌어 예전 번호도 함께 둬요)
// 부산은 구가 여럿이라 "26"으로 시작하면 모두 부산이에요
const JEJUSI = ["50110"], SEOGWIPO = ["50130"];
const TOWNS = {
  aewol: JEJUSI, hallim: JEJUSI, jejusi: JEJUSI, east: JEJUSI,
  southwest: [...JEJUSI, ...SEOGWIPO], // 한경면은 제주시, 대정·안덕은 서귀포시
  seogwipo: SEOGWIPO, seongsan: SEOGWIPO, namwon: SEOGWIPO,
  gangneung: ["51150", "42150"],
  busan: ["26"],
  gyeongju: ["47130"],
  jeonju: ["52110", "52111", "52113", "45110", "45111", "45113"]
};
// 번호 체계가 또 바뀔 때를 대비해 이름으로도 맞춰 봐요 (페이지에는 "밀양"처럼 "시·군"을 뺀 이름이 적혀요)
const NAMES = {
  aewol: ["제주"], hallim: ["제주"], jejusi: ["제주"], east: ["제주"], southwest: ["제주", "서귀포"],
  seogwipo: ["서귀포"], seongsan: ["서귀포"], namwon: ["서귀포"],
  gangneung: ["강릉"], busan: ["부산"], gyeongju: ["경주"], jeonju: ["전주"]
};
const matches = (t, id) => TOWNS[id].some((c) => c.length === 2 ? t.code.startsWith(c) : t.code === c)
  || (NAMES[id] ?? []).includes(t.town.replace(/(특별자치도|광역시|특별시|시|군|구)$/, ""));

const REGIONS = new Function(fs.readFileSync(path.join(ROOT, "regions.js"), "utf8") + ";return REGIONS;")();
const missing = REGIONS.filter((r) => !TOWNS[r.id]).map((r) => r.id);
if (missing.length) { console.error(`TOWNS에 시군구 번호가 없는 지역: ${missing.join(", ")} (tools/benefits.js에 넣어 주세요)`); process.exit(1); }

const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const strip = (s) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const pad = (n) => String(n).padStart(2, "0");

// "12.01~01.03" → 연도를 붙인 날짜. 받은 날보다 6달 넘게 앞선 달이면 다음 해로 봐요, 끝이 시작보다 앞이면 다음 해
function period(text) {
  const m = text.match(/(\d{1,2})\.(\d{1,2})\s*~\s*(\d{1,2})\.(\d{1,2})/);
  if (!m) return null;
  const [y, mon] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const fy = Number(m[1]) < mon - 6 ? y + 1 : y;
  const from = `${fy}-${pad(m[1])}-${pad(m[2])}`;
  let to = `${fy}-${pad(m[3])}-${pad(m[4])}`;
  if (to < from) to = `${fy + 1}-${pad(m[3])}-${pad(m[4])}`;
  return { from, to };
}

function parse(html) {
  const out = new Map(); // 같은 지역이 탭마다 되풀이돼요 → 번호로 한 번만
  const re = /data-signgucd="(\d+)"\s*data-town="([^"]+)">([\s\S]*?)<\/dl>/g;
  for (let m; (m = re.exec(html));) {
    const [, code, town, body] = m;
    if (out.has(code)) continue;
    const rounds = [...body.matchAll(/<li[^>]*>\s*<span>([^<]+)<\/span>\s*<p>([\s\S]*?)<\/p>/g)]
      .map(([, n, p]) => ({ n: strip(n), ...period(strip(p)) })).filter((r) => r.from);
    const status = strip(body.match(/<\/ol>\s*<span>([^<]+)<\/span>/)?.[1] ?? "") || null;
    out.set(code, { code, town: strip(town), status, rounds });
  }
  return [...out.values()];
}

(async () => {
  const r = await fetch(URL_HALF, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`반값여행 안내 페이지 응답 ${r.status}`);
  const towns = parse(await r.text());
  if (!towns.length) throw new Error("반값여행 지역을 하나도 못 읽었어요 (페이지 짜임새가 바뀌었을 수 있어요)");
  console.log(`반값여행 지역 ${towns.length}곳: ${towns.map((t) => `${t.town}(${t.status ?? "?"})`).join(", ")}`);

  const list = [];
  for (const reg of REGIONS) for (const t of towns.filter((t) => matches(t, reg.id)))
    list.push({ region: reg.id, kind: "half", name: "대한민국 반값여행", town: t.town, status: t.status, rounds: t.rounds, url: URL_HALF });
  console.log(list.length ? `우리 지역에 해당: ${list.map((b) => `${b.region}←${b.town}`).join(", ")}` : "우리 지역에 해당하는 곳은 없어요");

  const body = (at) => `// 지역 여행 혜택. node tools/benefits.js가 만들어요 — 손으로 고치지 않아요.
// 자료: 한국관광공사 대한민국 구석구석 "대한민국 반값여행" 안내. 지역·회차·여행 기간·신청 상태만 옮겨요.
const BENEFITS_AT = "${at}";
const BENEFITS = [
${list.map((b) => `  ${JSON.stringify(b)}`).join(",\n")}
];
`;
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  const oldAt = old.match(/BENEFITS_AT = "([^"]+)"/)?.[1];
  // 날짜만 바뀐 것은 바뀐 것으로 치지 않아요 (버전을 괜히 올리지 않게)
  if (oldAt && old === body(oldAt)) { console.log("regions/benefits.js 그대로예요"); return; }
  if (check) { console.log("regions/benefits.js가 바뀔 거예요 (--check라 쓰지 않았어요)"); process.exitCode = 1; return; }
  fs.writeFileSync(OUT, body(today));
  console.log("regions/benefits.js를 썼어요 → REGION_VERSION·sw.js VERSION을 올려 주세요");
})().catch((e) => { console.error(e.message); process.exit(1); });

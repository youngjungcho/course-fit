// "이러면 헛걸음해요" O·X 퀴즈 카드
// 쓰는 법: node marketing/insta/quiz.js <지역 id>
// - 문제마다 [문제 카드 → 정답 카드] 두 장이에요. 넘기면서 맞혀 보게 해요.
// - 정답의 사실(쉬는 날·쉬는 시간·입장 마감·반려견 조건)은 regions/<지역>/places.js에서 그대로 읽어요.
//   자료가 바뀌어 정답이 달라지면 멈추고 알려 줘요(check).
const fs = require("fs");
const path = require("path");
const { ROOT, today, esc, shoot } = require("./engine.js");
const { logo, deco, doc } = require("./style.js");

const RG = process.argv[2] || "jeonju";
const PLACES = new Function(fs.readFileSync(`${ROOT}/regions/${RG}/places.js`, "utf8") + ";return PLACES")();
const P = (id) => { const p = PLACES.find((x) => x.id === id); if (!p) throw new Error(`장소 없음: ${id}`); return p; };
const check = (ok, msg) => { if (!ok) throw new Error(`자료가 바뀌었어요: ${msg}`); };

// 지역별 문제 (사실은 아래 a()에서 places.js 값으로 확인하고 글을 만들어요)
const SETS = {
  jeonju: {
    title: "전주", where: "전주한옥마을", tags: ["#전주여행", "#전주한옥마을", "#국내여행", "#여행꿀팁", "#여행코스추천"],
    quiz: [
      { q: "월요일에 한옥마을 왔어요.\n경기전은 들어갈 수 있을까요?", a() {
        const g = P("gyeonggijeon"), shut = ["hyanggyo", "gaeksa", "fan-museum", "wanpanbon", "liquor-museum"].map(P);
        check(g.closedDays.length === 0 && shut.every((p) => p.closedDays.includes("월")), "경기전·월요일 휴무");
        return { ox: "O", head: "경기전은 쉬는 날이 없어요",
          body: `겨울(11~2월)엔 ${g.open}~${g.close}, 입장은 ${g.lastOrder}까지예요.\n그런데 근처 <b>${shut.slice(0, 3).map((p) => p.name.replace(" 풍패지관", "")).join("·")}</b> 같은 곳은 <b>월요일에 쉬어요.</b>`,
          tip: "월요일엔 경기전·한옥마을 골목 위주로 잡아요" };
      } },
      { q: "평일 오후 4시 반,\n성미당에서 비빔밥 먹을 수 있을까요?", a() {
        const s = P("seongmidang"); const [b0, b1] = s.breaks[0];
        check(b0 <= "16:30" && b1 > "16:30", "성미당 쉬는 시간");
        return { ox: "X", head: `${b0}~${b1}은 쉬는 시간이에요`,
          body: `성미당은 ${s.open}~${s.close} 영업이지만\n<b>${b0}~${b1}</b>엔 잠깐 문을 닫아요.\n<b>${s.closedDays.join("·")}요일</b>은 하루 쉬어요.`,
          tip: "늦은 점심은 4시 전에, 아니면 5시 반 넘어서" };
      } },
      { q: "강아지랑 한옥마을 산책 중.\n경기전도 같이 들어갈 수 있을까요?", a() {
        const h = P("hanok-village");
        check(h.dog === true && /표를 사는 시설/.test(h.dogRule || ""), "한옥마을 반려견 조건");
        return { ox: "X", head: "골목은 OK, 표 사는 곳은 안 돼요",
          body: "한옥마을 골목은 반려견과 다닐 수 있어요(목줄 필수).\n하지만 <b>경기전처럼 표를 사서 들어가는 시설은 같이 못 들어가요.</b>",
          tip: "반려견이랑이면 골목·오목대·향교 쪽으로" };
      } },
      { q: "일요일 저녁 7시,\n삼양다방에서 커피 한 잔?", a() {
        const s = P("samyang-dabang"); const sun = s.hoursByDay && s.hoursByDay["일"];
        check(sun && sun[1] <= "19:00", "삼양다방 일요일 시간");
        return { ox: "X", head: `일요일은 ${sun[1]}에 닫아요`,
          body: `평일·토요일은 ${s.close}까지 열지만,\n<b>일요일만 ${sun[0]}~${sun[1]}</b>이에요.`,
          tip: "일요일엔 낮에 들르기" };
      } }
    ]
  }
};

const S = SETS[RG]; if (!S) throw new Error(`${RG} 문제가 아직 없어요`);
const items = S.quiz.map((x) => ({ q: x.q, ...x.a() }));
const N = 2 + items.length * 2;
const page = (i) => `<div class="page">${i}/${N}</div>`;
const extra = `<style>
.qno{font-size:40px;font-weight:800;color:#c2417a;letter-spacing:.02em}
.qbox{background:#fff;border-radius:40px;padding:64px 56px;box-shadow:0 12px 34px rgba(31,52,42,.1);font-size:64px;line-height:1.35;font-weight:800;letter-spacing:-.03em;white-space:pre-line}
.oxrow{display:flex;gap:40px;justify-content:center}
.ox{width:300px;height:300px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:190px;font-weight:900;background:#fff;box-shadow:0 12px 34px rgba(31,52,42,.1)}
.ox.o{color:#1f7a5a}.ox.x{color:#c2417a}
.big{width:260px;height:260px;font-size:170px}
.ah{font-size:64px;font-weight:800;letter-spacing:-.03em;line-height:1.25}
.ab{font-size:40px;line-height:1.55;color:#2f3632;white-space:pre-line}
.ab b{color:#c2417a}
.tip{background:#fff;border-radius:28px;padding:30px 36px;font-size:36px;font-weight:700;color:#1f7a5a;box-shadow:0 8px 22px rgba(31,52,42,.08)}
.src{font-size:26px;color:#7d847f}
</style>`;

const slides = [];
slides.push(`${deco}<div class="pad">${logo}
<div style="margin-top:150px"><span class="kicker">${esc(S.title)} 가기 전 O·X 퀴즈</span></div>
<h1 style="margin-top:36px">이러면<br><em>헛걸음</em>해요</h1>
<p class="promise" style="margin-top:36px">${esc(S.where)}에서 자주 놓치는\n쉬는 날·쉬는 시간 ${items.length}문제</p>
<div class="oxrow" style="margin-top:auto;margin-bottom:120px;justify-content:flex-start"><div class="ox o" style="width:170px;height:170px;font-size:110px">O</div><div class="ox x" style="width:170px;height:170px;font-size:110px">X</div></div>
<div class="swipe">몇 개 맞히는지 넘겨 보세요 →</div>${page(1)}</div>`);

items.forEach((it, i) => {
  slides.push(`${deco}<div class="pad">${logo}
<div class="qno" style="margin-top:120px">Q${i + 1}.</div>
<div class="qbox" style="margin-top:28px">${esc(it.q)}</div>
<div class="oxrow" style="margin-top:90px"><div class="ox o">O</div><div class="ox x">X</div></div>
<div class="swipe" style="margin-top:auto;text-align:center">정답은 다음 장 →</div>${page(2 + i * 2)}</div>`);
  slides.push(`${deco}<div class="pad">${logo}
<div style="display:flex;align-items:center;gap:40px;margin-top:90px"><div class="ox big ${it.ox.toLowerCase()}">${it.ox}</div><div class="qno">Q${i + 1} 정답</div></div>
<div class="ah" style="margin-top:50px">${esc(it.head)}</div>
<div class="ab" style="margin-top:28px">${it.body}</div>
<div class="tip" style="margin-top:44px">👉 ${esc(it.tip)}</div>
<div class="src" style="margin-top:auto">카카오맵·한국관광공사 자료 기준 · 가기 전에 한 번 더 확인해 주세요</div>${page(3 + i * 2)}</div>`);
});

slides.push(`${deco}<div class="pad">${logo}
<h1 style="margin-top:150px;font-size:80px">몇 개 맞히셨어요?</h1>
<p class="promise" style="margin-top:36px">쉼,표는 코스를 짤 때\n쉬는 날·쉬는 시간·입장 마감을 보고\n그 시간에 닫힌 곳은 넣지 않아요.</p>
<div class="cta" style="margin-top:60px"><h2>내 날짜로 짜 보기</h2><p>날짜·출발 시간만 고르면 돼요</p><div class="url">swimpyonote.com</div></div>
<div class="swipe" style="margin-top:auto">💬 맞힌 개수 댓글로 남겨 주세요</div>${page(N)}</div>`);

const out = path.join(__dirname, today(), `${RG}-quiz`);
shoot(slides.map((b) => doc(extra + b)), out);

const cap = [
  `${S.title} 가기 전에 풀어 보세요. 이러면 헛걸음해요 🙅`,
  "",
  `${S.where} 근처에서 자주 놓치는 쉬는 날·쉬는 시간 ${items.length}문제예요. 넘기면서 O·X 맞혀 보세요!`,
  "",
  ...items.map((it, i) => `Q${i + 1}. ${it.q.replace(/\n/g, " ")}`),
  "",
  "📌 정답 보고 나서 기억해 둘 것 (스포 주의)",
  ...items.map((it) => `· ${it.tip}`),
  "",
  "운영시간은 카카오맵·관광공사 자료 기준이라, 가기 전에 한 번 더 확인해 주세요 🙏",
  "",
  "👉 쉬는 시간 피해서 코스 짜 보기 → 프로필 링크",
  "💬 몇 개 맞히셨어요? 댓글로 알려 주세요",
  "",
  S.tags.join(" ")
].join("\n");
fs.writeFileSync(path.join(out, "caption.txt"), cap + "\n");
console.log(out);

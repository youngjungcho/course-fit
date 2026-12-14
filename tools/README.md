# 지역 작업 도구

새 지역을 넣거나 장소를 고칠 때 쓰는 도구예요. 사이트(index.html)는 이 폴더를 쓰지 않아요.

| 파일 | 하는 일 |
|---|---|
| `osrm-setup.sh` | 이동 시간 계산기(OSRM)용 한국 지도 받기·만들기 (처음 한 번, 지도를 새로 받을 때) |
| `osrm-start.sh` | 계산기 켜기 / `stop`으로 끄기 (차 5001 · 걷기 5002 · 자전거 5003) |
| `travel.js` | 장소끼리 차·걷기·자전거 시간과 차 거리를 계산해 `regions/<지역>/travel.js`를 써요 |
| `lint-places.js` | 장소 자료가 칸 규칙을 지키는지, regions.js·travel.js와 맞는지 검사 |
| `check.js` | 조건을 바꿔 가며 코스를 짜 보고 규칙(운영시간·쉬는 날·조건·예산·시간)을 어긴 코스가 있는지 검사 |
| `places-template.js` | 새 지역 places.js 틀 |
| `top-places.js` | 코스에 자주 나오는 장소 목록 (안내원 주간 점검용). `node tools/top-places.js busan 20` |
| `geocode.js` | 주소 → 위치(위도·경도). 행정안전부 도로명주소 API (`.env`의 `JUSO_SEARCH_KEY`·`JUSO_COORD_KEY`). 카카오 좌표는 저장하지 않아요 |
| `kakao-read.js` | 크롬에서 카카오맵 장소 페이지의 영업정보·시설정보·폐업 표시를 읽는 코드 (안내원용) |
| `quality.js` | 코스 품질 재기(되돌아가기·남는 시간·카페 겹침 등), `MUSTALL=1`이면 꼭 갈 곳 검사 |
| `ci-check.sh` | 올리기 전 검사 묶음. GitHub Actions가 올릴 때마다 돌려요 (`.github/workflows/check.yml`) |
| `AGENT_RULES.md` | 지역 안내원 공통 규칙 |
| `build-pages.js` | 검색용 지역 안내 페이지(`course/<지역>/`)와 `sitemap.xml`을 새로 써요 (장소·지역을 바꾸면 다시) |

지도 자료는 `tools/osrm-data/`에 두고 git에는 올리지 않아요 (받은 지도 290MB + 만든 자료 합쳐 약 8GB).

## 처음 한 번

```bash
brew install osrm-backend
```

```bash
bash tools/osrm-setup.sh
```

## 새 지역 넣는 순서

1. **지역 설정** — `regions.js`의 `REGIONS`에 한 줄 더해요.
   - 같은 시·도가 이미 있으면 그 묶음(`JEJU_AREA` 등)을 쓰고, 없으면 새로 만들어요: `area`, `sun`(일몰 기준 위치), `bounds`("지금 내 위치" 범위), `hub`(대표 역·공항), 택시 요금(`taxiBase`, `taxiMeter`, `taxiFarKm`) — 요금은 출처를 주석으로.
   - 버스 자료가 없으면 `noBus: true`와 `busNote`. 바다로 해가 지지 않으면 `noSeaSunset: true`.
   - 큰 도시는 `zones`(구역, 장소의 `zone` 칸과 맞춤)와 구역별 `count`.
   - `count`는 장소 수. 장소를 더하거나 빼면 같이 고쳐요.
2. **장소 모으기** — `tools/places-template.js`를 `regions/<지역 id>/places.js`로 복사해서 채워요.
   - 목표는 50곳 이상, 식당·카페·볼거리·공원이 고르게. 30곳 이하면 코스가 비거나 매번 같아져요.
   - 운영시간·시설은 카카오맵 장소 페이지 → 한국관광공사 API 순서. 모르는 건 null.
   - **위치(lat·lng)와 주소는 카카오에서 가져오지 않아요.** 한국관광공사 좌표 → `node tools/geocode.js "주소"`(도로명주소 API) → OpenStreetMap 순서. 카카오 로컬 API는 장소 번호(kakaoId)를 찾을 때만 써요.
   - 후기 값은 서로 다른 글 2건 이상이 같을 때만, 최근 2년 글만. 휠체어는 후기로 채우지 않아요.
3. **검사** — 오류가 0이 될 때까지 고쳐요.
   ```bash
   node tools/lint-places.js <지역 id>
   ```
4. **이동 시간표** — 계산기를 켜고 표를 만들어요. 장소를 더하거나 위치를 고칠 때마다 다시 해요.
   ```bash
   bash tools/osrm-start.sh
   ```
   ```bash
   node tools/travel.js <지역 id>
   ```
   "가장 가까운 길에서 ○m 떨어져 있어요"가 나오면 그 장소 위치를 확인해요.
5. **코스 검사** — 동행마다 돌려서 "규칙 위반 0"을 확인해요. 빈 코스가 많은 동행은 그 조건이 확인된 장소가 부족하다는 뜻이에요.
   ```bash
   REGION=<지역 id> node tools/check.js
   ```
6. **화면 확인** — `index.html`의 `REGION_VERSION`과 `sw.js`의 `VERSION`을 같은 값으로 올리고, 로컬에서 지역 고르기 → 결과 화면까지 눌러 봐요.
7. **검색용 페이지** — 지역 안내 페이지와 sitemap을 다시 만들어요. 새 지역이면 `index.html`의 `courseSlug`와 `build-pages.js`의 `slugOf`가 같은 주소를 만드는지 봐요.
   ```bash
   node tools/build-pages.js
   ```
8. 커밋하고 올려요.

## 대중교통

- 버스·지하철 표(제주 `travel.js`의 `bus…` 칸, 부산 `transit.js`)는 `tools/transit.js`가 만들어요. 먼저 자료를 받아요(처음 한 번, 노선이 바뀌면 다시):
  ```bash
  node tools/transit-fetch.js jeju
  ```
  ```bash
  node tools/transit-fetch.js busan
  ```
  자료는 `tools/transit-data/`에 두고 git에는 안 올려요. 제주 시간표 엑셀을 읽으려고 그 안에 파이썬 venv(openpyxl)를 만들어요.
- 제주·부산에서 장소를 더하거나 빼거나 위치를 옮겼으면 이 순서로 돌려요:
  ```bash
  node tools/travel.js aewol
  ```
  ```bash
  node tools/transit.js aewol
  ```
  ```bash
  node tools/bus-stops.js aewol
  ```
  `travel.js`는 장소 순서가 그대로면 버스 칸을 남겨 두고, 바뀌었으면 버스 칸을 빼고 써요(그때는 꼭 `transit.js`를 돌려요).
  `node tools/transit.js aewol --compare`는 쓰지 않고 지금 표와 얼마나 같은지만 보여 줘요.
- 새 지역은 처음엔 강릉처럼 `noBus: true`(차·택시로 다니는 곳)로 시작하는 걸 권해요.
- 지도의 🚏 정류장 위치는 `regions/<지역 id>/stops.json`이에요. 버스 표(busPlans)에 나오는 정류장 이름을 TAGO 노선별 정류장 목록에서 찾아 만들어요.
  버스 표를 다시 만들면 이것도 다시 돌려요(없거나 못 찾은 정류장은 지도에서 곧은 선으로 그려요).
  ```bash
  node tools/bus-stops.js all
  ```

## 축제·행사 (결과 화면 "🎉 이날 근처 축제·행사")
- 한국관광공사 TourAPI 행사정보로 지역마다 `regions/<지역 id>/festivals.js`를 만들어요. 열쇠는 `.env`의 `DATA_GO_KR_KEY`(공공데이터포털에서 "한국관광공사_국문 관광정보 서비스" 활용 신청).
  ```bash
  node tools/festivals.js          # 모든 지역
  node tools/festivals.js aewol    # 한 지역만
  ```
- 오늘 이후에 끝나고 90일 안에 시작하는 행사 중, 그 지역 장소에서 5km 안인 것만 넣어요. 이름·기간·주소·위치만 담아요(사진·소개 글은 넣지 않아요).
- 화면은 코스 장소에서 5km 안, 그날 열리는 행사를 가까운 순으로 3개까지 보여 줘요. 코스에 넣지는 않아요. 파일이 없는 지역은 칩이 안 나와요.
- 주간 점검(`/weekly`) 때 다시 받아요. 받은 뒤에는 화면 버전(REGION_VERSION·VERSION)을 올려요.

## 지역 여행 혜택 (결과 화면 "💸 이날 받을 수 있는 여행 혜택")
- 대한민국 구석구석의 "대한민국 반값여행" 안내 페이지를 읽어 `regions/benefits.js` 한 파일에 써요. 열쇠는 필요 없어요(클라우드에서도 돼요).
  ```bash
  node tools/benefits.js          # 읽고 바뀌었으면 써요
  node tools/benefits.js --check  # 쓰지 않고 바뀌는지만 봐요
  ```
- 페이지의 시군구 번호나 이름이 우리 지역(`TOWNS`·`NAMES`)과 같을 때만 넣어요. 지역 이름·회차·여행 기간·신청 상태만 옮겨요. 새 지역을 넣으면 `tools/benefits.js`의 `TOWNS`·`NAMES`에도 넣어요(빠지면 도구가 알려 줘요).
- 화면은 고른 날짜가 회차의 여행 기간 안이고 "마감"이 아닐 때만 보여 줘요. 2026-12-14 기준으로는 우리 지역이 반값여행 지역이 아니라서 아무것도 안 나와요.
- 디지털관광주민증 페이지는 접속 대기열을 거쳐야 열려서 아직 못 읽어요.
- 주간 점검(`/weekly`) 때 다시 읽어요. 바뀌면 화면 버전(REGION_VERSION·VERSION)을 올려요.

## 휠체어 정보 채우기 (stepFree)
- 한국관광공사 무장애 여행정보로 "계단 없이 들어갈 수 있음"이 확인된 곳만 `stepFree: true`로 바꿔요(`null`인 곳만, `false`로는 안 바꿔요).
  열쇠는 `.env`의 `DATA_GO_KR_KEY`(공공데이터포털에서 "한국관광공사_무장애 여행 정보" 활용 신청).
  ```bash
  node tools/barrier-free.js            # 보고서만 (reports/barrier-free/<날짜>.md)
  node tools/barrier-free.js --apply    # 확인된 곳 반영 (note·sources에 출처를 더해요)
  ```
- 장소는 출처 칸의 "관광공사 국문 관광정보 API <번호>"로 먼저 찾고, 없으면 300m 안에서 이름이 같은 곳을 찾아요.
- 출입로·이동 통로 안내에 경사로·단차 없음 같은 말이 있고 계단·단차 있음 같은 말이 없을 때만 true예요. 애매한 곳은 보고서 "사람이 볼 곳"에 적어요.
- 반영한 뒤에는 `bash tools/ci-check.sh` → 화면 버전을 올려요. 휠체어 코스는 계단 없음이 확인된 곳이 15곳(식당 3곳) 넘는 지역에서만 열려요.

## 첫 화면 추천 코스 모음
- `index.html`의 `EXAMPLES`(<추천 코스 시작> ~ <추천 코스 끝>)에서 상황별 조건(`q`)·제목만 사람이 정해요.
- 코스(`stops`)·한 줄(`foot`)은 `node tools/examples.js`가 다가오는 토요일 기준으로 실제로 짜서 채워요. `bash tools/ci-check.sh`가 자동으로 돌려요.
  바뀌면 index.html이 고쳐지니 버전을 올려요. 빈 코스가 나오면 "주의"가 떠요 → 조건을 바꿔요.

## 지역 안내원 (주간 점검)

- 안내원: `.claude/agents/`의 제주(jeju-guide)·강릉(gangneung-guide)·부산(busan-guide). 규칙은 `tools/AGENT_RULES.md`.
- 돌리는 법: 이 폴더에서 Claude Code를 열고 `/weekly`(세 지역) 또는 `/weekly 부산`(한 지역).
- 안내원은 `guide/<지역>-<날짜>` 가지에만 커밋하고 보고서를 `reports/weekly/<날짜>/`에 써요. 사이트 반영은 사용자가 "반영해"라고 해야 해요.
- 크롬(Claude in Chrome)과 지메일 연결이 켜져 있어야 카카오맵 점검·제보 확인이 돼요.
- 새 지역 담당(new-region-guide): `/weekly 새지역 경주`처럼 불러요. `region/<지역 id>` 가지에 주마다 장소를 쌓고, 사용자가 "○○ 공개해"라고 해야 main에 합쳐요.


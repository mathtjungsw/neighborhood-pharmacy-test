# 동네약국 3D · 테스트 서버

휴대폰 세로로 접속해 각자의 동네약국을 계속 운영하는 비영리 웹 게임이다. [테스트 서버에서 플레이](https://mathtjungsw.github.io/neighborhood-pharmacy-test/)

Chrome에서 테스트 서버를 열고 상단 **앱 설치**를 누르면 휴대폰 홈 화면이나 PC 앱 목록에 동네약국을 추가할 수 있다. iPhone에서는 Chrome의 **공유 → 홈 화면에 추가**를 사용한다. 설치한 아이콘은 같은 테스트 서버를 단독 창으로 연다. 다른 기기에서 진행을 이어가려면 같은 Google 계정으로 로그인한다.

서울·부산·제주와 상권을 골라 약국을 연다. 손님을 누르거나 접수 탭에서 시작하고, 상자 라벨을 펼쳐 답을 고른다. 약장에서는 입고분을 관리하고 발주 탭에서는 3개 단위로 주문한다. 배송은 현실 10분이 걸린다. 처방 정산금은 한국 날짜가 바뀌면 장부에 반영된다. 구성은 실제 의약품 7종, 가상의 상담·처방 사례 10개, 우천 시 생활용품 판매다. 각 제품의 허가 근거와 검토 상태는 도감에서 확인한다.

게스트는 현재 브라우저에 저장된다. Google로 로그인하면 본인 계정과 동기화한다. 기기와 계정 약국이 다르면 이어갈 쪽을 고른다. 앱 안에서 복구 사본을 내려받을 수 있다. 공용 기기에서는 사용 후 로그아웃한다.

## 실행과 검증

Node.js 22 이상에서 `npm ci`, `npm run dev`로 실행한다. `npm test`는 규칙·회계·재고 테스트, `npm run build`는 GitHub Pages용 번들과 오프라인 캐시를 만든다. 계정 검증에는 Java 21 이상과 Firebase CLI를 사용한다.

```sh
firebase emulators:start --only auth,database --project demo-pharmacy
node tests/rules.mjs
```

Vite 개발 서버의 127.0.0.1 주소에 `?emulator`를 붙이면 로컬 Google 모의 로그인과 DB를 사용한다. 공개 빌드는 약국 전용 Firebase 설정을 사용한다. 게임 자료는 약국 전용 저장소에서만 배포한다.

두 기기의 로그인·저장 검증은 에뮬레이터 실행 후 `npm run dev -- --port 4377`을 열고 `node tests/browser.mjs`로 실행한다. 설치된 Chrome과 서로 독립된 브라우저 환경 두 개를 사용한다. 테스트는 이 PC에 저장한 약국을 계정에 연결하고, 다른 기기에서 상담을 마친 뒤 오프라인 발주 5건이 중복 없이 합쳐지는지 확인한다.

## 테스트 배포

GitHub Actions가 main의 단위 테스트와 빌드를 마친 뒤 Pages에 배포한다. 서버 저장 규칙 변경은 `firebase deploy --only database --project dongne-pharmacy-test-261202`로 배포한다. 계정은 Firebase Google 로그인, 저장소는 동남아 리전의 Spark Realtime Database를 사용한다. 소스에 포함된 Firebase 웹 앱 식별 설정은 공개 설정이다. 사용자 데이터 접근은 계정별 보안 규칙으로 제한한다. 이전 버전 복구는 검증된 커밋으로 되돌려 배포하고 현재 저장 형식과의 호환을 먼저 확인한다.

날씨 자료는 [Open-Meteo](https://open-meteo.com/)의 현재 날씨와 예보를 사용한다. 도시별로 기기에서 1시간 재사용한다. 약 도감은 [식약처 의약품안전나라](https://nedrug.mfds.go.kr/)의 품목별 허가정보를 바탕으로 작성했으며 약사 감수 전이다. 3D 매장과 캐릭터는 직접 제작했으며 재생성 원본은 `tools/make-scene.py`다.


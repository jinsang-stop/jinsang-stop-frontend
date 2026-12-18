# jinsang-stop-frontend

「진상 멈춰」 프론트엔드 (React + TypeScript).

- 도메인 문서 · PRD · 슬라이스: [jinsang-stop/jinsang-stop](https://github.com/jinsang-stop/jinsang-stop)
- 작업 규약: [CONTRIBUTING.md](CONTRIBUTING.md)

## 기술 스택

React Router (SSR) + TypeScript + TailwindCSS + Vite

## 실행 방법

의존성 설치:

```bash
npm install
```

환경 변수 파일 준비 — `.env.example`를 복사해 쓴다:

```bash
cp .env.example .env
```

| 변수 | 뜻 |
|---|---|
| `VITE_API_BASE_URL` | Spring 백엔드 주소. 기본 `http://localhost:8080` |
| `VITE_USE_MOCK_API` | `true`면 백엔드 대신 임시 응답(공식 카드·로그인)을 쓴다. 백엔드가 뜨면 끈다 |

목업 모드에서는 아이디·비밀번호를 비우지 않으면 아무 값으로나 로그인되고, 입력한 아이디가 계정 이름으로 표시된다.

개발 서버 (HMR) 실행 — `http://localhost:5173`:

```bash
npm run dev
```

프로덕션 빌드:

```bash
npm run build
```

## 손님 캐릭터 이미지

손님 표정·립싱크 이미지는 로컬 SDXL로 미리 만들어 `public/characters/`에 둔다. 만드는 방법(가상환경, 모델 받기, 명령)은 [scripts/characters/README.md](scripts/characters/README.md)를 본다.

## 시연(발표) 준비

발표처럼 짧은 시간에 한 흐름을 보여 줄 때의 설정이다. 턴 수·기록은 백엔드가 정하므로 백엔드 환경 변수로 맞춘다.

| 하고 싶은 것 | 설정 |
|---|---|
| 훈련을 짧게 — 장면 수·턴 상한 줄이기 | 백엔드 `TRAINING_MAX_SCENES=2`, `TRAINING_MAX_TURNS=6` (0이면 카드 그대로. 마지막 장면은 늘 남는다) |
| 성장 기록 그래프를 처음부터 채워 두기 | 백엔드 `DEMO_SEED_ENABLED=true` → 시연 계정(`DEMO_LOGIN_ID`·`DEMO_PASSWORD`)에 지난 2주치 성공·실패 기록이 들어간다 |
| 백엔드 없이 화면만 보이기 | 프론트 `VITE_USE_MOCK_API=true` — 처음 열면 같은 흐름의 지난 기록이 목업으로 들어가 있다 |

- 훈련 도중 「여기서 멈추고 결과 보기」를 누르면 끝까지 가지 않아도 지금까지 한 말의 점수·리포트를 볼 수 있다(성장 기록 그래프에는 끝까지 한 훈련만 들어간다).
- 외부 마이크·스피커를 물렸다면 훈련 화면의 「마이크 테스트」로 입력을, 「스피커 테스트」로 손님 목소리가 나올 출력을 먼저 확인한다. 스피커는 운영체제의 기본 출력 장치를 쓴다.

## 배포

Docker 이미지로 빌드·실행:

```bash
docker build -t jinsang-stop-frontend .
docker run -p 3000:3000 jinsang-stop-frontend
```

Docker 없이 배포할 경우 `npm run build` 결과물(`build/client`, `build/server`)과
`package.json`, 락 파일을 함께 배포하면 내장 Node 서버로 구동된다.

## 용어와 식별자

화면·타입·API 경로의 이름은 [jinsang-stop/jinsang-stop](https://github.com/jinsang-stop/jinsang-stop)의
`CONTEXT.md` 용어를 따른다.

| 용어 | 식별자 |
|---|---|
| 시나리오 카드 | `ScenarioCard` |
| 공식 카드 | `OfficialCard` · `/api/official-cards` |
| 민원인 | `complainant` |
| 화면 표시 역할명 | `complainantDisplayRole` |
| 상황 설정 | `situation` |
| 하드 턴 상한 | `hardTurnLimit` |
| 강도 | `intensity` |

`민원인`을 가리킬 때 코드·API·화면 문구 어디서도 `진상`을 쓰지 않는다 — 제품명에만 쓴다.
`시나리오 카드`의 진정 조건과 양보 불가선은 프론트에 내려오지 않으며 타입에도 두지 않는다.

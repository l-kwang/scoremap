# ScoreMap 코드베이스 감사

## 요약

현재 코드는 **Figma Make 기반의 프론트엔드 프로토타입**이다. 화면과 일부 인터랙션은 동작하지만, 실제 PDF 렌더링·서버 저장·인증·악보별 데이터 관리는 구현되어 있지 않다. 과제는 React 상태와 브라우저 LocalStorage에 저장되며, 악보는 생성된 SVG다.

아래 내용은 **정적 코드 분석 결과**다. 브라우저 실행이나 빌드는 수행하지 않았으므로 실제 실행 결과와 Vite 경고의 재현 여부는 확인하지 못했다. 감사 당시 파일 수정, 설치, 리팩토링, 커밋 및 푸시는 하지 않았다.

## 1. 프로젝트 환경

### 디렉터리와 지침

주요 구조는 다음과 같다. `node_modules`, `.venv`, IDE 및 Git 내부 파일은 생략했다.

```text
scoremap/
├── .github/
│   ├── copilot-instructions.md
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
├── backend/                         # 확인된 파일 없음
└── frontend/
    ├── .figma/make/                 # Figma Make 실행·배포 설정
    ├── AGENTS.md
    ├── CLAUDE.md
    ├── public/                      # favicon
    ├── src/
    │   ├── App.tsx                  # 화면, 모델, 상태, 인터랙션
    │   ├── services.ts              # 프론트엔드 전용 모의 어댑터
    │   ├── main.tsx
    │   ├── index.css
    │   ├── experience.css
    │   └── vite-env.d.ts
    ├── package.json
    ├── package-lock.json
    ├── pnpm-lock.yaml
    ├── tsconfig.json
    ├── vite.config.ts
    └── index.html
```

- `../.github/copilot-instructions.md`를 먼저 확인했다. `frontend/AGENTS.md`는 React/Vite/Tailwind 개발 지침이며, `frontend/CLAUDE.md`는 `AGENTS.md`를 참조한다. **명시적인 지침 충돌은 확인되지 않았다.**
- 다만 `AGENTS.md`의 “개발 서버가 이미 실행 중”이라는 설명은 Figma Make 환경에 관한 것이며, 이번 감사에서 현재 실행 여부를 검증하지 않았다.
- 루트 지침에서 참조하는 `docs/PRD.md`, `architecture.md`, `ERD.md`, `API.md`, `BACKLOG.md`, `STATUS.md`, `docs/adr/`는 현재 트리에서 확인되지 않았다. 따라서 상세 요구사항과 API 계약은 문서와 대조할 수 없다.
- `../backend`에서 Django 코드나 의존성 명세는 확인되지 않았다. 루트 지침의 Django 스택은 **계획**이지 현재 구현을 의미하지 않는다.

### 기술 스택과 실행

| 항목 | 확인된 내용 |
|---|---|
| UI | React 19, React DOM 19, TypeScript |
| 스타일 | Tailwind CSS 4 및 일반 CSS: `src/index.css`, `src/experience.css` |
| 개발·빌드 | Vite 8, `@vitejs/plugin-react`, `@tailwindcss/vite` |
| 포맷 | `oxfmt` |
| 도구 버전 | `.mise.toml`: Node 22, pnpm 10.34.3 |
| 명령 | `../frontend`에서 `pnpm run dev`, `pnpm run build`, `pnpm run preview`, `pnpm run format` |
| 테스트·타입 검사 | `package.json`에 테스트 또는 별도 타입 검사 스크립트 없음. `vite build`는 별도 `tsc` 타입 검사 명령이 아님 |

`package-lock.json`과 `pnpm-lock.yaml`이 함께 존재한다. Figma 스크립트 `.figma/make/install`과 `.figma/make/dev`는 pnpm을 사용하며, pnpm lockfile은 Vite 8.1.7과 TypeScript 5.9.3 등을 기록한다. 두 lockfile의 일부 전이 의존성 버전은 다르므로 사용할 패키지 관리자를 정하지 않으면 설치 결과가 달라질 수 있다.

### Figma Make 설정

- `vite.config.ts`에 사이트 메타데이터 삽입, 미리보기 HMR 복구, 에러 오버레이, 스토리 미리보기, 소스맵 등 **프로젝트 내부 Figma 전용 플러그인**이 정의되어 있다. 별도 `figma` npm 런타임 패키지는 `package.json`에 없다.
- `.figma/make/`의 스크립트는 설치·개발·배포를 지원한다. `.figma/README.md`는 Figma Make 재사용을 위해 해당 디렉터리를 유지하라고 설명한다.
- `vite.config.ts`는 기본 포트 8443, `strictPort: true`, 기본 호스트 `0.0.0.0`을 설정한다. 외부 접근 가능 범위는 실제 실행 환경에 따라 달라진다.
- `src/index.css`는 Google Fonts를 외부 URL에서 가져온다. 폰트 로딩은 네트워크에 의존한다.

### Vite 경고

**경고 원인과 영향은 현재 확정할 수 없다.** 제공된 경고 메시지나 로그가 없고, 이번 감사에서 Vite를 실행하지 않았다. 설정에 Figma 전용 플러그인과 소스맵 처리가 있지만, 이것만으로 특정 경고의 원인이라고 단정할 수 없다.

정확한 판단에는 **경고 원문 전체와 발생 명령**이 필요하다. 경고 종류에 따라 개발 미리보기·소스맵·빌드 결과에 미치는 영향이 다르므로, 현재 단계에서 무해하다고도 단정할 수 없다.

## 2. PDF 및 악보 표시

| 질문 | 코드에서 확인한 내용 |
|---|---|
| 악보 표시 방식 | `src/App.tsx`의 `ScoreArt()`가 오선과 음표 등을 직접 그리는 SVG를 생성한다. 제목도 샘플 데이터다. |
| PDF.js / react-pdf | `package.json`과 `src/`에서 사용 흔적이 없다. |
| 실제 PDF 렌더링 | 없다. `UploadModal`에서 선택한 `File`은 모달 상태에만 있고, 작업 공간으로 전달되지 않는다. |
| 파일 읽기 | `services.ts`의 `analyzePdf()`가 `file.arrayBuffer()`로 바이트를 읽지만, 렌더링이 아니라 문자열 패턴 검색에만 사용한다. |
| 페이지 수 | `/Type /Page` 문자열 개수를 세고 최소 1페이지로 처리한다. PDF 구조를 제대로 파싱하지 않으므로 압축·구조에 따라 부정확할 수 있고, 잘못된 파일도 확장자 또는 MIME 조건만 통과하면 수용될 수 있다. |
| 페이지 크기 | 실제 PDF 크기는 추출하지 않는다. `index.css`의 `.score-canvas`는 `aspect-ratio: 700/920`으로 고정되어 있고 SVG도 `viewBox="0 0 700 920"`이다. |

업로드 후 `App.finishUpload()`는 추정 페이지 수를 악장 설정 모달에만 전달한다. `Workspace`의 페이지 이동, 페이지 총수, 썸네일은 모두 **10페이지로 고정**되어 있어 업로드 파일의 페이지 수를 반영하지 않는다.

## 3. 핵심 인터랙션

### 영역 선택과 좌표

`App.tsx`의 `Workspace`에서 `startDrag()`, `moveDrag()`, `endDrag()`가 포인터 드래그를 처리한다.

- `point()`는 `.score-canvas`의 `getBoundingClientRect()`를 기준으로 좌표를 **0~100 퍼센트**로 변환하고 경계 안으로 제한한다.
- `endDrag()`는 좌상단 및 너비·높이를 계산하며, 너비 3% 미만 또는 높이 2% 미만인 선택은 버린다.
- `Region`은 `{ page, x, y, w, h }` 형태다. 프로젝트 지침의 **0~1 비율 및 `width`, `height`** 계약과는 표현이 다르다.
- `setPointerCapture()`는 사용하지만 포인터 취소 처리(`onPointerCancel`)는 확인되지 않았다.
- 선택 영역은 SVG와 별도인 절대 위치 오버레이 버튼으로 표시된다. 원본 파일을 수정하는 코드는 없다.

### 확대·복원 및 복수 페이지

- `zoom`은 `.canvas-wrap`의 너비를 바꾸고, 영역도 같은 컨테이너에서 퍼센트로 배치한다. 따라서 **현재 고정 비율 SVG 안에서는** 크기 변경에 따른 상대 위치 유지를 의도한다. 실제 PDF 페이지 크기·회전 기준에서의 복원은 구현이나 검증이 없다.
- 각 `Issue`에 `regions: Region[]`이 있어 여러 영역을 연결할 수 있다. 기록 중 `connecting`을 설정하고 다른 페이지로 이동해 드래그하면 같은 과제에 영역을 추가한다.
- 페이지 전환 시 `issues`는 `App` 상태에 남으므로 같은 세션의 작업 중 영역은 유지된다. 다만 새로고침 시 초안은 LocalStorage에 저장되지 않는다.
- 썸네일은 같은 과제에 동일 페이지 영역이 여러 개 있어도 `find()`로 첫 영역만 표시한다.

### 일괄 저장과 원본 보기

- 드래그할 때마다 `draft: true` 과제가 생긴다. `saveDrafts()`는 모든 과제의 `draft`를 `false`로 바꾸고, 이후 `App`의 `useEffect`가 초안을 제외한 목록을 LocalStorage에 기록한다. **서버 일괄 요청이나 DB 트랜잭션은 없다.**
- 취소는 모든 초안을 상태에서 제거한다. 뒤로 나갈 때 확인 대화상자는 뜨지만, 확인 후에도 초안을 상태에서 제거하는 코드는 없어 앱 상태에 남을 수 있다.
- `viewMode === "clean"`은 메인 악보의 과제 오버레이를 숨긴다. 그러나 현재 표시 대상은 실제 PDF가 아닌 SVG이며, 썸네일과 과제 패널까지 모두 숨기는 구현은 아니다. 집중 모드도 SVG를 표시한다.
- 과제 카드의 “원본 악보에서 보기” 버튼에는 별도 클릭 핸들러가 없다. 카드 자체 클릭은 해당 과제의 첫 페이지로 이동한다.

## 4. 데이터와 상태

### 모델 대응

| 도메인 | 현재 구조와 한계 |
|---|---|
| User | 실제 사용자 모델 없음. `authenticated` 불리언과 하드코딩된 프로필만 있음 |
| Score | 독립 타입·목록·파일 저장 없음. `hasScores`, `scorePages`와 화면의 하드코딩 데이터만 있음 |
| Movement | `Movement { id, name, start, end }`가 있으나 `MovementModal` 내부 상태에만 존재. 저장 버튼은 성공 표시만 하고 작업 공간에 전달하지 않음 |
| PracticeIssue | `Issue { id, movement, type, memo, status, regions, draft? }`. 악보 ID나 사용자 ID가 없음 |
| ScoreRegion | `Region { page, x, y, w, h }`. 독립 ID 없이 과제에 중첩됨 |
| 상태 | `practice`, `verify`, `resolved`. 지침의 `TO_PRACTICE`, `TO_VERIFY`, `RESOLVED`와 API 매핑이 필요함 |

### 공유와 영속성

- `App`이 `issues`를 보유하고 `Home`, `Tasks`, `Workspace`에 props로 전달한다. 라우터나 전역 상태 라이브러리는 없고 `view` 상태로 화면을 전환한다.
- 초기 과제는 `App.tsx`의 `initialIssues`, 악보 목록은 `Library`의 하드코딩 배열이다. 홈의 날짜·일정과 과제 통계 보정값도 하드코딩되어 있다.
- LocalStorage 키는 `scoremap-issues` 하나다. **사용자·악보별 분리 없이** 저장되며, 초안은 제외된다. 로그아웃은 저장 데이터를 지우거나 계정별로 전환하지 않는다.
- `finishAuth(true)`는 신규 가입 시 `issues`를 빈 배열로 설정한다. 이어지는 저장 effect가 기존 브라우저의 과제 데이터를 빈 목록으로 덮어쓸 수 있다.
- `Workspace`에는 `issues.length ? issues : initialIssues`가 전달된다. 실제 목록이 비어 있어도 샘플 과제가 다시 나타날 수 있어 빈 상태와 데이터 수정 동작이 혼동될 수 있다.
- `services.ts`의 `scoreMapApi`는 실제 HTTP 호출이 아니다. 로그인은 ID가 `error`인 경우만 실패하고, 회원가입은 아무 작업도 하지 않는다. `fetch`, axios 기반 Django 연동은 `src/`에서 확인되지 않았다.

## 5. 기능별 구현 현황

분류 기준: **실제 구현 완료**는 해당 기능의 핵심 동작이 실제 데이터까지 연결된 상태, **모의 데이터 기반**은 샘플을 통한 화면, **부분 구현**은 일부 UI/로컬 동작만 있는 상태다. 현재 대상 기능 중 실제 서비스 기준으로 완료된 항목은 확인되지 않았다.

| 기능 | 분류 | 근거 및 한계 |
|---|---|---|
| 홈 | 모의 데이터 기반 구현 | `Home`: 샘플 일정·날짜·악보 및 보정된 통계. 과제 일부는 로컬 상태 사용 |
| 내 악보 | 모의 데이터 기반 구현 | `Library`: 세 악보가 하드코딩. 그리드 전환은 동작하지만 검색·정렬은 연결되지 않음 |
| 연습 과제 | 부분 구현 | `Tasks`: 로컬 목록·상태 변경 가능. 상태 필터는 전체/연습 필요만 전환하며 나머지 필터는 미연결 |
| 악보 작업 공간 | 부분 구현 | `Workspace`: 페이지·줌·선택·패널 동작은 있으나 SVG와 고정 10페이지 사용 |
| PDF 업로드 | 부분 구현 | `UploadModal`, `analyzePdf()`: 파일 선택과 단순 추정만 수행. 파일·작곡가·파트는 저장되지 않고 표시된 50MB 제한도 검증하지 않음 |
| 악장 설정 | 부분 구현 | `MovementModal`: 숫자 범위 검사 및 중복 허용 UI. 저장은 모달 내부 성공 표시만 수행 |
| 복수 영역 연결 | 부분 구현 | `Issue.regions`와 연결 모드로 다른 페이지 영역 추가 가능. 로컬 초안 중심이며 실제 PDF·서버와 미연결 |
| 일괄 기록 | 부분 구현 | 여러 초안 생성 후 LocalStorage 저장 가능. 서버 원자성·실패 처리는 없음 |
| 상태 관리 | 부분 구현 | 과제별 3단계 순환 및 완료 후 재활성화 가능. 로컬에만 저장 |
| 로그인·회원가입 | 모의 데이터 기반 구현 | `AuthPage`, `scoreMapApi`: 입력 검증과 모의 성공만 있음. 실제 인증·세션 없음 |
| 내 정보 | 모의 데이터 기반 구현 | `Account`: 고정 프로필과 편집 UI. 저장·설정 적용·비밀번호 변경 미연결 |
| 튜토리얼 | 부분 구현 | `Tutorial`: 5단계 안내, 건너뛰기·다시 보기 가능. 진행은 로컬 컴포넌트 상태뿐 |

## 6. 향후 개발 방향

### 유지할 부분

- Figma 디자인, `ScoreArt`를 제외한 화면 레이아웃과 스타일, 상태별 텍스트·색상 표현.
- `Workspace`의 **렌더링 면과 오버레이 분리**, 상대 좌표 기반 선택, 복수 영역 배열, 초안과 저장 항목 구분이라는 접근.
- `services.ts`처럼 UI와 데이터 접근 경계를 두는 방향. 다만 현재 계약은 인증과 PDF 메타데이터만 다루므로 실제 요구에 맞춰 확장해야 한다.

### PDF.js 연동 시

1. 선택한 실제 파일 또는 보호된 서버 URL을 작업 공간에 전달하고, PDF.js의 실제 페이지 수·페이지 viewport를 사용한다.
2. 페이지별 크기와 회전 기준을 정의하고 PDF 렌더링과 오버레이를 분리한다. 기존 0~100 `w/h`를 서버 계약의 0~1 `width/height`로 변환·검증해야 한다.
3. 고정 10페이지, 고정 `700/920` 비율, 썸네일과 집중 모드의 `ScoreArt`를 실제 페이지 기반으로 교체한다.
4. 확대·축소, 서로 다른 페이지 크기, 회전, 경계 드래그, 페이지 이동과 초안 유지에 대한 테스트를 추가한다.

### Django API 연동 시

- 사용자·악보·악장·과제·영역 모델과 API 계약을 먼저 확정하고, 하드코딩된 제목 및 목록을 실제 악보 ID 기반 데이터로 교체한다.
- Django 세션 인증과 CSRF, 사용자별 소유권 검사, 보호된 PDF 제공을 구현한다. 현재 모의 로그인과 브라우저 공통 LocalStorage를 인증 근거로 사용하면 안 된다.
- PDF 유효성·실제 페이지 수·좌표·악장 범위를 서버에서도 검사한다. 복수 과제와 영역의 일괄 등록은 트랜잭션으로 처리한다.
- 로딩·실패·재시도·저장되지 않은 초안 상태를 명확히 분리하고, 상태 값과 좌표 형식의 프론트엔드/서버 변환을 명시한다.

### 의존성과 위험

- **즉시 제거할 것이 명확한 npm 의존성은 확인되지 않았다.** React, Vite, Tailwind, TypeScript, oxfmt는 현재 설정이나 스크립트에 연결되어 있다.
- Figma Make 연동을 앞으로 사용하지 않기로 결정한다면 `vite.config.ts`의 Figma 전용 플러그인과 `.figma/` 스크립트는 정리 후보지만, 현재는 미리보기·배포 기능과 연결되어 있으므로 무조건 제거하면 안 된다.
- 주요 위험은 부정확한 PDF 검증과 페이지 수, 악보·사용자 구분 없는 LocalStorage, 신규 가입 시 기존 로컬 데이터 덮어쓰기 가능성, 빈 목록에서 샘플 과제 재출현, 고정 페이지 수, 그리고 큰 `App.tsx`에 집중된 UI·상태·좌표 로직이다.
- 현재 `src/`와 `../backend`에서 테스트 파일은 확인되지 않았다. 브라우저 상호작용과 빌드 성공 여부도 이번 감사 범위에서 실행 검증하지 않았다.

### 권장 순서

1. PRD·ERD·API 명세를 정리하고 좌표·상태·악장 선택 여부 및 저장 계약을 확정한다.
2. Django 인증, 소유권, PDF 업로드·검증·보호 제공과 기본 데이터 모델을 구축한다.
3. 실제 PDF 렌더링과 페이지별 좌표 오버레이를 연결하고 경계·회전·확대 테스트를 추가한다.
4. 악장, 다중 페이지 영역, 초안 및 원자적 일괄 저장을 API에 연결한다.
5. 홈·목록·상태·계정 화면을 실제 데이터로 전환하고 로컬 샘플 및 인증 모의를 제거한다.
6. Vite 경고 원문을 확보해 재현·원인·영향을 확인하고, 패키지 관리자와 Figma 설정 유지 범위를 결정한다.

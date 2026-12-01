# PDF.js 렌더링 기술 검증

- 브랜치: `spike/pdf-rendering`
- 상태: 스파이크 및 최종 리뷰 CR-001~005 수정·자동 회귀 검증 완료, PR 생성·병합 전
- 근거: [이슈 #1](https://github.com/l-kwang/scoremap/issues/1)의 최초 수동 QA 및 최종 QA 업데이트, 현재 작업 트리, [기존 감사](../CODEBASE-AUDIT.md), [썸네일 정책](../THUMBNAIL-POLICY.md)

## 목표와 구조

실제 PDF를 표시하고 실제 페이지 수·비율에 맞춰 영역을 선택할 수 있는지, 페이지 이동과 확대·축소 후 좌표가 유지되는지, 한 과제의 복수 페이지 영역과 영역별 이미지를 표시할 수 있는지 검증한다. 영구 저장이나 백엔드 완성은 스파이크 목표가 아니다.

| | AS-IS: 기존 감사 당시 | TO-BE: 현재 스파이크 구현 |
|---|---|---|
| 악보 | `ScoreArt` SVG, 고정 크기·10페이지 | 로컬 PDF를 PDF.js와 worker로 파싱하고 실제 페이지 viewport를 Canvas에 표시 |
| 선택 영역 | SVG 위 별도 오버레이, 0~100 좌표 | PDF Canvas와 별도 오버레이, 0~1 좌표 및 페이지 번호 |
| 이미지 | 모의 SVG 기반 이미지 | 라이브러리 첫 페이지, 페이지 탐색 이미지 및 선택 영역 Crop |
| 저장 | 모의 과제를 LocalStorage에 저장 | 실제 PDF와 실제 과제는 별도 React 탭 메모리 상태. 기존 모의 데이터 경로는 유지 |

구현 선택과 좌표·캐시 상세는 [ADR 001](../adr/001-pdf-rendering.md), 화면별 이미지는 [썸네일 정책](../THUMBNAIL-POLICY.md)을 기준으로 한다.

## 개발 환경

2026-12-01 개발자 QA 환경은 macOS, Node.js `v24.21.0`, npm `11.19.0`, React 19, TypeScript, Vite 8이었다. QA에 사용한 PDF는 실제 악보 17페이지다. 이번 문서 작성 시 같은 Node/npm 버전과 설치된 `pdfjs-dist` `6.5.438`, React/React DOM `19.3.1`, TypeScript `5.9.3`, Vite `8.4.0`을 확인했다. 이는 현재 설치된 버전이며 선언된 범위나 다른 환경의 설치 결과와 동일하다는 보장은 없다. `.mise.toml`은 Node 22와 pnpm 10.34.3을 지정한다.

## 주요 변경 파일과 구현

- `frontend/package.json`, `package-lock.json`, `pnpm-lock.yaml`: PDF.js 의존성 추가 및 lockfile 변경.
- `frontend/src/services.ts`, `frontend/src/pdf/pdfDocument.ts`, `usePdfDocument.ts`: 파일 검사, PDF.js worker 설정, 실제 페이지 수 확인, 문서 로딩·정리 및 오류 표시.
- `frontend/src/pdf/PdfPageCanvas.tsx`, `frontend/src/App.tsx`, `frontend/src/index.css`: 페이지 viewport 기반 렌더링, 크기 변경 시 재렌더링, 스크롤과 별도 선택 오버레이, 탭 메모리 작업 공간.
- `frontend/src/pdf/regionCoordinates.ts`, `regionCoordinates.test.ts`: 페이지 기준 정규화, 영역 검증 및 기존 모의 좌표 변환.
- `frontend/src/pdf/PdfThumbnail.tsx`, `pdfThumbnails.ts`, `thumbnailGeometry.ts`, `thumbnailGeometry.test.ts`: 선택 영역 Crop, 가시성 기반 요청, 문서별 메모리 캐시와 기하 계산 검증.

업로드는 확장자 또는 MIME 확인 후 PDF.js로 파일을 열어 페이지 수를 확인하고, 크기 50 MiB 초과 및 암호 보호 등 오류를 표시한다. 작업 공간에서 페이지에 맞춘 크기와 확대율을 적용하며, 드래그 결과는 정규화 좌표로 유지한다. 여러 초안을 기록하고 탭에 저장할 수 있지만 DB 트랜잭션이나 서버 저장은 아니다.

## 최초 수동 QA와 조치

2026-12-01 최초 QA는 위 17페이지 실제 PDF를 사용했다. 문제 내용은 이슈 #1의 QA 보고에 근거하며, 아래 조치 여부는 현재 코드에 근거한다.

| 항목 | 최초 발견 문제 | 현재 조치 또는 후속 범위 |
|---|---|---|
| QA-001 | 100% 초과 확대 불가 | 실제 PDF 확대 범위를 50~250%로 확장하고 스크롤·크기 변경 시 재렌더링. 확대 후 좌표 유지는 개발자 재확인. |
| QA-002 | 과제 이미지가 선택 영역 대신 페이지 전체 표시 | 연결된 각 영역을 정규화 좌표로 Crop해 작업 공간에 표시. 홈·전체 목록은 실제 과제와 아직 미연결. |
| QA-003 | 실제 PDF에 고정된 모의 악장 탭 표시 | 실제 PDF에는 전체 악보와 악장 미지원 안내만 표시하는 최소 조치. 사용자 설정 악장 관리·필터는 후속 작업. |
| QA-004 | 저장 후 완료 및 종료 흐름 부족 | 완료 피드백과 계속 기록·종료 흐름은 후속 작업. 기존 이탈 확인이 완전한 저장 흐름을 뜻하지는 않는다. |
| QA-005 | 라이브러리에 실제 PDF 첫 페이지 미표시 | 실제 PDF 첫 페이지 썸네일 추가. |
| QA-006 | 저장된 과제 및 영역 수정 요구 | 저장된 과제와 선택 영역의 완전한 수정 흐름은 후속 작업. |
| QA-007 | 악보 검색 미작동 | 실제 데이터 기반 검색은 후속 작업. |
| QA-008 | 전체 과제 필터 미작동 | 실제 데이터 기반 필터는 후속 작업. |
| QA-009 | 과제 정렬 기능 부재 | 정렬은 후속 작업. |

썸네일의 화면별 대상, 첫 영역의 기준 및 미연결 화면에 적용할 후속 정책은 [THUMBNAIL-POLICY.md](../THUMBNAIL-POLICY.md)를 단일 기준으로 사용한다.

## 검증 결과

### 이번 문서 작성 시 직접 실행한 자동 검사

2026-12-01, 기존 설치 의존성을 사용했다. 아래 명령은 `frontend/` 기준이다.

| 명령 | 결과 |
|---|---|
| `node --test src/pdf/regionCoordinates.test.ts src/pdf/thumbnailGeometry.test.ts` | 5개 통과. 레거시 좌표 변환, 경계·역방향 선택, 유효성, Crop 기하 및 DPR 제한 검사. |
| `./node_modules/.bin/tsc --noEmit` | 통과. |
| `npm run build` | 성공. Vite 설정의 향후 native config loader 호환성(`__dirname`, JSON import attributes)과 500 kB 초과 청크 경고 발생. |

위 명령을 처음에는 저장소 루트에서 잘못 실행해 실패했고, `frontend/`에서 다시 실행한 결과가 표에 기록되어 있다. 빌드는 별도의 타입 검사를 대체하지 않는다.

이슈 #1의 최종 QA 업데이트는 이전 Copilot 보고를 근거로 단위 테스트 5개, TypeScript 및 빌드 통과와 Chromium·WebKit 기반 PDF 렌더링, 확대·스크롤·회전별 Crop 및 복수 영역 검증을 보고한다. 브라우저 자동 검증의 명령과 실행 로그는 이슈에 없으며 이번 문서 작성 시 재실행하지 않았다. 위의 직접 실행한 단위 검사만으로 브라우저 렌더링 전체가 검증되는 것은 아니다.

### 개발자가 실제 PDF로 확인한 수동 QA

개발자 제공 결과 및 이슈 #1의 최종 QA 업데이트에 따르면 실제 PDF 렌더링과 페이지 수 표시, 확대·축소, 확대·축소 후 선택 영역 유지, 첫 페이지 썸네일, 각 선택 영역 Crop 및 동일 과제의 복수 영역 이미지가 정상이다. 작업 공간에서 나갔다가 같은 탭에서 재진입할 때 PDF와 과제 유지도 확인했다. 실제 PDF에서 고정 모의 악장 참조를 제거한 것도 확인했다.

이 결과는 개발자의 수동 확인이며 위 자동 검사나 새로고침 후 영구 저장 검증과는 별개다.

### 최종 코드 리뷰 및 재설치: 이전 기록

이슈 #1의 마지막 확인 가능한 업데이트에서는 **최종 코드 리뷰와 lockfile 기반 의존성 재설치·빌드가 미완료**로 남아 있다. 별도의 최종 리뷰 결과나 재설치 실행 로그는 확인하지 못했으므로 통과로 기록하지 않는다. 이번 빌드는 기존 `node_modules`를 사용했으며 의존성 재설치는 수행하지 않았다.

### CR-001~005 수정과 반복 가능한 회귀 검사

위 내용은 최초 문서 작성 당시 기록이다. 이후 최종 리뷰의 Major 수정 작업에서 아래 항목을 구현하고 직접 검증했다.

| 항목 | 수정 및 검증 |
|---|---|
| CR-001 | 검사/작업 공간 로딩 설정 공통화. 패키지의 CMap·표준 폰트·WASM·ICC·fallback JS를 로컬 제공. 실제 CMap/Symbol/CMYK PDF, 자산 바이트 비교, ICC 차단 음성 대조 검사. |
| CR-002 | 저장·취소·연결 대상 삭제/undo·열람 전환 시 연결 초기화. 저장되거나 삭제된 대상 연결 차단. 정상 복수 페이지 연결/영역 순서는 유지. |
| CR-003 | 현재 문서/페이지/렌더 세대/크기/DPR의 성공 후에만 선택 허용. 늦은 getPage/RenderTask 결과 무시. zoom/resize/재마운트/오류 시 선택 차단 및 오류 UI 좌표 영역 분리. |
| CR-004 | 로그아웃 소실 확인 및 세션 데이터 초기화, 업로드 검사 취소·이전 세션 결과 차단. 신규 가입 빈 데이터와 모의 LocalStorage 분리. 문서/Worker/캐시 정리와 일반 재진입 유지 검사. |
| CR-005 | 기존 node:test 유지, Vitest/jsdom과 Playwright Chromium 추가. 코드로 생성하는 PDF fixture 및 아래 반복 실행 명령 제공. |

#### 실행 방법

아래 명령은 `frontend/`에서 macOS, Node `v24.21.0`, npm `11.19.0`으로 검증했다. 단위 테스트는 Node의 TypeScript 직접 실행을 사용하므로 이를 기본 지원하는 Node가 필요하다. npm을 이번 검증의 기준으로 사용했으며 pnpm lockfile도 manifest에 맞춰 갱신했다. pnpm 전체 재설치/테스트는 별도로 실행하지 않았다.

```bash
npm ci
npx playwright install chromium
npm run typecheck
npm run test:all
```

`npm ci`의 postinstall이 PDF.js 자산을 생성한다. install script를 생략한 환경도 `npm run dev`와 `npm run build`의 pre-hook에서 다시 동기화하며, `npm run pdf:assets`로 명시적으로 실행할 수 있다. 생성된 `public/pdfjs/`는 커밋하지 않는다. 패키지의 원본 라이선스를 자산과 함께 복사한다.

| 명령 | 직접 실행 결과 |
|---|---|
| `npm ci --no-audit --no-fund` | 성공. 생성 자산 디렉터리가 없는 상태에서도 lockfile 기반 재설치와 postinstall 자산 복원 성공. |
| `npm run test:unit` | 기존 좌표/Crop 계산식 5개 통과. |
| `npm run test:regression` | Vitest/jsdom 19개 통과. 연결 상태, 제어된 비동기 렌더, 검사/문서/캐시 정리, StrictMode, 늦은 업로드와 신규 세션 검사. |
| `npm run typecheck` | 통과. 신규 테스트와 설정 파일도 검사. |
| `npm run build` | 기본 base 경로의 프로덕션 빌드 통과. |
| `npm run test:e2e:dev` | Chromium 11개 통과. 개발 서버의 루트 base 경로. |
| `npm run test:e2e:preview` | 프로덕션 빌드 성공 후 Chromium 11개 통과. `/scoremap-test/` 하위 base 경로에서 동일 검사. |
| `npm run test:all` | 위 단위/회귀/두 E2E 실행을 순서대로 묶어 최종 통과. |

`npm test`는 기존 단위 및 Vitest만 실행한다. E2E는 포트 18543/18544의 테스트 전용 서버를 기동하고 종료한다. 이미 실행 중인 서버를 재사용하거나 임의로 종료하지 않으므로 해당 포트는 비어 있어야 한다. 실패 trace는 무시된 `test-results/`에 생성된다. React 테스트는 큰 SVG 모의 DOM 비용을 고려해 worker 1개, 사례당 제한 15초로 실행하며 고정 sleep은 사용하지 않는다.

#### fixture와 실제 검증 범위

`frontend/tests/fixtures/pdfFixtures.ts`가 PDF 객체·xref·도형·텍스트를 직접 생성한다. 외부 악보/폰트 파일을 fixture로 복사하지 않으며 재배포 권한이 불명확한 파일은 포함하지 않는다. 아래 실제 PDF 검사는 애플리케이션의 업로드/렌더링/Crop 경로를 사용한다.

- 도형 PDF: 서로 다른 회전 viewport 크기, 0/90/180/270도 회전, 비영점 CropBox, 페이지 색상 표식, 같은 페이지/다른 페이지의 복수 영역, 입력 순서와 재진입을 검사한다. 실제 Canvas와 Crop 이미지의 픽셀, 영역 밖 투명 픽셀, 내부 색상 경계 및 출력 비율(80/60 대비 오차 0.06 미만)을 확인한다.
- CMYK PDF: `qcms_bg.wasm`과 `CGATS001Compat-v2-micro.icc`의 실제 로컬 요청, cyan 계열 픽셀 및 Crop 일치를 확인한다. 리소스 응답을 지연해 렌더 완료 전 선택이 차단됨을 검사한다. 같은 ICC URL을 차단하면 PDF.js의 `CMYK fallback` 경고가 발생하는 음성 대조도 확인한다.
- Symbol PDF: 비내장 표준 폰트가 실제 `FoxitSymbol.pfb`를 받아 그려지는 것을 확인한다.
- CMap PDF: `UniJIS-UCS2-H.bcmap`의 실제 요청과 비어 있지 않은 렌더링을 확인한다. 비내장 HeiseiMin-W3에 대한 시스템 폰트 경고가 있으며, 이 사례가 일본어 글꼴 모양의 정확성까지 검증하는 것은 아니다.
- 모든 자산 종류: CMap·폰트·ICC·디코더 WASM·fallback JS·quickjs 파일과 라이선스의 응답을 설치 패키지 바이트와 비교한다. **JPX/JBIG2 실제 이미지 디코딩, WASM 비활성화 시 fallback 실행, quickjs 평가 경로는 실제 PDF로 검증하지 않았다.**

Vitest의 제어된 Promise/mock 검사는 브라우저 실제 PDF 검증과 구분한다. Worker task destroy, RenderTask cancel, 캐시 dispose 호출과 늦은 결과 차단을 확인했지만 GC 시점이나 브라우저 전체 메모리 상한을 입증하지는 않는다.

기존 Vite native config loader/청크 크기 경고와 Home의 중첩 button 경고는 남아 있으며 이번 범위에서 수정하지 않았다. ICC 차단 경고와 테스트가 의도적으로 유발하는 렌더 오류는 실패 사례 검증이다. Chromium 외 브라우저와 임의의 모든 PDF 형식은 이번 자동 검증 범위가 아니다.

## 제한 사항과 후속 개발

- 실제 PDF와 과제는 탭 메모리에만 유지되고 새로고침·탭 종료·로그아웃 시 사라진다. 다른 PDF를 선택하면 기존 탭 과제가 교체된다.
- 홈과 전체 과제 목록은 실제 PDF 과제가 아니라 모의 데이터 경로를 사용한다. 통합 후 대표 Crop은 별도 썸네일 정책을 적용해야 한다.
- 실제 PDF의 사용자 설정 악장 연동, 과제·영역 수정, 완료 흐름, 검색·필터·정렬은 미완성이다. 암호 보호 PDF도 지원하지 않는다.
- 서버 인증·소유권, 보호된 PDF 제공, 실제 페이지 수·좌표 검증, PDF 및 과제 영구 저장과 일괄 저장 원자성은 구현되지 않았다.
- CR-001~005 수정과 lockfile 기반 재설치·자동 검증은 위에 기록했다. 변경분 검토 후 PR 생성·병합은 별도 작업이다. 이후 ERD와 API 계약을 설계한 다음 Django 데이터 모델·인증·저장 및 화면 연동을 단계적으로 진행한다.
- 기존 Vite 설정과 번들 크기 경고는 남아 있다. 브라우저 호환성, 대용량 문서 및 회전 PDF의 추가 검증 범위는 별도로 정해야 한다.

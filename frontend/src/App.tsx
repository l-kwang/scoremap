import { useEffect, useMemo, useRef, useState } from "react";
import { scoreMapApi } from "./services";
import PdfPageCanvas, { type PdfPageHandle, type PdfReady } from "./pdf/PdfPageCanvas";
import PdfThumbnail from "./pdf/PdfThumbnail";
import usePdfDocument from "./pdf/usePdfDocument";
import { pdfErrorMessage } from "./pdf/pdfDocument";
import {
  fromLegacyRegion,
  isValidRegion,
  pointInPage,
  regionFromPoints,
  toLegacyRegion,
  type LegacyRegion,
  type Region,
} from "./pdf/regionCoordinates";
import type { PDFDocumentProxy } from "pdfjs-dist";

type View = "home" | "scores" | "tasks" | "workspace" | "account";
type PublicView = "landing" | "login" | "signup";
type Movement = { id: number; name: string; start: number; end: number };
type Status = "practice" | "verify" | "resolved";
type Issue = {
  id: number;
  movement: string | null;
  type: string;
  memo: string;
  status: Status;
  regions: Region[];
  draft?: boolean;
};

const statusMeta: Record<Status, { label: string; color: string }> = {
  practice: { label: "연습 필요", color: "#D65D55" },
  verify: { label: "재확인 필요", color: "#D9A441" },
  resolved: { label: "확인 완료", color: "#329E86" },
};

type LegacyIssue = Omit<Issue, "regions"> & { regions: LegacyRegion[] };
type LocalScore = { file: File; title: string; pages: number };

const initialIssues: Issue[] = (
  [
    {
      id: 1,
      movement: "2악장",
      type: "음정",
      memo: "포지션 이동 후 이어지는 패시지의 음정 안정화",
      status: "practice",
      regions: [
        { page: 3, x: 48, y: 70, w: 41, h: 10 },
        { page: 4, x: 10, y: 23, w: 38, h: 10 },
      ],
    },
    {
      id: 2,
      movement: "2악장",
      type: "리듬",
      memo: "셋잇단음표의 길이를 일정하게 유지.",
      status: "practice",
      regions: [{ page: 3, x: 23, y: 46, w: 47, h: 10 }],
    },
    {
      id: 3,
      movement: "2악장",
      type: "보잉",
      memo: "파트 내 활 방향 통일 확인.",
      status: "verify",
      regions: [{ page: 4, x: 42, y: 47, w: 45, h: 10 }],
    },
    {
      id: 4,
      movement: "2악장",
      type: "운지",
      memo: "포지션 이동 시 운지 정리 완료.",
      status: "resolved",
      regions: [{ page: 5, x: 20, y: 61, w: 55, h: 10 }],
    },
    {
      id: 5,
      movement: "1악장",
      type: "템포",
      memo: "빠른 패시지에서 속도가 빨라지지 않도록 주의.",
      status: "practice",
      regions: [{ page: 2, x: 15, y: 35, w: 65, h: 11 }],
    },
  ] satisfies LegacyIssue[]
).map((issue) => ({
  ...issue,
  regions: issue.regions.map(fromLegacyRegion),
}));

const Icon = ({ name, size = 18 }: { name: string; size?: number }) => {
  const paths: Record<string, React.ReactNode> = {
    home: (
      <>
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M5.5 10v10h13V10M9 20v-6h6v6" />
      </>
    ),
    scores: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 7h8M8 11h8M8 15h5" />
      </>
    ),
    tasks: (
      <>
        <path d="M9 5h11M9 12h11M9 19h11" />
        <path d="m3.5 5 1 1 2-2M3.5 12l1 1 2-2M3.5 19l1 1 2-2" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    back: <path d="m15 18-6-6 6-6" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    grid: (
      <>
        <rect x="4" y="4" width="6" height="6" />
        <rect x="14" y="4" width="6" height="6" />
        <rect x="4" y="14" width="6" height="6" />
        <rect x="14" y="14" width="6" height="6" />
      </>
    ),
    list: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <circle cx="4.5" cy="6" r=".5" />
        <circle cx="4.5" cy="12" r=".5" />
        <circle cx="4.5" cy="18" r=".5" />
      </>
    ),
    chevron: <path d="m9 18 6-6-6-6" />,
    down: <path d="m6 9 6 6 6-6" />,
    minus: <path d="M5 12h14" />,
    zoomIn: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4M10.5 7.5v6M7.5 10.5h6" />
      </>
    ),
    zoomOut: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4 4M7.5 10.5h6" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    ),
    focus: (
      <>
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
      </>
    ),
    panel: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M15 4v16" />
      </>
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="19" cy="12" r="1" />
      </>
    ),
    target: (
      <>
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    undo: (
      <>
        <path d="m9 7-5 5 5 5" />
        <path d="M20 17a8 8 0 0 0-11-5H4" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    upload: (
      <>
        <path d="M12 16V4m0 0L7 9m5-5 5 5" />
        <path d="M4 15v5h16v-5" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c.8-4.2 3.5-6.5 8-6.5s7.2 2.3 8 6.5" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.7 9a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.4 1.1-1.4 2.3M12 17h.01" />
      </>
    ),
    logout: (
      <>
        <path d="M10 5H5v14h5M14 8l4 4-4 4M9 12h9" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    file: (
      <>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  );
};

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="logo">
      <span className="logo-mark">
        <i />
        <i />
        <i />
      </span>
      {!compact && <span>ScoreMap</span>}
    </div>
  );
}

function ScoreArt({ page = 1, compact = false }: { page?: number; compact?: boolean }) {
  const rows = compact ? [30, 62] : [22, 41, 60, 79];
  return (
    <svg
      className="score-art"
      viewBox="0 0 700 920"
      preserveAspectRatio="none"
      role="img"
      aria-label={`악보 ${page}페이지`}
    >
      <rect width="700" height="920" fill="#fffefa" />
      {!compact && (
        <>
          <text
            x="350"
            y="62"
            textAnchor="middle"
            fontFamily="serif"
            fontWeight="600"
            fontSize="18"
          >
            SYMPHONY No. 5
          </text>
          <text x="350" y="86" textAnchor="middle" fontFamily="serif" fontSize="11">
            L. van Beethoven · Violin I
          </text>
          <text x="58" y="116" fontFamily="serif" fontStyle="italic" fontSize="14">
            {page === 1 ? "Allegro con brio" : page < 7 ? "Andante con moto" : "Scherzo"}
          </text>
        </>
      )}
      {rows.map((percent, row) => {
        const y = compact ? percent * 9.2 : 130 + row * 8.3;
        const notes = Array.from({ length: compact ? 15 : 24 }, (_, i) => {
          const seed = (i * 7 + row * 11 + page * 3) % 9;
          const x = 76 + i * (compact ? 37 : 23);
          const ny = y + 12 + (seed % 5) * 7;
          return (
            <g key={i}>
              <ellipse
                cx={x}
                cy={ny}
                rx="5.5"
                ry="4"
                transform={`rotate(-18 ${x} ${ny})`}
                fill="#202421"
              />
              <path d={`M${x + 5} ${ny}v-31`} stroke="#202421" strokeWidth="2" />
              {i % 4 === 2 && (
                <path
                  d={`M${x + 5} ${ny - 29} q12 4 17 -1`}
                  fill="none"
                  stroke="#202421"
                  strokeWidth="2"
                />
              )}
              {i % 6 === 0 && (
                <path
                  d={`M${x - 7} ${ny + 12} q12 8 25 0`}
                  fill="none"
                  stroke="#202421"
                  strokeWidth="1.3"
                />
              )}
            </g>
          );
        });
        return (
          <g key={row}>
            {[0, 1, 2, 3, 4].map((l) => (
              <line
                key={l}
                x1="57"
                x2="648"
                y1={y + l * 10}
                y2={y + l * 10}
                stroke="#343633"
                strokeWidth="1.2"
              />
            ))}
            <path
              d={`M64 ${y + 36}c-16-8 8-47 15-30 5 12-13 23-15 3-2-17 21-22 22-4 0 13-17 22-23 9`}
              fill="none"
              stroke="#222"
              strokeWidth="3"
            />
            <text x="34" y={y + 7} fontFamily="serif" fontSize="10">
              {(page - 1) * 42 + row * 11 + 1}
            </text>
            {notes}
            {[205, 355, 505, 648].map((x) => (
              <line key={x} x1={x} x2={x} y1={y} y2={y + 40} stroke="#343633" strokeWidth="1.2" />
            ))}
          </g>
        );
      })}
      {!compact && (
        <text x="350" y="890" textAnchor="middle" fontFamily="serif" fontSize="12">
          — {page} —
        </text>
      )}
    </svg>
  );
}

function Nav({
  view,
  setView,
  logout,
}: {
  view: View;
  setView: (view: View) => void;
  logout: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="nav">
      <Logo />
      <div className="nav-links">
        {(
          [
            ["home", "home", "홈"],
            ["scores", "scores", "내 악보"],
            ["tasks", "tasks", "연습 과제"],
          ] as const
        ).map(([id, icon, label]) => (
          <button key={id} className={view === id ? "active" : ""} onClick={() => setView(id)}>
            <Icon name={icon} />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <button className="nav-profile" onClick={() => setOpen(!open)}>
        <span>JK</span>
        <div>
          <b>김지우</b>
          <small>Violin I</small>
        </div>
        <Icon name="more" size={16} />
      </button>
      {open && (
        <div className="profile-menu">
          <button
            onClick={() => {
              setView("account");
              setOpen(false);
            }}
          >
            <Icon name="user" /> 내 정보
          </button>
          <button onClick={() => setOpen(false)}>
            <Icon name="help" /> 도움말
          </button>
          <button onClick={logout}>
            <Icon name="logout" /> 로그아웃
          </button>
        </div>
      )}
    </aside>
  );
}

function StatusPill({ status, onClick }: { status: Status; onClick?: () => void }) {
  return (
    <button className={`status-pill ${status}`} onClick={onClick}>
      <i />
      {statusMeta[status].label}
      {onClick && <Icon name="down" size={13} />}
    </button>
  );
}

function MiniScore({ page = 3 }: { page?: number }) {
  return (
    <div className="mini-score">
      <ScoreArt page={page} compact />
    </div>
  );
}

function Landing({ navigate }: { navigate: (view: PublicView) => void }) {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Logo />
        <nav>
          <a href="#features">서비스 소개</a>
          <button className="ghost" onClick={() => navigate("login")}>
            로그인
          </button>
          <button className="primary" onClick={() => navigate("signup")}>
            시작하기
          </button>
        </nav>
      </header>
      <main>
        <section className="hero">
          <p className="eyebrow">PRACTICE, MAPPED CLEARLY</p>
          <h1>
            악보는 그대로,
            <br />
            <span>연습 정보는 체계적으로.</span>
          </h1>
          <p>
            악보에서 어려운 부분을 선택하고,
            <br />
            다음 연습에서 해결할 문제를 관리하세요.
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={() => navigate("signup")}>
              무료로 시작하기 <Icon name="chevron" />
            </button>
            <a href="#how">사용 방법 보기</a>
          </div>
          <div className="product-preview">
            <div className="preview-head">
              <Logo compact />
              <span>Symphony No. 5</span>
              <small>L. van Beethoven · Violin I</small>
            </div>
            <div className="preview-body">
              <aside>
                {[1, 2, 3].map((p) => (
                  <MiniScore key={p} page={p} />
                ))}
              </aside>
              <div className="preview-score">
                <ScoreArt page={3} />
                <i className="preview-region one" />
                <i className="preview-region two" />
              </div>
              <div className="preview-tasks">
                <b>연습 과제</b>
                <small>2악장 · 3개 과제</small>
                {initialIssues.slice(0, 3).map((issue) => (
                  <div key={issue.id}>
                    <span>
                      #{String(issue.id).padStart(2, "0")} · {issue.type}
                    </span>
                    <p>{issue.memo}</p>
                    <StatusPill status={issue.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section className="feature-section" id="features">
          <div className="section-kicker">핵심 기능</div>
          <h2>
            악보를 바꾸지 않고,
            <br />
            연습 방식만 더 명확하게.
          </h2>
          <div className="feature-grid">
            <article>
              <span>01</span>
              <Icon name="target" size={26} />
              <h3>악보 영역 직접 선택</h3>
              <p>
                어려운 마디를 드래그해 바로 과제로 만들고, 여러 페이지의 이어지는 구간도 하나로
                연결하세요.
              </p>
            </article>
            <article>
              <span>02</span>
              <Icon name="eye" size={26} />
              <h3>원본 악보와 메모 분리</h3>
              <p>악보 파일은 깨끗하게 유지하고, 필요할 때만 연습 기록을 겹쳐 확인할 수 있어요.</p>
            </article>
            <article>
              <span>03</span>
              <Icon name="tasks" size={26} />
              <h3>연습 문제 관리</h3>
              <p>연습 필요, 재확인 필요, 확인 완료 상태로 다음 연습에서 할 일을 놓치지 마세요.</p>
            </article>
          </div>
        </section>
        <section className="how-section" id="how">
          <div>
            <p className="section-kicker">사용 방법</p>
            <h2>
              악보를 올리면,
              <br />
              연습 준비가 시작됩니다.
            </h2>
          </div>
          <ol>
            <li>
              <span>1</span>
              <div>
                <b>PDF 악보를 등록하세요</b>
                <p>작품명과 파트를 입력하고 악장을 간단히 나눠요.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <b>연습할 구간을 선택하세요</b>
                <p>악보 위에서 어려운 부분을 드래그하고 메모를 남겨요.</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <b>해결 상태를 관리하세요</b>
                <p>다음 연습에서 확인하고 해결 여부를 업데이트해요.</p>
              </div>
            </li>
          </ol>
        </section>
        <section className="landing-cta">
          <Logo compact />
          <h2>다음 연습을 더 분명하게 준비하세요.</h2>
          <p>첫 PDF 악보를 등록하고 ScoreMap을 시작해 보세요.</p>
          <button className="primary" onClick={() => navigate("signup")}>
            ScoreMap 시작하기 <Icon name="chevron" />
          </button>
        </section>
      </main>
      <footer className="landing-footer">
        <Logo />
        <p>악보 위의 문제를 기록하고, 다음 연습을 준비하는 공간.</p>
        <div>
          <a href="#">이용약관</a>
          <a href="#">개인정보처리방침</a>
          <a href="#">문의</a>
        </div>
        <small>© 2025 ScoreMap</small>
      </footer>
    </div>
  );
}

function AuthPage({
  mode,
  navigate,
  complete,
}: {
  mode: "login" | "signup";
  navigate: (view: PublicView) => void;
  complete: (newUser: boolean) => void;
}) {
  const signup = mode === "signup";
  const [show, setShow] = useState(false);
  const [values, setValues] = useState({ name: "", id: "", password: "", confirm: "" });
  const [submitted, setSubmitted] = useState(false);
  const authRequest = useRef(0);
  useEffect(
    () => () => {
      authRequest.current += 1;
    },
    [],
  );
  const invalid =
    submitted &&
    (!values.id ||
      values.password.length < 6 ||
      (signup && (!values.name || values.confirm !== values.password)));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (
      !values.id ||
      values.password.length < 6 ||
      (signup && (!values.name || values.confirm !== values.password))
    )
      return;
    try {
      const request = ++authRequest.current;
      if (signup) await scoreMapApi.signup(values);
      else await scoreMapApi.login(values);
      if (request === authRequest.current) complete(signup);
    } catch {
      // The visible error state below intentionally mirrors a future Django 401 response.
    }
  };
  return (
    <div className="auth-shell">
      <button className="auth-logo" onClick={() => navigate("landing")}>
        <Logo />
      </button>
      <div className="auth-card">
        <p className="eyebrow">{signup ? "CREATE ACCOUNT" : "WELCOME BACK"}</p>
        <h1>{signup ? "ScoreMap 시작하기" : "다시 만나서 반가워요."}</h1>
        <p>
          {signup
            ? "첫 악보부터 연습 기록을 체계적으로 관리하세요."
            : "연습하던 악보와 과제를 이어서 확인하세요."}
        </p>
        <form onSubmit={submit}>
          {signup && (
            <label>
              <span>이름 또는 닉네임</span>
              <input
                value={values.name}
                onChange={(e) => setValues({ ...values, name: e.target.value })}
                placeholder="어떻게 불러드릴까요?"
              />
              {submitted && !values.name && <small>이름 또는 닉네임을 입력해 주세요.</small>}
            </label>
          )}
          <label>
            <span>아이디</span>
            <input
              value={values.id}
              onChange={(e) => setValues({ ...values, id: e.target.value })}
              placeholder="아이디를 입력하세요"
            />
            {submitted && !values.id && <small>아이디를 입력해 주세요.</small>}
          </label>
          <label>
            <span>비밀번호</span>
            <div className="password-field">
              <input
                type={show ? "text" : "password"}
                value={values.password}
                onChange={(e) => setValues({ ...values, password: e.target.value })}
                placeholder="6자 이상 입력하세요"
              />
              <button type="button" onClick={() => setShow(!show)}>
                <Icon name="eye" />
              </button>
            </div>
            {submitted && values.password.length < 6 && (
              <small>비밀번호는 6자 이상이어야 합니다.</small>
            )}
          </label>
          {signup && (
            <label>
              <span>비밀번호 확인</span>
              <input
                type={show ? "text" : "password"}
                value={values.confirm}
                onChange={(e) => setValues({ ...values, confirm: e.target.value })}
                placeholder="비밀번호를 다시 입력하세요"
              />
              {submitted && values.confirm !== values.password && (
                <small>비밀번호가 일치하지 않습니다.</small>
              )}
            </label>
          )}
          {!signup && submitted && values.id === "error" && (
            <div className="form-error">
              <Icon name="info" /> 아이디 또는 비밀번호를 확인해 주세요.
            </div>
          )}
          <button className="primary auth-submit">{signup ? "회원가입" : "로그인"}</button>
        </form>
        <p className="auth-switch">
          {signup ? "이미 계정이 있나요?" : "아직 계정이 없나요?"}
          <button onClick={() => navigate(signup ? "login" : "signup")}>
            {signup ? "로그인" : "회원가입"}
          </button>
        </p>
      </div>
      <p className="auth-note">
        현재는 프론트엔드 프로토타입이며 입력 정보는 서버로 전송되지 않습니다.
      </p>
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="empty-state">
      <div className="empty-visual">
        <Icon name="file" size={30} />
        <span>
          <Icon name="plus" />
        </span>
      </div>
      <p className="eyebrow">YOUR FIRST SCORE</p>
      <h2>첫 악보를 등록해 보세요.</h2>
      <p>
        PDF 악보를 추가하면 어려운 구간을 선택하고
        <br />
        연습 과제로 관리할 수 있어요.
      </p>
      <button className="primary" onClick={onAdd}>
        <Icon name="upload" /> PDF 악보 등록
      </button>
      <small>PDF 파일 · 최대 50MB</small>
    </div>
  );
}

function Home({
  issues,
  openIssue,
  setView,
  hasScores,
  onAdd,
}: {
  issues: Issue[];
  openIssue: (issue: Issue) => void;
  setView: (v: View) => void;
  hasScores: boolean;
  onAdd: () => void;
}) {
  const counts = (s: Status) =>
    issues.filter((i) => i.status === s).length + (s === "practice" ? 4 : s === "verify" ? 2 : 11);
  return (
    <PageShell>
      <header className="page-header">
        <div>
          <p className="eyebrow">2025년 4월 24일, 목요일</p>
          <h1>다음 연습을 준비하세요.</h1>
          <p>해결이 필요한 구간부터 바로 연습을 시작할 수 있어요.</p>
        </div>
        <button className="primary" onClick={onAdd}>
          <Icon name="plus" /> PDF 악보 추가
        </button>
      </header>
      {!hasScores ? (
        <EmptyState onAdd={onAdd} />
      ) : (
        <>
          <div className="rehearsal-bar">
            <span className="calendar-box">
              <Icon name="calendar" />
            </span>
            <div>
              <small>다음 합주</small>
              <b>4월 27일 일요일 · 14:00</b>
            </div>
            <span>정기연주회 전체 합주</span>
            <button>
              일정 보기 <Icon name="chevron" size={14} />
            </button>
          </div>
          <section className="summary-row">
            {(["practice", "verify", "resolved"] as Status[]).map((s) => (
              <div key={s}>
                <span style={{ background: statusMeta[s].color }} />
                <small>{statusMeta[s].label}</small>
                <strong>{counts(s)}</strong>
                <em>개의 과제</em>
              </div>
            ))}
          </section>
          <section className="section">
            <div className="section-title">
              <div>
                <h2>다음 개인 연습</h2>
                <p>여러 악보에서 우선 해결할 과제를 모았어요.</p>
              </div>
              <button className="text-btn" onClick={() => setView("tasks")}>
                전체 과제 보기 <Icon name="chevron" size={14} />
              </button>
            </div>
            <div className="practice-list">
              {issues
                .filter((i) => i.status === "practice")
                .slice(0, 3)
                .map((issue) => (
                  <button className="practice-item" key={issue.id} onClick={() => openIssue(issue)}>
                    <MiniScore page={issue.regions[0].page} />
                    <div className="practice-copy">
                      <div>
                        <b>Beethoven · Symphony No. 5</b>
                        <span>
                          {issue.movement} · Violin I · p.
                          {issue.regions.map((r) => r.page).join(", ")}
                        </span>
                      </div>
                      <strong>{issue.type}</strong>
                      <p>{issue.memo}</p>
                    </div>
                    <StatusPill status={issue.status} />
                    <span className="open-link">
                      악보에서 보기 <Icon name="chevron" size={14} />
                    </span>
                  </button>
                ))}
            </div>
          </section>
          <section className="recent-section">
            <div className="section-title">
              <div>
                <h2>최근 사용한 악보</h2>
                <p>마지막으로 본 페이지에서 이어서 시작하세요.</p>
              </div>
              <button className="text-btn" onClick={() => setView("scores")}>
                내 악보 전체 <Icon name="chevron" size={14} />
              </button>
            </div>
            <div className="recent-grid">
              <RecentCard
                title="Symphony No. 5"
                composer="L. van Beethoven"
                page={4}
                issues={5}
                onClick={() => openIssue(issues[0])}
              />
              <RecentCard
                title="The Marriage of Figaro"
                composer="W. A. Mozart"
                page={7}
                issues={3}
                onClick={() => openIssue(issues[0])}
              />
              <RecentCard
                title="Symphony No. 9"
                composer="A. Dvořák"
                page={2}
                issues={2}
                onClick={() => openIssue(issues[0])}
              />
            </div>
          </section>
        </>
      )}
    </PageShell>
  );
}

function RecentCard({
  title,
  composer,
  page,
  issues,
  onClick,
}: {
  title: string;
  composer: string;
  page: number;
  issues: number;
  onClick: () => void;
}) {
  return (
    <button className="recent-card" onClick={onClick}>
      <MiniScore page={page} />
      <div>
        <small>Violin I</small>
        <b>{title}</b>
        <span>{composer}</span>
        <p>
          <i />
          {issues}개 미해결 · p.{page}에서 계속
        </p>
      </div>
    </button>
  );
}

function PageShell({ children }: { children: React.ReactNode }) {
  return <main className="page-content">{children}</main>;
}

function Library({
  openWorkspace,
  hasScores,
  onAdd,
  localScore,
  openLocalScore,
  showDemo,
}: {
  openWorkspace: () => void;
  hasScores: boolean;
  onAdd: () => void;
  localScore: LocalScore | null;
  openLocalScore: () => void;
  showDemo: boolean;
}) {
  const [grid, setGrid] = useState(true);
  const scores = [
    ["Symphony No. 5", "L. van Beethoven", 10, 5, 4],
    ["The Marriage of Figaro Overture", "W. A. Mozart", 12, 3, 7],
    ["Symphony No. 9", "A. Dvořák", 16, 2, 2],
  ] as const;
  return (
    <PageShell>
      <header className="page-header compact">
        <div>
          <p className="eyebrow">LIBRARY</p>
          <h1>내 악보</h1>
          <p>등록한 악보와 연습 과제를 한 곳에서 관리하세요.</p>
        </div>
        <button className="primary" onClick={onAdd}>
          <Icon name="plus" /> PDF 악보 추가
        </button>
      </header>
      {!hasScores ? (
        <EmptyState onAdd={onAdd} />
      ) : (
        <>
          <div className="library-tools">
            <label>
              <Icon name="search" />
              <input placeholder="작품명, 작곡가 검색" />
            </label>
            <button>
              최근 열람순 <Icon name="down" size={14} />
            </button>
            <div className="view-toggle">
              <button className={grid ? "active" : ""} onClick={() => setGrid(true)}>
                <Icon name="grid" />
              </button>
              <button className={!grid ? "active" : ""} onClick={() => setGrid(false)}>
                <Icon name="list" />
              </button>
            </div>
          </div>
          <div className={grid ? "score-grid" : "score-grid list"}>
            {localScore && (
              <button className="score-card" onClick={openLocalScore}>
                <div className="cover">
                  <LocalScoreCover file={localScore.file} />
                  <span>현재 탭에서만 사용 가능</span>
                </div>
                <div className="score-info">
                  <small>실제 PDF</small>
                  <h3>{localScore.title}</h3>
                  <p>{localScore.file.name}</p>
                  <div>
                    <span>{localScore.pages} pages</span>
                  </div>
                </div>
              </button>
            )}
            {showDemo &&
              scores.map(([title, composer, pages, issues, page], i) => (
                <button className="score-card" key={title} onClick={openWorkspace}>
                  <div className="cover">
                    <ScoreArt page={page} />
                    <span>{issues}개 미해결</span>
                  </div>
                  <div className="score-info">
                    <small>VIOLIN I</small>
                    <h3>{title}</h3>
                    <p>{composer}</p>
                    <div>
                      <span>{pages} pages</span>
                      <span>{i === 0 ? "3" : "1"} movements</span>
                      <b>최근 열람 {i + 1}일 전</b>
                    </div>
                  </div>
                </button>
              ))}
          </div>
        </>
      )}
    </PageShell>
  );
}

function LocalScoreCover({ file }: { file: File }) {
  const state = usePdfDocument(file);
  if (state.status === "loading") return <div>PDF를 불러오는 중입니다.</div>;
  if (state.status === "error") return <div role="alert">{state.message}</div>;
  return (
    <PdfThumbnail
      document={state.document}
      region={{ page: 1, x: 0, y: 0, width: 1, height: 1 }}
      width={220}
      height={300}
      label="실제 PDF 첫 페이지"
    />
  );
}

function Tasks({
  issues,
  openIssue,
  changeStatus,
}: {
  issues: Issue[];
  openIssue: (i: Issue) => void;
  changeStatus: (id: number) => void;
}) {
  const [filter, setFilter] = useState("전체 상태");
  const filtered =
    filter === "전체 상태" ? issues : issues.filter((i) => statusMeta[i.status].label === filter);
  return (
    <PageShell>
      <header className="page-header compact">
        <div>
          <p className="eyebrow">PRACTICE TASKS</p>
          <h1>연습 과제</h1>
          <p>모든 악보에 기록한 문제를 상태별로 확인하세요.</p>
        </div>
      </header>
      <div className="task-filters">
        {["전체 작품", "전체 악장", "전체 유형", "전체 상태", "전체 출처"].map((f, idx) => (
          <button
            key={f}
            onClick={() =>
              idx === 3 && setFilter(filter === "전체 상태" ? "연습 필요" : "전체 상태")
            }
          >
            {idx === 3 ? filter : f}
            <Icon name="down" size={14} />
          </button>
        ))}
      </div>
      <div className="all-tasks">
        <div className="all-tasks-head">
          <span>악보 구간</span>
          <span>과제 정보</span>
          <span>페이지</span>
          <span>상태</span>
          <span />
        </div>
        {filtered.map((issue) => (
          <div className="all-task-row" key={issue.id}>
            <MiniScore page={issue.regions[0].page} />
            <div>
              <small>Beethoven · Symphony No. 5 / {issue.movement}</small>
              <b>{issue.type}</b>
              <p>{issue.memo}</p>
            </div>
            <span>
              p.{issue.regions.map((r) => r.page).join(", ")}
              <small>{issue.regions.length}개 영역</small>
            </span>
            <StatusPill status={issue.status} onClick={() => changeStatus(issue.id)} />
            <button className="text-btn" onClick={() => openIssue(issue)}>
              악보에서 보기 <Icon name="chevron" size={14} />
            </button>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="task-empty">
            <Icon name="check" size={28} />
            <b>
              {issues.length ? "미해결 과제를 모두 해결했어요." : "아직 등록된 연습 과제가 없어요."}
            </b>
            <p>
              {issues.length
                ? "필요하면 완료된 과제를 다시 확인할 수 있어요."
                : "악보에서 어려운 구간을 선택하면 과제가 여기에 모입니다."}
            </p>
          </div>
        )}
      </div>
    </PageShell>
  );
}

function Account({ replayTutorial, logout }: { replayTutorial: () => void; logout: () => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <PageShell>
      <header className="page-header compact">
        <div>
          <p className="eyebrow">ACCOUNT</p>
          <h1>내 정보</h1>
          <p>프로필과 ScoreMap 사용 환경을 관리하세요.</p>
        </div>
      </header>
      <div className="account-layout">
        <section className="account-card profile-card">
          <div className="profile-avatar">JK</div>
          <div>
            <h2>김지우</h2>
            <p>@jiwoo · Violin I</p>
          </div>
          <button onClick={() => setEditing(!editing)}>{editing ? "완료" : "프로필 수정"}</button>
          <div className="account-fields">
            <label>
              <span>이름 또는 닉네임</span>
              <input disabled={!editing} defaultValue="김지우" />
            </label>
            <label>
              <span>아이디</span>
              <input disabled defaultValue="jiwoo" />
            </label>
            <label>
              <span>연주 악기</span>
              <input disabled={!editing} defaultValue="바이올린" />
            </label>
            <label>
              <span>소속 단체</span>
              <input disabled={!editing} placeholder="선택 사항" />
            </label>
          </div>
        </section>
        <section className="settings-card">
          <h2>사용 설정</h2>
          <div className="setting-row">
            <div>
              <b>기본 악보 보기 모드</b>
              <p>악보를 열 때 처음 표시할 정보를 선택합니다.</p>
            </div>
            <select defaultValue="unresolved">
              <option value="unresolved">미해결 과제</option>
              <option value="clean">원본 악보</option>
              <option value="all">전체 과제</option>
            </select>
          </div>
          <button className="setting-row" onClick={replayTutorial}>
            <div>
              <b>튜토리얼 다시 보기</b>
              <p>핵심 기능 안내를 처음부터 다시 확인합니다.</p>
            </div>
            <Icon name="chevron" />
          </button>
          <button className="setting-row">
            <div>
              <b>비밀번호 변경</b>
              <p>새 비밀번호를 설정합니다.</p>
            </div>
            <Icon name="chevron" />
          </button>
          <button className="setting-row danger" onClick={logout}>
            <div>
              <b>로그아웃</b>
              <p>현재 기기에서 안전하게 로그아웃합니다.</p>
            </div>
            <Icon name="logout" />
          </button>
        </section>
      </div>
    </PageShell>
  );
}

function Tutorial({ step, next, skip }: { step: number; next: () => void; skip: () => void }) {
  const steps = [
    ["첫 악보를 등록해 보세요", "PDF 악보를 추가하면 연습할 구간을 기록할 수 있어요."],
    ["악보 영역을 선택하세요", "구간 기록을 누르고 어려운 부분을 드래그하세요."],
    ["이어지는 영역을 추가하세요", "다른 페이지의 구간도 하나의 과제로 연결할 수 있어요."],
    ["상태를 바꿔 보세요", "연습 필요부터 확인 완료까지 진행 상황을 관리하세요."],
    ["원본 악보로 전환하세요", "메모와 표시를 숨기고 깨끗한 악보를 볼 수 있어요."],
  ];
  return (
    <div className="tutorial-card">
      <div className="tutorial-progress">
        {steps.map((_, i) => (
          <i key={i} className={i <= step ? "active" : ""} />
        ))}
      </div>
      <small>
        {step + 1} / {steps.length}
      </small>
      <h3>{steps[step][0]}</h3>
      <p>{steps[step][1]}</p>
      <div>
        <button onClick={skip}>건너뛰기</button>
        <button className="primary" onClick={next}>
          {step === steps.length - 1 ? "완료" : "다음"}
          <Icon name="chevron" />
        </button>
      </div>
    </div>
  );
}

function UploadModal({
  close,
  uploaded,
}: {
  close: () => void;
  uploaded: (data: LocalScore) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [composer, setComposer] = useState("");
  const [part, setPart] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pages, setPages] = useState(0);
  const requestId = useRef(0);
  const inspection = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      requestId.current += 1;
      inspection.current?.abort();
    },
    [],
  );
  const choose = async (selected?: File) => {
    if (!selected) return;
    const request = ++requestId.current;
    inspection.current?.abort();
    const controller = new AbortController();
    inspection.current = controller;
    setLoading(true);
    setError("");
    setFile(null);
    setPages(0);
    try {
      if (selected.size > 50 * 1024 * 1024) throw new Error("FILE_TOO_LARGE");
      const metadata = await scoreMapApi.analyzePdf(selected, controller.signal);
      if (request !== requestId.current) return;
      setFile(selected);
      setPages(metadata.pages);
      setTitle(metadata.name.replace(/\.pdf$/i, ""));
    } catch (reason) {
      if (request !== requestId.current) return;
      setError(
        reason instanceof Error && reason.message === "FILE_TOO_LARGE"
          ? "PDF 파일은 최대 50MB까지 선택할 수 있습니다."
          : pdfErrorMessage(reason),
      );
      setFile(null);
      setPages(0);
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <div className="modal upload-modal">
        <header>
          <div>
            <p className="eyebrow">ADD SCORE</p>
            <h2>PDF 악보 등록</h2>
          </div>
          <button onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        <button
          className={`drop-zone ${dragging ? "dragging" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            choose(e.dataTransfer.files[0]);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            onChange={(e) => choose(e.target.files?.[0])}
          />
          {loading ? (
            <>
              <span className="upload-spinner" />
              <b>PDF를 불러오는 중이에요</b>
              <span>파일 정보와 페이지 수를 확인하고 있습니다.</span>
            </>
          ) : file ? (
            <>
              <Icon name="file" size={30} />
              <b>{file.name}</b>
              <span>
                {(file.size / 1024 / 1024).toFixed(1)}MB · {pages}페이지
              </span>
              <small>다른 파일 선택</small>
            </>
          ) : (
            <>
              <span className="upload-circle">
                <Icon name="upload" />
              </span>
              <b>PDF 파일을 끌어다 놓으세요</b>
              <span>또는 클릭하여 파일 선택 · 최대 50MB</span>
            </>
          )}
        </button>
        {error && (
          <div className="form-error" role="alert">
            <Icon name="info" /> {error}
          </div>
        )}
        <div className="upload-fields">
          <label>
            <span>
              작품명 <em>필수</em>
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="작품명을 입력하세요"
            />
          </label>
          <label>
            <span>
              작곡가 <small>선택</small>
            </span>
            <input
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              placeholder="예: L. van Beethoven"
            />
          </label>
          <label>
            <span>
              악기 파트 <small>선택</small>
            </span>
            <input
              value={part}
              onChange={(e) => setPart(e.target.value)}
              placeholder="예: Violin I"
            />
          </label>
        </div>
        <footer>
          <button onClick={close}>취소</button>
          <button
            className="primary"
            disabled={!file || !title.trim() || loading}
            onClick={() => file && uploaded({ file, title, pages })}
          >
            등록하기
          </button>
        </footer>
      </div>
    </div>
  );
}

function MovementModal({
  pages,
  close,
  openScore,
}: {
  pages: number;
  close: () => void;
  openScore: () => void;
}) {
  const [movements, setMovements] = useState<Movement[]>([
    { id: 1, name: "1악장", start: 1, end: Math.min(3, pages) },
  ]);
  const [saved, setSaved] = useState(false);
  const valid = movements.every((m) => m.start >= 1 && m.end <= pages && m.start <= m.end);
  return (
    <div className="modal-backdrop">
      <div className="modal movement-modal">
        <header>
          <div>
            <p className="eyebrow">MOVEMENTS</p>
            <h2>악장 설정</h2>
            <p>PDF를 나누지 않고 페이지 범위만 관리합니다. 범위는 서로 겹쳐도 괜찮아요.</p>
          </div>
          <button onClick={close}>
            <Icon name="close" />
          </button>
        </header>
        <div className="movement-labels">
          <span>악장 이름</span>
          <span>시작 페이지</span>
          <span>종료 페이지</span>
          <span />
        </div>
        <div className="movement-rows">
          {movements.map((m, i) => (
            <div key={m.id}>
              <input
                value={m.name}
                onChange={(e) =>
                  setMovements((v) =>
                    v.map((x) => (x.id === m.id ? { ...x, name: e.target.value } : x)),
                  )
                }
              />
              <label>
                <input
                  type="number"
                  min="1"
                  max={pages}
                  value={m.start}
                  onChange={(e) =>
                    setMovements((v) =>
                      v.map((x) => (x.id === m.id ? { ...x, start: Number(e.target.value) } : x)),
                    )
                  }
                />
                <span>페이지</span>
              </label>
              <label>
                <input
                  type="number"
                  min="1"
                  max={pages}
                  value={m.end}
                  onChange={(e) =>
                    setMovements((v) =>
                      v.map((x) => (x.id === m.id ? { ...x, end: Number(e.target.value) } : x)),
                    )
                  }
                />
                <span>페이지</span>
              </label>
              <button
                aria-label={`${i + 1}악장 삭제`}
                onClick={() =>
                  window.confirm("연결된 과제는 삭제되지 않습니다. 이 악장 설정을 삭제할까요?") &&
                  setMovements((v) => v.filter((x) => x.id !== m.id))
                }
              >
                <Icon name="trash" />
              </button>
            </div>
          ))}
        </div>
        {!valid && (
          <div className="form-error">
            <Icon name="info" /> 페이지 범위는 1~{pages} 안에서 시작 페이지가 종료 페이지보다 앞서야
            합니다.
          </div>
        )}
        {saved && (
          <div className="save-success">
            <Icon name="check" /> 악장 설정을 저장했습니다.
          </div>
        )}
        <button
          className="add-movement"
          onClick={() =>
            setMovements((v) => [
              ...v,
              { id: Date.now(), name: `${v.length + 1}악장`, start: 1, end: pages },
            ])
          }
        >
          <Icon name="plus" /> 악장 추가
        </button>
        <footer>
          <button onClick={openScore}>건너뛰기</button>
          <button className="primary" disabled={!valid} onClick={() => setSaved(true)}>
            설정 저장
          </button>
          <button className="primary" onClick={openScore}>
            악보 열기
          </button>
        </footer>
      </div>
    </div>
  );
}

function PdfWorkspace({
  score,
  issues,
  setIssues,
  exit,
  editMovements,
}: {
  score: LocalScore;
  issues: Issue[];
  setIssues: React.Dispatch<React.SetStateAction<Issue[]>>;
  exit: () => void;
  editMovements: () => void;
}) {
  const state = usePdfDocument(score.file);
  if (state.status === "loading")
    return <div className="pdf-workspace-message">PDF를 불러오는 중입니다.</div>;
  if (state.status === "error")
    return (
      <div className="pdf-workspace-message" role="alert">
        {state.message} <button onClick={exit}>돌아가기</button>
      </div>
    );
  return (
    <Workspace
      issues={issues}
      setIssues={setIssues}
      exit={exit}
      editMovements={editMovements}
      pdf={{ document: state.document, title: score.title }}
    />
  );
}

function DeferredPdfPage({ document, page }: { document: PDFDocumentProxy; page: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: "200px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="pdf-thumbnail">
      {visible && <PdfPageCanvas document={document} pageNumber={page} />}
    </div>
  );
}

export function Workspace({
  issues,
  setIssues,
  initialIssue,
  exit,
  editMovements,
  pdf,
}: {
  issues: Issue[];
  setIssues: React.Dispatch<React.SetStateAction<Issue[]>>;
  initialIssue?: Issue;
  exit: () => void;
  editMovements: () => void;
  pdf?: { document: PDFDocumentProxy; title: string };
}) {
  const totalPages = pdf?.document.numPages ?? 10;
  const [page, setPage] = useState(initialIssue?.regions[0].page || (pdf ? 1 : 3));
  const [movement, setMovement] = useState(initialIssue?.movement || (pdf ? "전체 악보" : "2악장"));
  const [zoom, setZoom] = useState(pdf ? 100 : 82);
  const [recording, setRecording] = useState(false);
  const [viewMode, setViewMode] = useState<"unresolved" | "clean" | "all">("unresolved");
  const [selected, setSelected] = useState<number | null>(initialIssue?.id || (pdf ? null : 1));
  const [connecting, setConnecting] = useState<number | null>(null);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftOpen, setLeftOpen] = useState(true);
  const [focus, setFocus] = useState(false);
  const [ready, setReady] = useState<PdfReady | null>(null);
  const pdfPageRef = useRef<PdfPageHandle>(null);
  const [drag, setDrag] = useState<{
    x: number;
    y: number;
    cx: number;
    cy: number;
    page: number;
    request?: symbol;
  } | null>(null);
  const [connectionError, setConnectionError] = useState("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<HTMLElement>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const drafts = issues.filter((i) => i.draft);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!pdf || !viewer) return;
    const update = () => {
      const style = window.getComputedStyle(viewer);
      setFitWidth(
        Math.max(
          0,
          viewer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        ),
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(viewer);
    update();
    return () => observer.disconnect();
  }, [pdf?.document, focus]);

  useEffect(() => {
    setDrag(null);
  }, [page, zoom, focus, pdf?.document, fitWidth]);

  useEffect(() => {
    if (connecting !== null && !issues.some((issue) => issue.id === connecting && issue.draft)) {
      setConnecting(null);
      setConnectionError("연결할 작성 중 과제가 없습니다. 과제를 다시 선택해 주세요.");
    }
  }, [issues, connecting]);

  const visibleIssues = useMemo(
    () =>
      issues.filter((i) => {
        if (movement !== "전체 악보" && i.movement !== movement) return false;
        if (viewMode === "clean") return false;
        if (viewMode === "unresolved" && i.status === "resolved") return false;
        return true;
      }),
    [issues, movement, viewMode],
  );

  const point = (e: React.PointerEvent) => {
    const element = pdf ? pdfPageRef.current?.getReady()?.element : canvasRef.current;
    return element ? pointInPage(e.clientX, e.clientY, element.getBoundingClientRect()) : null;
  };
  const currentReady = () => {
    const current = pdfPageRef.current?.getReady();
    return current?.document === pdf?.document && current?.pageNumber === page ? current : null;
  };
  const endRecording = () => {
    setConnecting(null);
    setConnectionError("");
    setDrag(null);
    setRecording(false);
  };
  const startDrag = (e: React.PointerEvent) => {
    const current = currentReady();
    if (!recording || (pdf && !current)) return;
    const p = point(e);
    if (!p) return;
    setDrag({ x: p.x, y: p.y, cx: p.x, cy: p.y, page, request: current?.request });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: React.PointerEvent) => {
    if (!drag) return;
    if (pdf && currentReady()?.request !== drag.request) {
      setDrag(null);
      return;
    }
    const p = point(e);
    if (!p) {
      setDrag(null);
      return;
    }
    setDrag((d) => d && { ...d, cx: p.x, cy: p.y });
  };
  const endDrag = () => {
    if (!drag) return;
    setDrag(null);
    if (
      !recording ||
      drag.page !== page ||
      (pdf && (!currentReady() || currentReady()?.request !== drag.request))
    )
      return;
    const region = regionFromPoints(drag.page, drag, { x: drag.cx, y: drag.cy });
    if (region.width < 0.03 || region.height < 0.02 || !isValidRegion(region)) return;
    if (connecting) {
      if (!issues.some((issue) => issue.id === connecting && issue.draft)) {
        setConnecting(null);
        setConnectionError("연결할 작성 중 과제가 없습니다. 과제를 다시 선택해 주세요.");
        return;
      }
      setIssues((prev) =>
        prev.map((i) =>
          i.id === connecting && i.draft ? { ...i, regions: [...i.regions, region] } : i,
        ),
      );
      setSelected(connecting);
      setConnecting(null);
    } else {
      const id = Math.max(...issues.map((i) => i.id), 0) + 1;
      setIssues((prev) => [
        ...prev,
        {
          id,
          movement: pdf ? null : movement,
          type: "미분류",
          memo: "",
          status: "practice",
          regions: [region],
          draft: true,
        },
      ]);
      setSelected(id);
    }
  };
  const updateIssue = (id: number, patch: Partial<Issue>) =>
    setIssues((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const removeIssue = (id: number) => {
    if (connecting === id) setConnecting(null);
    if (selected === id) setSelected(null);
    setIssues((prev) => prev.filter((i) => i.id !== id));
  };
  const changeStatus = (id: number) =>
    setIssues((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              status:
                i.status === "practice"
                  ? "verify"
                  : i.status === "verify"
                    ? "resolved"
                    : "practice",
            }
          : i,
      ),
    );
  const saveDrafts = () => {
    setIssues((prev) => prev.map((i) => ({ ...i, draft: false })));
    endRecording();
  };

  if (focus)
    return (
      <div className="focus-mode">
        <div className="focus-top">
          <Logo />
          <span>
            p.{page} / {totalPages}
          </span>
          <button onClick={() => setFocus(false)}>
            <Icon name="close" /> 집중 모드 종료
          </button>
        </div>
        <div className="focus-page">
          {pdf ? (
            <PdfPageCanvas document={pdf.document} pageNumber={page} />
          ) : (
            <ScoreArt page={page} />
          )}
        </div>
        <div className="focus-nav">
          <button onClick={() => setPage(Math.max(1, page - 1))}>
            <Icon name="back" />
          </button>
          <b>{page}</b>
          <button onClick={() => setPage(Math.min(totalPages, page + 1))}>
            <Icon name="chevron" />
          </button>
        </div>
      </div>
    );

  return (
    <div className="workspace">
      <header className="workspace-header">
        <button
          className="icon-button"
          onClick={() => {
            if (
              drafts.length &&
              !window.confirm("저장하지 않은 과제가 있습니다. 저장하지 않고 나갈까요?")
            )
              return;
            if (drafts.length) setIssues((previous) => previous.filter((issue) => !issue.draft));
            exit();
          }}
        >
          <Icon name="back" />
        </button>
        <Logo />
        <span className="head-divider" />
        <div className="document-name">
          <b>{pdf ? pdf.title : "Symphony No. 5"}</b>
          <span>
            {pdf
              ? "실제 PDF · 새로고침하면 파일과 과제가 사라집니다"
              : "L. van Beethoven · Violin I"}
          </span>
        </div>
        <div className="workspace-actions">
          {pdf ? (
            <span className="pdf-movement-notice">악장 설정은 아직 지원하지 않습니다.</span>
          ) : (
            <button onClick={editMovements}>악장 설정</button>
          )}
          <button className="icon-button">
            <Icon name="more" />
          </button>
        </div>
      </header>
      <div className="movement-bar">
        <div className="movement-tabs">
          {(pdf ? ["전체 악보"] : ["전체 악보", "1악장", "2악장", "3악장"]).map((m) => (
            <button
              key={m}
              className={movement === m ? "active" : ""}
              onClick={() => setMovement(m)}
            >
              {m}
              {m !== "전체 악보" && (
                <span>
                  {issues.filter((i) => i.movement === m && i.status !== "resolved").length}
                </span>
              )}
            </button>
          ))}
          {!pdf && (
            <button>
              <Icon name="plus" size={15} /> 악장
            </button>
          )}
        </div>
        <div className="movement-actions">
          <button onClick={() => setLeftOpen(!leftOpen)} className={!leftOpen ? "muted" : ""}>
            <Icon name="panel" />
          </button>
          <button onClick={() => setRightOpen(!rightOpen)} className={!rightOpen ? "muted" : ""}>
            <Icon name="panel" />
          </button>
        </div>
      </div>
      <div className="viewer-toolbar">
        <div className="mode-switch">
          <button className={!recording ? "active" : ""} onClick={endRecording}>
            <Icon name="eye" /> 열람
          </button>
          <button className={recording ? "active record" : ""} onClick={() => setRecording(true)}>
            <Icon name="target" /> 구간 기록
          </button>
        </div>
        <span className="tool-divider" />
        <button onClick={() => setPage(Math.max(1, page - 1))}>
          <Icon name="back" />
        </button>
        <span className="page-input">{page}</span>
        <span className="page-total">/ {totalPages}</span>
        <button onClick={() => setPage(Math.min(totalPages, page + 1))}>
          <Icon name="chevron" />
        </button>
        <span className="tool-divider" />
        <button onClick={() => setZoom(Math.max(50, zoom - 10))}>
          <Icon name="zoomOut" />
        </button>
        <span className="zoom-label">{zoom}%</span>
        <button onClick={() => setZoom(Math.min(pdf ? 250 : 130, zoom + 10))}>
          <Icon name="zoomIn" />
        </button>
        <span className="tool-spacer" />
        <div className="view-dropdown">
          <button
            onClick={() =>
              setViewMode(
                viewMode === "clean" ? "unresolved" : viewMode === "unresolved" ? "all" : "clean",
              )
            }
          >
            <Icon name="eye" />
            {viewMode === "clean"
              ? "원본 악보"
              : viewMode === "unresolved"
                ? "미해결 과제"
                : "전체 과제"}
            <Icon name="down" size={13} />
          </button>
        </div>
        <button onClick={() => setFocus(true)}>
          <Icon name="focus" /> 집중
        </button>
      </div>
      {connecting && (
        <div className="connecting-banner">
          <span>
            <Icon name="target" /> 과제 #{String(connecting).padStart(2, "0")}에 이어지는 영역을
            선택하고 있습니다.
          </span>
          <button onClick={() => setConnecting(null)}>연결 취소</button>
        </div>
      )}
      {connectionError && (
        <div role="alert" className="form-error">
          {connectionError}
        </div>
      )}
      <div
        className={`workspace-body ${!leftOpen ? "no-left" : ""} ${!rightOpen ? "no-right" : ""}`}
      >
        {leftOpen && (
          <aside className="thumb-panel">
            <div className="thumb-title">
              <b>페이지</b>
              <span>{totalPages}</span>
            </div>
            <div className="thumb-scroll">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                const pageIssues = issues.filter(
                  (issue) => issue.regions.some((r) => r.page === p) && issue.status !== "resolved",
                );
                return (
                  <button
                    key={p}
                    className={`page-thumb ${p === page ? "active" : ""}`}
                    onClick={() => setPage(p)}
                  >
                    <div className={pdf ? "pdf-thumb-frame" : ""}>
                      {pdf ? (
                        <DeferredPdfPage document={pdf.document} page={p} />
                      ) : (
                        <ScoreArt page={p} />
                      )}
                      {pageIssues.flatMap((issue) =>
                        issue.regions
                          .filter((r) => r.page === p)
                          .map((r, idx) => (
                            <i
                              key={`${issue.id}-${idx}`}
                              style={{
                                left: `${r.x * 100}%`,
                                top: `${r.y * 100}%`,
                                width: `${r.width * 100}%`,
                                height: `${r.height * 100}%`,
                                borderColor: statusMeta[issue.status].color,
                                background: statusMeta[issue.status].color,
                              }}
                            />
                          )),
                      )}
                    </div>
                    <span>{p}</span>
                    {pageIssues.length > 0 && <em>{pageIssues.length}</em>}
                  </button>
                );
              })}
            </div>
          </aside>
        )}
        <main
          ref={viewerRef}
          className={`score-viewer ${pdf ? "pdf-viewer" : ""} ${recording ? "is-recording" : ""}`}
        >
          <div
            className="canvas-wrap"
            style={{
              width: pdf ? `${(fitWidth * zoom) / 100}px` : `${zoom / 0.82}%`,
              maxWidth: pdf ? "none" : zoom > 100 ? 900 : 760,
            }}
          >
            <div
              className={`score-canvas ${pdf ? "real-pdf" : ""}`}
              ref={canvasRef}
              onPointerDown={startDrag}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => setDrag(null)}
            >
              {pdf ? (
                <PdfPageCanvas
                  ref={pdfPageRef}
                  document={pdf.document}
                  pageNumber={page}
                  renderKey={`${zoom}:${fitWidth}`}
                  onStateChange={setReady}
                />
              ) : (
                <ScoreArt page={page} />
              )}
              {(!pdf || (ready?.document === pdf.document && ready.pageNumber === page)) &&
                visibleIssues.flatMap((issue) =>
                  issue.regions.map(
                    (r, idx) =>
                      r.page === page && (
                        <button
                          key={`${issue.id}-${idx}`}
                          className={`region ${issue.status} ${selected === issue.id ? "selected" : ""}`}
                          style={{
                            left: `${r.x * 100}%`,
                            top: `${r.y * 100}%`,
                            width: `${r.width * 100}%`,
                            height: `${r.height * 100}%`,
                          }}
                          onPointerDown={(e) => {
                            if (!recording) {
                              e.stopPropagation();
                              setSelected(issue.id);
                            }
                          }}
                        >
                          <span>
                            {String(issue.id).padStart(2, "0")}.{idx + 1}
                          </span>
                        </button>
                      ),
                  ),
                )}
              {drag && (
                <div
                  className="region draft-region"
                  style={{
                    left: `${Math.min(drag.x, drag.cx) * 100}%`,
                    top: `${Math.min(drag.y, drag.cy) * 100}%`,
                    width: `${Math.abs(drag.cx - drag.x) * 100}%`,
                    height: `${Math.abs(drag.cy - drag.y) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
          {recording && (
            <div className="record-hint">
              <Icon name="target" /> 악보에서 연습할 구간을 드래그하세요
            </div>
          )}
        </main>
        {rightOpen && (
          <aside className="issue-panel">
            <div className="issue-head">
              <div>
                <h2>{recording ? "새 연습 과제" : "연습 과제"}</h2>
                <p>
                  {movement} ·{" "}
                  {recording
                    ? `${drafts.length}개 작성 중`
                    : `${issues.filter((i) => movement === "전체 악보" || i.movement === movement).length}개 과제`}
                </p>
              </div>
              <button onClick={() => setRightOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            {!recording && (
              <>
                <div className="issue-stats">
                  {(["practice", "verify", "resolved"] as Status[]).map((s) => (
                    <div key={s}>
                      <i style={{ background: statusMeta[s].color }} />
                      <span>{statusMeta[s].label}</span>
                      <b>
                        {
                          issues.filter(
                            (x) =>
                              x.status === s &&
                              (movement === "전체 악보" || x.movement === movement),
                          ).length
                        }
                      </b>
                    </div>
                  ))}
                </div>
                <div className="issue-filters">
                  <button className="active">{pdf ? "전체 악보" : "현재 악장"}</button>
                  <button>미해결</button>
                  <button>전체</button>
                </div>
              </>
            )}
            {recording && (
              <div className="draft-tip">
                <Icon name="target" />
                <span>
                  <b>연속 기록 모드</b>드래그할 때마다 과제가 자동 생성됩니다.
                </span>
              </div>
            )}
            <div className="issue-scroll">
              {(recording
                ? drafts
                : issues.filter((i) => movement === "전체 악보" || i.movement === movement)
              ).map((issue) => (
                <article
                  key={issue.id}
                  className={`issue-card ${selected === issue.id || connecting === issue.id ? "selected" : ""}`}
                  onClick={() => {
                    setSelected(issue.id);
                    setPage(issue.regions[0].page);
                  }}
                >
                  <div className="issue-card-head">
                    <span className="issue-number">#{String(issue.id).padStart(2, "0")}</span>
                    {recording ? (
                      <select
                        value={issue.type}
                        onChange={(e) => updateIssue(issue.id, { type: e.target.value })}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {[
                          "미분류",
                          "음정",
                          "리듬",
                          "템포",
                          "운지",
                          "보잉",
                          "아티큘레이션",
                          "음악적 표현",
                          "앙상블",
                          "기타",
                        ].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <b>{issue.type}</b>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeIssue(issue.id);
                      }}
                    >
                      <Icon name={recording ? "trash" : "more"} size={16} />
                    </button>
                  </div>
                  <div className="region-previews">
                    {issue.regions.map((r, idx) => (
                      <button
                        key={idx}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPage(r.page);
                          setSelected(issue.id);
                        }}
                      >
                        {pdf ? (
                          <PdfThumbnail
                            document={pdf.document}
                            region={r}
                            width={90}
                            height={43}
                            label={`${r.page}페이지 선택 영역 ${idx + 1}`}
                          />
                        ) : (
                          <MiniScore page={r.page} />
                        )}
                        <span>
                          {String(issue.id).padStart(2, "0")}.{idx + 1}
                        </span>
                        <em>p.{r.page}</em>
                      </button>
                    ))}
                  </div>
                  {recording ? (
                    <textarea
                      placeholder="메모를 입력하세요 (선택)"
                      value={issue.memo}
                      onChange={(e) => updateIssue(issue.id, { memo: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <p>{issue.memo}</p>
                  )}
                  <div className="issue-meta">
                    <span>p.{issue.regions.map((r) => r.page).join(", ")}</span>
                    <span>{issue.regions.length}개 영역</span>
                    {!recording && (
                      <StatusPill status={issue.status} onClick={() => changeStatus(issue.id)} />
                    )}
                  </div>
                  {recording && (
                    <button
                      className="connect-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConnecting(issue.id);
                        setConnectionError("");
                        setSelected(issue.id);
                      }}
                    >
                      <Icon name="plus" size={15} /> 이어지는 영역 추가
                    </button>
                  )}
                  {!recording && (
                    <button className="goto">
                      원본 악보에서 보기 <Icon name="chevron" size={14} />
                    </button>
                  )}
                </article>
              ))}
              {recording && drafts.length === 0 && (
                <div className="empty-drafts">
                  <Icon name="target" size={28} />
                  <b>첫 구간을 선택해 보세요</b>
                  <p>
                    악보 위에서 취약한 부분을 드래그하면
                    <br />
                    여기에 과제가 만들어집니다.
                  </p>
                </div>
              )}
            </div>
            {recording && (
              <div className="draft-footer">
                <div>
                  <b>{drafts.length}개 과제</b>
                  <span>·</span>
                  <span>{drafts.reduce((n, i) => n + i.regions.length, 0)}개 선택 영역</span>
                </div>
                <div>
                  <button
                    onClick={() => {
                      setIssues((prev) => prev.filter((i) => !i.draft));
                      setSelected(null);
                      endRecording();
                    }}
                  >
                    취소
                  </button>
                  <button
                    className="undo"
                    onClick={() => drafts.length && removeIssue(drafts[drafts.length - 1].id)}
                  >
                    <Icon name="undo" />
                  </button>
                  <button className="primary" disabled={!drafts.length} onClick={saveDrafts}>
                    {drafts.length}개 과제 {pdf ? "탭에 저장" : "일괄 저장"}
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [publicView, setPublicView] = useState<PublicView>("landing");
  const [authenticated, setAuthenticated] = useState(false);
  const [view, setView] = useState<View>("home");
  const [hasScores, setHasScores] = useState(true);
  const [scorePages, setScorePages] = useState(10);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [movementOpen, setMovementOpen] = useState(false);
  const [tutorial, setTutorial] = useState<number | null>(null);
  const [localScore, setLocalScore] = useState<LocalScore | null>(null);
  const [localIssues, setLocalIssues] = useState<Issue[]>([]);
  const [pdfVersion, setPdfVersion] = useState(0);
  const session = useRef(0);
  const [demoMode, setDemoMode] = useState(true);
  const [workspaceMode, setWorkspaceMode] = useState<"demo" | "pdf">("demo");
  const [storedIssues] = useState(() => {
    try {
      const value = localStorage.getItem("scoremap-issues");
      if (value === null) return { issues: initialIssues, error: false };
      const parsed: unknown = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error("INVALID_ISSUES");
      const issues: Issue[] = parsed.map((issue: LegacyIssue) => {
        if (
          !issue ||
          !Number.isInteger(issue.id) ||
          typeof issue.movement !== "string" ||
          typeof issue.type !== "string" ||
          typeof issue.memo !== "string" ||
          !["practice", "verify", "resolved"].includes(issue.status) ||
          !Array.isArray(issue.regions) ||
          issue.regions.length === 0
        )
          throw new Error("INVALID_ISSUE");
        return { ...issue, regions: issue.regions.map(fromLegacyRegion) };
      });
      return { issues, error: false };
    } catch {
      return { issues: initialIssues, error: true };
    }
  });
  const [demoIssues, setDemoIssues] = useState<Issue[]>(storedIssues.issues);
  const [userIssues, setUserIssues] = useState<Issue[]>([]);
  const issues = demoMode ? demoIssues : userIssues;
  const setIssues = demoMode ? setDemoIssues : setUserIssues;
  const [storageError, setStorageError] = useState(storedIssues.error);
  const [initialIssue, setInitialIssue] = useState<Issue | undefined>();
  useEffect(() => {
    if (storageError) return;
    try {
      localStorage.setItem(
        "scoremap-issues",
        JSON.stringify(
          demoIssues
            .filter((i) => !i.draft)
            .map((issue) => ({
              ...issue,
              regions: issue.regions.map(toLegacyRegion),
            })),
        ),
      );
    } catch {
      setStorageError(true);
    }
  }, [demoIssues, storageError]);
  useEffect(() => {
    if (!localScore) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [localScore]);
  const openIssue = (issue: Issue) => {
    setWorkspaceMode("demo");
    setInitialIssue(issue);
    setView("workspace");
  };
  const changeStatus = (id: number) =>
    setIssues((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              status:
                i.status === "practice"
                  ? "verify"
                  : i.status === "verify"
                    ? "resolved"
                    : "practice",
            }
          : i,
      ),
    );
  const clearSession = () => {
    session.current += 1;
    setPdfVersion((version) => version + 1);
    setLocalScore(null);
    setLocalIssues([]);
    setUserIssues([]);
    setInitialIssue(undefined);
    setWorkspaceMode("demo");
    setUploadOpen(false);
    setMovementOpen(false);
    setTutorial(null);
    setScorePages(10);
  };
  const logout = () => {
    if (
      localScore &&
      !window.confirm(
        "로그아웃하면 실제 PDF와 탭에 저장한 과제 및 작성 중인 초안이 모두 사라집니다. 로그아웃할까요?",
      )
    )
      return;
    clearSession();
    setAuthenticated(false);
    setPublicView("landing");
    setView("home");
  };
  const finishAuth = (newUser: boolean) => {
    clearSession();
    setDemoMode(!newUser);
    setAuthenticated(true);
    setView("home");
    setHasScores(!newUser);
    if (newUser) {
      setTutorial(0);
    }
  };
  const uploadSession = session.current;
  const finishUpload = (data: LocalScore) => {
    if (uploadSession !== session.current) return;
    if (
      localScore &&
      localIssues.length &&
      !window.confirm("기존 PDF의 탭 과제가 사라집니다. 다른 파일을 열까요?")
    )
      return;
    setLocalScore(data);
    setLocalIssues([]);
    setPdfVersion((version) => version + 1);
    setWorkspaceMode("pdf");
    setUploadOpen(false);
    setHasScores(true);
    setScorePages(data.pages);
    setView("workspace");
  };
  const tutorialNext = () => setTutorial((step) => (step === null || step >= 4 ? null : step + 1));
  if (!authenticated)
    return publicView === "landing" ? (
      <Landing navigate={setPublicView} />
    ) : (
      <AuthPage mode={publicView} navigate={setPublicView} complete={finishAuth} />
    );
  const overlays = (
    <>
      {uploadOpen && (
        <UploadModal
          key={uploadSession}
          close={() => setUploadOpen(false)}
          uploaded={finishUpload}
        />
      )}{" "}
      {movementOpen && (
        <MovementModal
          pages={scorePages}
          close={() => setMovementOpen(false)}
          openScore={() => {
            setMovementOpen(false);
            if (workspaceMode === "pdf" && localScore) setView("workspace");
            else {
              setInitialIssue(issues[0]);
              setView("workspace");
            }
          }}
        />
      )}{" "}
      {tutorial !== null && (
        <Tutorial step={tutorial} next={tutorialNext} skip={() => setTutorial(null)} />
      )}
      {storageError && (
        <div className="storage-warning" role="alert">
          기존 모의 과제를 읽거나 저장하지 못했습니다. 기존 브라우저 데이터는 덮어쓰지 않습니다.
        </div>
      )}
    </>
  );
  if (view === "workspace")
    return (
      <>
        {workspaceMode === "pdf" && localScore ? (
          <PdfWorkspace
            key={pdfVersion}
            score={localScore}
            issues={localIssues}
            setIssues={setLocalIssues}
            exit={() => setView("scores")}
            editMovements={() => setMovementOpen(true)}
          />
        ) : (
          <Workspace
            issues={issues}
            setIssues={setIssues}
            initialIssue={initialIssue}
            exit={() => setView("scores")}
            editMovements={() => setMovementOpen(true)}
          />
        )}
        {overlays}
      </>
    );
  return (
    <>
      <div className="app-shell">
        <Nav view={view} setView={setView} logout={logout} />
        {view === "home" && (
          <Home
            issues={issues}
            openIssue={openIssue}
            setView={setView}
            hasScores={hasScores && demoMode}
            onAdd={() => setUploadOpen(true)}
          />
        )}{" "}
        {view === "scores" && (
          <Library
            key={pdfVersion}
            openWorkspace={() => {
              setWorkspaceMode("demo");
              setInitialIssue(issues[0]);
              setView("workspace");
            }}
            hasScores={hasScores}
            showDemo={demoMode}
            onAdd={() => setUploadOpen(true)}
            localScore={localScore}
            openLocalScore={() => {
              setWorkspaceMode("pdf");
              setView("workspace");
            }}
          />
        )}{" "}
        {view === "tasks" && (
          <Tasks issues={issues} openIssue={openIssue} changeStatus={changeStatus} />
        )}{" "}
        {view === "account" && <Account replayTutorial={() => setTutorial(0)} logout={logout} />}
      </div>
      {overlays}
    </>
  );
}

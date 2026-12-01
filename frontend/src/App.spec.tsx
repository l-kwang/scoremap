import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import App from "./App";
import { deferred, mount } from "../tests/reactHarness";

const mocks = vi.hoisted(() => ({ analyze: vi.fn() }));
vi.mock("./services", () => ({
  scoreMapApi: { login: async () => {}, signup: async () => {}, analyzePdf: mocks.analyze },
}));
vi.mock("./pdf/pdfDocument", () => ({
  pdfErrorMessage: () => "PDF error",
  createPdfTask: vi.fn(),
}));
vi.mock("./pdf/usePdfDocument", () => ({ default: () => ({ status: "loading" }) }));

beforeEach(() => {
  localStorage.clear();
  mocks.analyze.mockReset();
});

test("closing upload aborts inspection; late result after logout and signup cannot restore old data", async () => {
  const pending = deferred<{ name: string; pages: number; size: number }>();
  mocks.analyze.mockReturnValue(pending.promise);
  const view = await mount(<App />);
  const click = async (text: string, scope: ParentNode = view.host) => {
    const button = [...scope.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === text,
    );
    if (!button) throw new Error(`Missing button: ${text}`);
    await act(async () => button.click());
  };
  const fill = async (placeholder: string, value: string) => {
    const input = view.host.querySelector(`input[placeholder="${placeholder}"]`)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  await click("로그인");
  await fill("아이디를 입력하세요", "first");
  await fill("6자 이상 입력하세요", "password");
  await act(async () =>
    view.host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  const demo = localStorage.getItem("scoremap-issues");
  await click("PDF 악보 추가");
  const input = view.host.querySelector('input[type="file"]')!;
  Object.defineProperty(input, "files", {
    value: [new File(["pdf"], "private.pdf", { type: "application/pdf" })],
  });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  const signal = mocks.analyze.mock.calls[0][1] as AbortSignal;
  expect(signal.aborted).toBe(false);
  await click("취소", view.host.querySelector(".upload-modal")!);
  expect(signal.aborted).toBe(true);
  await act(async () => (view.host.querySelector(".nav-profile") as HTMLButtonElement).click());
  await click("로그아웃");
  await click("무료로 시작하기");
  await fill("어떻게 불러드릴까요?", "New");
  await fill("아이디를 입력하세요", "second");
  await fill("6자 이상 입력하세요", "password");
  await fill("비밀번호를 다시 입력하세요", "password");
  await act(async () =>
    view.host
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
  );
  await click("건너뛰기");
  await act(async () => pending.resolve({ name: "private.pdf", pages: 9, size: 3 }));
  expect(view.host.textContent).not.toContain("private.pdf");
  await click("연습 과제", view.host.querySelector(".nav-links")!);
  expect(view.host.querySelector(".all-task-row")).toBeNull();
  expect(localStorage.getItem("scoremap-issues")).toBe(demo);
  await view.unmount();
});

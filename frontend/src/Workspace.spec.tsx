import { act, useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { Workspace } from "./App";
import { mount } from "../tests/reactHarness";

vi.mock("./pdf/pdfDocument", () => ({
  pdfErrorMessage: () => "PDF error",
  createPdfTask: vi.fn(),
}));
vi.mock("./pdf/usePdfDocument", () => ({ default: () => ({ status: "loading" }) }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    width: 400,
    height: 800,
    right: 400,
    bottom: 800,
    x: 0,
    y: 0,
    toJSON() {},
  });
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

async function setup() {
  const view = await mount(<Harness />);
  function Harness() {
    const [issues, setIssues] = useState<Parameters<typeof Workspace>[0]["issues"]>([]);
    return (
      <>
        <Workspace issues={issues} setIssues={setIssues} exit={() => {}} editMovements={() => {}} />
        <output>{JSON.stringify(issues)}</output>
        <button onClick={() => setIssues((items) => items.map((i) => ({ ...i, draft: false })))}>
          external save
        </button>
      </>
    );
  }
  const button = (text: string) => {
    const found = [...view.host.querySelectorAll("button")].find((b) =>
      b.textContent?.trim().includes(text),
    );
    if (!found) throw new Error(`Missing button: ${text}`);
    return found;
  };
  const click = async (text: string) => {
    await act(async () => button(text).click());
  };
  const draw = async () => {
    const canvas = view.host.querySelector(".score-canvas")!;
    for (const [type, x, y] of [
      ["pointerdown", 50, 100],
      ["pointermove", 200, 300],
      ["pointerup", 200, 300],
    ] as const) {
      await act(async () =>
        canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })),
      );
    }
  };
  const issues = () => JSON.parse(view.host.querySelector("output")!.textContent!);
  await click("구간 기록");
  await draw();
  await click("이어지는 영역 추가");
  return { ...view, click, draw, issues };
}

test.each(["일괄 저장", "취소", "external save"])(
  "%s clears connecting and next drag creates a new draft",
  async (action) => {
    const view = await setup();
    await view.click(action);
    expect(view.host.querySelector(".connecting-banner")).toBeNull();
    if (action !== "external save") await view.click("구간 기록");
    await view.draw();
    expect(view.issues().at(-1).draft).toBe(true);
    expect(view.issues().at(-1).regions).toHaveLength(1);
    if (action !== "취소") expect(view.issues()[0].regions).toHaveLength(1);
    await view.unmount();
  },
);

test("deleting the target clears connecting and does not lose the next region", async () => {
  const view = await setup();
  await act(async () =>
    (view.host.querySelector(".issue-card-head button") as HTMLButtonElement).click(),
  );
  expect(view.host.querySelector(".connecting-banner")).toBeNull();
  await view.draw();
  expect(view.issues()).toHaveLength(1);
  expect(view.issues()[0].regions).toHaveLength(1);
  await view.unmount();
});

test("page navigation keeps connecting and appends the second page in selection order", async () => {
  const view = await setup();
  await act(async () =>
    (view.host.querySelectorAll(".page-thumb")[3] as HTMLButtonElement).click(),
  );
  expect(view.host.querySelector(".connecting-banner")).not.toBeNull();
  await view.draw();
  expect(view.issues()).toHaveLength(1);
  expect(view.issues()[0].regions.map((r: { page: number }) => r.page)).toEqual([3, 4]);
  await view.unmount();
});

test("leaving recording clears connecting but preserves drafts", async () => {
  const view = await setup();
  await view.click("열람");
  expect(view.host.querySelector(".connecting-banner")).toBeNull();
  await view.click("구간 기록");
  await view.draw();
  expect(view.issues()).toHaveLength(2);
  await view.unmount();
});

test("undoing the target clears connecting and next drag creates a valid draft", async () => {
  const view = await setup();
  await act(async () =>
    (view.host.querySelector(".draft-footer .undo") as HTMLButtonElement).click(),
  );
  expect(view.host.querySelector(".connecting-banner")).toBeNull();
  await view.draw();
  expect(view.issues()).toHaveLength(1);
  expect(view.issues()[0].draft).toBe(true);
  await view.unmount();
});

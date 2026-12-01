import { act, createRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import PdfPageCanvas, { type PdfPageHandle } from "./PdfPageCanvas";
import { deferred, mount } from "../../tests/reactHarness";

vi.mock("./pdfDocument", () => ({ pdfErrorMessage: () => "PDF error" }));

let resize: () => void;
let width: number;
beforeEach(() => {
  width = 400;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
    left: 0,
    top: 0,
    width,
    height: width * 2,
    right: width,
    bottom: width * 2,
    x: 0,
    y: 0,
    toJSON() {},
  }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  document.body.replaceChildren();
});

function fakeDocument() {
  const tasks: Array<ReturnType<typeof deferred<void>> & { cancel: ReturnType<typeof vi.fn> }> = [];
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: 400 * scale, height: 800 * scale }),
    render: vi.fn(() => {
      const task = { ...deferred<void>(), cancel: vi.fn() };
      tasks.push(task);
      return task;
    }),
  };
  const document = { getPage: vi.fn(async () => page) } as unknown as PDFDocumentProxy;
  return { document, tasks, page };
}

test("only the current successful render enables selection; resize invalidates immediately", async () => {
  const fake = fakeDocument();
  const ref = createRef<PdfPageHandle>();
  const changed = vi.fn();
  const view = await mount(
    <PdfPageCanvas ref={ref} document={fake.document} pageNumber={1} onStateChange={changed} />,
  );
  expect(ref.current?.getReady()).toBeNull();
  await act(async () => fake.tasks[0].resolve());
  expect(ref.current?.getReady()?.pageNumber).toBe(1);
  width = 600;
  expect(ref.current?.getReady()).toBeNull();
  await act(async () => resize());
  expect(fake.tasks[0].cancel).toHaveBeenCalled();
  expect(ref.current?.getReady()).toBeNull();
  await act(async () => fake.tasks[1].resolve());
  expect(ref.current?.getReady()?.width).toBe(600);
  await view.unmount();
  expect(fake.tasks[1].cancel).toHaveBeenCalled();
});

test("A-B-A, zoom and remount never accept an older success or failure", async () => {
  const fake = fakeDocument();
  const ref = createRef<PdfPageHandle>();
  const node = (page: number, renderKey = "100") => (
    <PdfPageCanvas ref={ref} document={fake.document} pageNumber={page} renderKey={renderKey} />
  );
  const view = await mount(node(1));
  await view.render(node(2));
  await view.render(node(1));
  await act(async () => {
    fake.tasks[0].resolve();
    fake.tasks[1].reject(new Error("old"));
  });
  expect(ref.current?.getReady()).toBeNull();
  expect(view.host.querySelector('[role="alert"]')).toBeNull();
  await act(async () => fake.tasks[2].resolve());
  expect(ref.current?.getReady()).not.toBeNull();
  await view.render(node(1, "110"));
  expect(ref.current?.getReady()).toBeNull();
  await act(async () => fake.tasks[3].reject(new Error("current")));
  expect(ref.current?.getReady()).toBeNull();
  expect(view.host.querySelector('[role="alert"]')?.textContent).toBe("PDF error");
  await view.render(<div />);
  await view.render(node(1));
  expect(ref.current?.getReady()).toBeNull();
  await act(async () => fake.tasks[4].resolve());
  expect(ref.current?.getReady()).not.toBeNull();
  await view.unmount();
});

test("late getPage from another document cannot start rendering", async () => {
  const old = deferred<unknown>();
  const previous = { getPage: () => old.promise } as unknown as PDFDocumentProxy;
  const current = fakeDocument();
  const ref = createRef<PdfPageHandle>();
  const view = await mount(<PdfPageCanvas ref={ref} document={previous} pageNumber={1} />);
  await view.render(<PdfPageCanvas ref={ref} document={current.document} pageNumber={1} />);
  const render = vi.fn();
  await act(async () => old.resolve({ render }));
  expect(render).not.toHaveBeenCalled();
  await act(async () => current.tasks[0].resolve());
  expect(ref.current?.getReady()?.document).toBe(current.document);
  await view.unmount();
});

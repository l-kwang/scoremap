import type { PDFDocumentProxy } from "pdfjs-dist";
import { expect, test, vi } from "vitest";
import { deferred } from "../../tests/reactHarness";
import { getPdfThumbnail, releasePdfThumbnails } from "./pdfThumbnails";

test("document caches are isolated, disposal cancels active and queued requests without resurrecting results", async () => {
  const tasks: Array<ReturnType<typeof deferred<void>> & { cancel: ReturnType<typeof vi.fn> }> = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    beginPath() {},
    rect() {},
    clip() {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,test");
  const render = vi.fn(() => {
    const task = { ...deferred<void>(), cancel: vi.fn() };
    tasks.push(task);
    return task;
  });
  const document = {
    getPage: vi.fn(async () => ({ getViewport: () => ({ width: 100, height: 100 }), render })),
  } as unknown as PDFDocumentProxy;
  const request = {
    region: { page: 1, x: 0, y: 0, width: 1, height: 1 },
    width: 10,
    height: 10,
    dpr: 1,
  };
  const promises = [0, 1, 2].map((n) => getPdfThumbnail(document, { ...request, width: 10 + n }));
  const results = Promise.allSettled(promises);
  expect(getPdfThumbnail(document, request)).toBe(promises[0]);
  await Promise.resolve();
  expect(render).toHaveBeenCalledTimes(2);
  releasePdfThumbnails(document);
  releasePdfThumbnails(document);
  expect(tasks.every((task) => task.cancel.mock.calls.length === 1)).toBe(true);
  expect((await results).every((result) => result.status === "rejected")).toBe(true);
  tasks.forEach((task) => task.resolve());
  await Promise.resolve();
  await Promise.resolve();
  expect(render).toHaveBeenCalledTimes(2);
  const other = { ...document } as PDFDocumentProxy;
  const next = getPdfThumbnail(other, request);
  await Promise.resolve();
  expect(render).toHaveBeenCalledTimes(3);
  tasks[2].resolve();
  await expect(next).resolves.toBe("data:image/png;base64,test");
  releasePdfThumbnails(other);
});

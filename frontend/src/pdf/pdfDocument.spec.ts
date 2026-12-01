import { beforeEach, expect, test, vi } from "vitest";
import { deferred } from "../../tests/reactHarness";

const mocks = vi.hoisted(() => ({ getDocument: vi.fn() }));
vi.mock("pdfjs-dist", () => ({
  getDocument: mocks.getDocument,
  GlobalWorkerOptions: {},
  version: "6.5.438",
}));
import { createPdfTask, inspectPdf } from "./pdfDocument";

beforeEach(() => mocks.getDocument.mockReset());

test("common loader supplies same-version local resources and byte data", () => {
  const buffer = new ArrayBuffer(4);
  createPdfTask(buffer);
  const options = mocks.getDocument.mock.calls[0][0];
  for (const [key, directory] of Object.entries({
    cMapUrl: "cmaps",
    standardFontDataUrl: "standard_fonts",
    wasmUrl: "wasm",
    iccUrl: "iccs",
  })) {
    expect(options[key]).toBe(`${location.origin}/pdfjs/6.5.438/${directory}/`);
  }
  expect(options.data).toEqual(new Uint8Array(buffer));
});

test("inspection destroys task on success, failure and abort", async () => {
  for (const outcome of ["success", "failure", "abort"]) {
    const loading = deferred<{ numPages: number }>();
    const destroy = vi.fn(async () => {
      if (outcome === "abort") loading.reject(new Error("destroyed"));
    });
    mocks.getDocument.mockReturnValue({ promise: loading.promise, destroy });
    const controller = new AbortController();
    const file = { arrayBuffer: async () => new ArrayBuffer(1) } as File;
    const inspection = inspectPdf(file, controller.signal);
    const result =
      outcome === "success"
        ? expect(inspection).resolves.toBe(4)
        : expect(inspection).rejects.toThrow();
    await Promise.resolve();
    if (outcome === "abort") controller.abort();
    else if (outcome === "success") loading.resolve({ numPages: 4 });
    else loading.reject(new Error("invalid pdf"));
    await result;
    expect(destroy).toHaveBeenCalledTimes(1);
  }
});

test("abort during file read prevents creating a worker task", async () => {
  const reading = deferred<ArrayBuffer>();
  const controller = new AbortController();
  const promise = inspectPdf({ arrayBuffer: () => reading.promise } as File, controller.signal);
  const result = expect(promise).rejects.toThrow();
  controller.abort();
  reading.resolve(new ArrayBuffer(1));
  await result;
  expect(mocks.getDocument).not.toHaveBeenCalled();
});

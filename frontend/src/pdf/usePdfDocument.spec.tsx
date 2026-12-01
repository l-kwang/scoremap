import { act, StrictMode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { expect, test, vi } from "vitest";
import { deferred, mount } from "../../tests/reactHarness";
import usePdfDocument from "./usePdfDocument";

const mocks = vi.hoisted(() => ({ create: vi.fn(), release: vi.fn() }));
vi.mock("./pdfDocument", () => ({
  createPdfTask: mocks.create,
  pdfErrorMessage: () => "PDF error",
}));
vi.mock("./pdfThumbnails", () => ({ releasePdfThumbnails: mocks.release }));

function Viewer({ file }: { file: File }) {
  const state = usePdfDocument(file);
  return <output>{state.status === "ready" ? state.document.numPages : state.status}</output>;
}
const file = () => ({ arrayBuffer: async () => new ArrayBuffer(1) }) as File;

test("document replacement and unmount release caches and workers, ignore old results", async () => {
  const old = deferred<PDFDocumentProxy>();
  const current = deferred<PDFDocumentProxy>();
  const firstDestroy = vi.fn(async () => {});
  const secondDestroy = vi.fn(async () => {});
  mocks.create
    .mockReturnValueOnce({ promise: old.promise, destroy: firstDestroy })
    .mockReturnValueOnce({ promise: current.promise, destroy: secondDestroy });
  const view = await mount(<Viewer file={file()} />);
  await view.render(<Viewer file={file()} />);
  expect(firstDestroy).toHaveBeenCalledOnce();
  await act(async () => old.resolve({ numPages: 99 } as PDFDocumentProxy));
  expect(view.host.textContent).toBe("loading");
  const document = { numPages: 3 } as PDFDocumentProxy;
  await act(async () => current.resolve(document));
  expect(view.host.textContent).toBe("3");
  await view.unmount();
  expect(secondDestroy).toHaveBeenCalledOnce();
  expect(mocks.release).toHaveBeenCalledWith(document);
});

test("a loaded document is disposed on replacement and reentry loads a new proxy", async () => {
  const firstDocument = { numPages: 2 } as PDFDocumentProxy;
  const secondDocument = { numPages: 5 } as PDFDocumentProxy;
  const destroy = vi.fn(async () => {});
  mocks.create
    .mockReturnValueOnce({ promise: Promise.resolve(firstDocument), destroy })
    .mockReturnValue({ promise: Promise.resolve(secondDocument), destroy });
  const view = await mount(<Viewer file={file()} />);
  expect(view.host.textContent).toBe("2");
  await view.render(<Viewer file={file()} />);
  expect(mocks.release).toHaveBeenCalledWith(firstDocument);
  expect(view.host.textContent).toBe("5");
  await view.unmount();
});

test("unmount while reading a file cannot start a late document task", async () => {
  mocks.create.mockClear();
  const reading = deferred<ArrayBuffer>();
  const view = await mount(<Viewer file={{ arrayBuffer: () => reading.promise } as File} />);
  await view.unmount();
  await act(async () => reading.resolve(new ArrayBuffer(1)));
  expect(mocks.create).not.toHaveBeenCalled();
});

test("StrictMode replay cleans up without reusing a destroyed document", async () => {
  mocks.create.mockClear();
  const destroy = vi.fn(async () => {});
  mocks.create.mockReturnValue({ promise: Promise.resolve({ numPages: 7 }), destroy });
  const view = await mount(
    <StrictMode>
      <Viewer file={file()} />
    </StrictMode>,
  );
  expect(view.host.textContent).toBe("7");
  expect(mocks.create).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(destroy).toHaveBeenCalledOnce();
});

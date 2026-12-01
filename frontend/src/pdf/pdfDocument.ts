import { getDocument, GlobalWorkerOptions, version } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export function createPdfTask(buffer: ArrayBuffer) {
  const root = new URL(`${import.meta.env.BASE_URL}pdfjs/${version}/`, window.location.href);
  return getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: new URL("cmaps/", root).href,
    standardFontDataUrl: new URL("standard_fonts/", root).href,
    wasmUrl: new URL("wasm/", root).href,
    iccUrl: new URL("iccs/", root).href,
  });
}

export async function inspectPdf(file: File, signal?: AbortSignal): Promise<number> {
  signal?.throwIfAborted();
  const buffer = await file.arrayBuffer();
  signal?.throwIfAborted();
  const task = createPdfTask(buffer);
  let destruction: Promise<void> | undefined;
  const destroy = () => (destruction ??= task.destroy());
  const abort = () => {
    void destroy().catch((error: unknown) => console.error("PDF inspection cleanup failed", error));
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const document = await task.promise;
    signal?.throwIfAborted();
    return document.numPages;
  } finally {
    signal?.removeEventListener("abort", abort);
    await destroy();
  }
}

export function pdfErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "PasswordException") {
    return "암호로 보호된 PDF는 이 검증에서 지원하지 않습니다.";
  }
  return "PDF를 불러오지 못했습니다. 파일과 네트워크 상태를 확인해 주세요.";
}

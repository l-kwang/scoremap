import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

export async function inspectPdf(file: File): Promise<number> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const document = await task.promise;
    return document.numPages;
  } finally {
    await task.destroy();
  }
}

export function pdfErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "PasswordException") {
    return "암호로 보호된 PDF는 이 검증에서 지원하지 않습니다.";
  }
  return "PDF를 불러오지 못했습니다. 파일과 네트워크 상태를 확인해 주세요.";
}

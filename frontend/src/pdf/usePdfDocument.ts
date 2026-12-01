import { useEffect, useState } from "react";
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist";
import { pdfErrorMessage } from "./pdfDocument";
import { releasePdfThumbnails } from "./pdfThumbnails";

type PdfState =
  | { status: "loading" }
  | { status: "ready"; document: PDFDocumentProxy }
  | { status: "error"; message: string };

export default function usePdfDocument(file: File): PdfState {
  const [state, setState] = useState<PdfState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof getDocument> | undefined;
    let loaded: PDFDocumentProxy | undefined;
    setState({ status: "loading" });
    void file
      .arrayBuffer()
      .then((buffer) => {
        if (!active) return;
        task = getDocument({ data: new Uint8Array(buffer) });
        return task.promise;
      })
      .then((document) => {
        if (active && document) {
          loaded = document;
          setState({ status: "ready", document });
        }
      })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", message: pdfErrorMessage(error) });
      });

    return () => {
      active = false;
      if (loaded) releasePdfThumbnails(loaded);
      if (task)
        void task.destroy().catch((error: unknown) => console.error("PDF cleanup failed", error));
    };
  }, [file]);

  return state;
}

import { useEffect, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { createPdfTask, pdfErrorMessage } from "./pdfDocument";
import { releasePdfThumbnails } from "./pdfThumbnails";

type PdfState =
  | { status: "loading" }
  | { status: "ready"; document: PDFDocumentProxy }
  | { status: "error"; message: string };

export default function usePdfDocument(file: File): PdfState {
  const [state, setState] = useState<PdfState>({ status: "loading" });
  const [source, setSource] = useState(file);

  useEffect(() => {
    let active = true;
    let task: ReturnType<typeof createPdfTask> | undefined;
    let loaded: PDFDocumentProxy | undefined;
    setState({ status: "loading" });
    setSource(file);
    void file
      .arrayBuffer()
      .then((buffer) => {
        if (!active) return;
        task = createPdfTask(buffer);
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

  return source === file ? state : { status: "loading" };
}

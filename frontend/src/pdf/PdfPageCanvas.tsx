import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { pdfErrorMessage } from "./pdfDocument";

export default function PdfPageCanvas({
  document,
  pageNumber,
  onReady,
}: {
  document: PDFDocumentProxy;
  pageNumber: number;
  onReady?: (page: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let active = true;
    let renderTask: RenderTask | undefined;
    let observer: ResizeObserver | undefined;
    let renderSequence = 0;
    setError("");

    void document
      .getPage(pageNumber)
      .then((page) => {
        if (!active) return;
        const base = page.getViewport({ scale: 1 });
        host.style.aspectRatio = `${base.width} / ${base.height}`;
        onReady?.(pageNumber);
        const render = () => {
          const width = host.clientWidth;
          if (!width || !active) return;
          const sequence = ++renderSequence;
          renderTask?.cancel();
          const canvas = window.document.createElement("canvas");
          canvas.className = "pdf-page-canvas";
          const viewport = page.getViewport({ scale: width / base.width });
          const ratio = Math.min(
            window.devicePixelRatio || 1,
            2,
            Math.sqrt(16_000_000 / (viewport.width * viewport.height)),
          );
          canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
          canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
          const context = canvas.getContext("2d");
          if (!context) {
            setError("PDF 캔버스를 초기화하지 못했습니다.");
            return;
          }
          host.replaceChildren(canvas);
          renderTask = page.render({
            canvas,
            canvasContext: context,
            viewport,
            transform: [ratio, 0, 0, ratio, 0, 0],
          });
          void renderTask.promise.catch((reason: unknown) => {
            if (
              active &&
              sequence === renderSequence &&
              !(reason instanceof Error && reason.name === "RenderingCancelledException")
            ) {
              setError(pdfErrorMessage(reason));
            }
          });
        };
        observer = new ResizeObserver(render);
        observer.observe(host);
        render();
      })
      .catch((reason: unknown) => {
        if (active) setError(pdfErrorMessage(reason));
      });

    return () => {
      active = false;
      observer?.disconnect();
      renderTask?.cancel();
      host.replaceChildren();
    };
  }, [document, pageNumber, onReady]);

  return (
    <div className="pdf-page-container">
      <div className="pdf-page-host" ref={hostRef} />
      {error && (
        <div role="alert" className="pdf-error">
          {error}
        </div>
      )}
    </div>
  );
}

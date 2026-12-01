import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { pdfErrorMessage } from "./pdfDocument";

export type PdfReady = {
  document: PDFDocumentProxy;
  pageNumber: number;
  request: symbol;
  element: HTMLDivElement;
  width: number;
  height: number;
  dpr: number;
};
export type PdfPageHandle = { getReady: () => PdfReady | null };

export default function PdfPageCanvas({
  document,
  pageNumber,
  renderKey,
  onStateChange,
  ref,
}: {
  document: PDFDocumentProxy;
  pageNumber: number;
  renderKey?: string;
  onStateChange?: (ready: PdfReady | null) => void;
  ref?: Ref<PdfPageHandle>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef<PdfReady | null>(null);
  const [error, setError] = useState("");

  useImperativeHandle(
    ref,
    () => ({
      getReady: () => {
        const ready = readyRef.current;
        if (!ready) return null;
        const bounds = ready.element.getBoundingClientRect();
        return bounds.width === ready.width &&
          bounds.height === ready.height &&
          (window.devicePixelRatio || 1) === ready.dpr
          ? ready
          : null;
      },
    }),
    [],
  );

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let active = true;
    let renderTask: RenderTask | undefined;
    let observer: ResizeObserver | undefined;
    let resize: (() => void) | undefined;
    let request = Symbol();
    let lastWidth = -1;
    let lastDpr = -1;
    const invalidate = () => {
      readyRef.current = null;
      host.dataset.renderState = "loading";
      onStateChange?.(null);
    };
    const fail = (reason: unknown) => {
      invalidate();
      host.dataset.renderState = "error";
      setError(pdfErrorMessage(reason));
    };
    invalidate();
    setError("");

    void document
      .getPage(pageNumber)
      .then((page) => {
        if (!active) return;
        const base = page.getViewport({ scale: 1 });
        host.style.aspectRatio = `${base.width} / ${base.height}`;
        const render = () => {
          if (!active) return;
          const width = host.getBoundingClientRect().width;
          const dpr = window.devicePixelRatio || 1;
          if (width === lastWidth && dpr === lastDpr) return;
          lastWidth = width;
          lastDpr = dpr;
          const currentRequest = (request = Symbol());
          invalidate();
          setError("");
          renderTask?.cancel();
          if (!width) return;
          try {
            const canvas = window.document.createElement("canvas");
            canvas.className = "pdf-page-canvas";
            const viewport = page.getViewport({ scale: width / base.width });
            const ratio = Math.min(
              dpr,
              2,
              Math.sqrt(16_000_000 / (viewport.width * viewport.height)),
            );
            canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
            canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
            const context = canvas.getContext("2d");
            if (!context) throw new Error("PDF_CANVAS_FAILED");
            host.replaceChildren(canvas);
            renderTask = page.render({
              canvas,
              canvasContext: context,
              viewport,
              transform: [ratio, 0, 0, ratio, 0, 0],
            });
            void renderTask.promise
              .then(() => {
                if (!active || request !== currentRequest) return;
                const bounds = host.getBoundingClientRect();
                if (bounds.width !== width || (window.devicePixelRatio || 1) !== dpr) return;
                const ready = {
                  document,
                  pageNumber,
                  request,
                  element: host,
                  width,
                  height: bounds.height,
                  dpr,
                };
                readyRef.current = ready;
                host.dataset.renderState = "ready";
                onStateChange?.(ready);
              })
              .catch((reason: unknown) => {
                if (!active || request !== currentRequest) return;
                if (!(reason instanceof Error && reason.name === "RenderingCancelledException"))
                  fail(reason);
              });
          } catch (reason) {
            fail(reason);
          }
        };
        observer = new ResizeObserver(render);
        observer.observe(host);
        resize = render;
        window.addEventListener("resize", render);
        render();
      })
      .catch((reason: unknown) => {
        if (active) fail(reason);
      });

    return () => {
      active = false;
      invalidate();
      observer?.disconnect();
      if (resize) window.removeEventListener("resize", resize);
      renderTask?.cancel();
      host.replaceChildren();
    };
  }, [document, pageNumber, renderKey, onStateChange]);

  return (
    <div className="pdf-page-container" data-render-state={error ? "error" : undefined}>
      <div className="pdf-page-host" ref={hostRef} />
      {error && (
        <div role="alert" className="pdf-error">
          {error}
        </div>
      )}
    </div>
  );
}

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import type { Region } from "./regionCoordinates";
import { thumbnailGeometry } from "./thumbnailGeometry";

type Request = { region: Region; width: number; height: number; dpr: number };
type Pending = { promise: Promise<string>; reject: (error: Error) => void; task?: RenderTask };
const caches = new WeakMap<PDFDocumentProxy, ThumbnailCache>();
const maxBytes = 4 * 1024 * 1024;
const maxParallel = 2;

class ThumbnailCache {
  private cache = new Map<string, string>();
  private pending = new Map<string, Pending>();
  private queue: Array<() => void> = [];
  private running = 0;
  private bytes = 0;
  private disposed = false;

  constructor(private document: PDFDocumentProxy) {}

  get(request: Request): Promise<string> {
    const key = JSON.stringify(request);
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return Promise.resolve(cached);
    }
    const existing = this.pending.get(key);
    if (existing) return existing.promise;
    if (this.disposed) return Promise.reject(new Error("PDF_THUMBNAILS_CLOSED"));

    let resolve!: (value: string) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<string>((ok, fail) => { resolve = ok; reject = fail; });
    const entry: Pending = { promise, reject };
    this.pending.set(key, entry);
    this.queue.push(() => {
      void this.render(request, entry).then((value) => {
        if (this.disposed) return;
        const size = value.length * 2;
        while (this.bytes + size > maxBytes && this.cache.size) {
          const first = this.cache.keys().next().value;
          if (first === undefined) break;
          const removed = this.cache.get(first)!;
          this.cache.delete(first);
          this.bytes -= removed.length * 2;
        }
        if (size <= maxBytes) {
          this.cache.set(key, value);
          this.bytes += size;
        }
        resolve(value);
      }).catch((error: unknown) => {
        reject(error instanceof Error ? error : new Error("PDF_THUMBNAIL_FAILED"));
      }).finally(() => {
        this.pending.delete(key);
        this.running--;
        this.drain();
      });
    });
    this.drain();
    return promise;
  }

  private drain() {
    while (!this.disposed && this.running < maxParallel && this.queue.length) {
      this.running++;
      this.queue.shift()!();
    }
  }

  private async render(request: Request, entry: Pending): Promise<string> {
    const page = await this.document.getPage(request.region.page);
    if (this.disposed) throw new Error("PDF_THUMBNAILS_CLOSED");
    const viewport = page.getViewport({ scale: 1 });
    const geometry = thumbnailGeometry(viewport.width, viewport.height, request.region, request.width, request.height, request.dpr);
    const canvas = window.document.createElement("canvas");
    canvas.width = geometry.pixelWidth;
    canvas.height = geometry.pixelHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PDF_THUMBNAIL_CANVAS_FAILED");
    context.beginPath();
    context.rect(geometry.clip.x, geometry.clip.y, geometry.clip.width, geometry.clip.height);
    context.clip();
    entry.task = page.render({ canvas, canvasContext: context, viewport, transform: geometry.transform });
    try {
      await entry.task.promise;
      return canvas.toDataURL("image/png");
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  dispose() {
    this.disposed = true;
    this.queue = [];
    for (const entry of this.pending.values()) {
      entry.task?.cancel();
      entry.reject(new Error("PDF_THUMBNAILS_CLOSED"));
    }
    this.pending.clear();
    this.cache.clear();
    this.bytes = 0;
  }
}

export function getPdfThumbnail(document: PDFDocumentProxy, request: Request): Promise<string> {
  let cache = caches.get(document);
  if (!cache) {
    cache = new ThumbnailCache(document);
    caches.set(document, cache);
  }
  return cache.get(request);
}

export function releasePdfThumbnails(document: PDFDocumentProxy) {
  caches.get(document)?.dispose();
  caches.delete(document);
}

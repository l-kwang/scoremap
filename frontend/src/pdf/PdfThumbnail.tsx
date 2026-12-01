import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Region } from "./regionCoordinates";
import { getPdfThumbnail } from "./pdfThumbnails";

export default function PdfThumbnail({
  document,
  region,
  width,
  height,
  label,
}: {
  document: PDFDocumentProxy;
  region: Region;
  width: number;
  height: number;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "200px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { page, x, y, width: rw, height: rh } = region;
  useEffect(() => {
    if (!visible) {
      setImage("");
      return;
    }
    let active = true;
    setImage("");
    setError(false);
    void getPdfThumbnail(document, {
      region: { page, x, y, width: rw, height: rh },
      width,
      height,
      dpr: window.devicePixelRatio || 1,
    }).then((result) => {
      if (active) setImage(result);
    }).catch((reason: unknown) => {
      if (active) {
        console.error("PDF thumbnail failed", reason);
        setError(true);
      }
    });
    return () => { active = false; };
  }, [document, page, x, y, rw, rh, width, height, visible]);
  return (
    <div ref={ref} className="pdf-crop-thumbnail" style={{ aspectRatio: `${width} / ${height}` }}>
      {image ? <img src={image} alt={label} /> : error ? <span role="alert">이미지를 불러오지 못했습니다.</span> : <span>불러오는 중</span>}
    </div>
  );
}

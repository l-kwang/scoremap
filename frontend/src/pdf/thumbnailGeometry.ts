import { isValidRegion, type Region } from "./regionCoordinates.ts";

export function thumbnailGeometry(
  pageWidth: number,
  pageHeight: number,
  region: Region,
  width: number,
  height: number,
  dpr: number,
) {
  if (
    !isValidRegion(region) ||
    ![pageWidth, pageHeight, width, height, dpr].every((n) => Number.isFinite(n) && n > 0)
  ) throw new Error("INVALID_THUMBNAIL_GEOMETRY");
  const ratio = Math.min(dpr, 2);
  const pixelWidth = Math.max(1, Math.round(width * ratio));
  const pixelHeight = Math.max(1, Math.round(height * ratio));
  const scale = Math.min(
    pixelWidth / (pageWidth * region.width),
    pixelHeight / (pageHeight * region.height),
  );
  const cropWidth = pageWidth * region.width * scale;
  const cropHeight = pageHeight * region.height * scale;
  return {
    pixelWidth,
    pixelHeight,
    clip: {
      x: (pixelWidth - cropWidth) / 2,
      y: (pixelHeight - cropHeight) / 2,
      width: cropWidth,
      height: cropHeight,
    },
    transform: [
      scale,
      0,
      0,
      scale,
      (pixelWidth - cropWidth) / 2 - pageWidth * region.x * scale,
      (pixelHeight - cropHeight) / 2 - pageHeight * region.y * scale,
    ] as [number, number, number, number, number, number],
  };
}

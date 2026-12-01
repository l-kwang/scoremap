export type Region = {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type LegacyRegion = {
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export function fromLegacyRegion(region: LegacyRegion): Region {
  if (
    !region ||
    ![region.page, region.x, region.y, region.w, region.h].every(
      (value) => typeof value === "number" && Number.isFinite(value),
    )
  )
    throw new Error("INVALID_REGION");
  const result = {
    page: region.page,
    x: region.x / 100,
    y: region.y / 100,
    width: region.w / 100,
    height: region.h / 100,
  };
  if (!isValidRegion(result)) throw new Error("INVALID_REGION");
  return result;
}

export function toLegacyRegion(region: Region): LegacyRegion {
  if (!isValidRegion(region)) throw new Error("INVALID_REGION");
  return {
    page: region.page,
    x: region.x * 100,
    y: region.y * 100,
    w: region.width * 100,
    h: region.height * 100,
  };
}

export function isValidRegion(region: Region): boolean {
  return (
    Number.isInteger(region.page) &&
    region.page >= 1 &&
    [region.x, region.y, region.width, region.height].every(Number.isFinite) &&
    region.x >= 0 &&
    region.y >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.x + region.width <= 1 + Number.EPSILON &&
    region.y + region.height <= 1 + Number.EPSILON
  );
}

export function pointInPage(
  clientX: number,
  clientY: number,
  bounds: Pick<DOMRect, "left" | "top" | "width" | "height">,
) {
  if (bounds.width <= 0 || bounds.height <= 0) throw new Error("INVALID_PAGE_SIZE");
  return {
    x: Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width)),
    y: Math.max(0, Math.min(1, (clientY - bounds.top) / bounds.height)),
  };
}

export function regionFromPoints(
  page: number,
  start: { x: number; y: number },
  end: { x: number; y: number },
): Region {
  return {
    page,
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

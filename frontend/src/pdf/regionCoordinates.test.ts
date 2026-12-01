import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  fromLegacyRegion,
  isValidRegion,
  pointInPage,
  regionFromPoints,
  toLegacyRegion,
} from "./regionCoordinates.ts";

test("legacy coordinates round trip without reinterpreting their scale", () => {
  const legacy = { page: 2, x: 10, y: 20, w: 30, h: 40 };
  const region = fromLegacyRegion(legacy);
  assert.deepEqual(region, { page: 2, x: 0.1, y: 0.2, width: 0.3, height: 0.4 });
  assert.deepEqual(toLegacyRegion(region), legacy);
});

test("point bounds and reversed drags are normalized", () => {
  const bounds = { left: 100, top: 50, width: 200, height: 100 };
  assert.deepEqual(pointInPage(0, 1000, bounds), { x: 0, y: 1 });
  assert.deepEqual(regionFromPoints(3, { x: 1, y: 1 }, { x: 0, y: 0 }), {
    page: 3,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
  });
  assert.throws(() => pointInPage(0, 0, { ...bounds, width: 0 }));
});

test("rejects invalid pages, zero sizes, nonfinite values and overflow", () => {
  const valid = { page: 1, x: 0, y: 0, width: 1, height: 1 };
  assert.equal(isValidRegion(valid), true);
  assert.equal(isValidRegion({ ...valid, page: 0 }), false);
  assert.equal(isValidRegion({ ...valid, width: 0 }), false);
  assert.equal(isValidRegion({ ...valid, x: NaN }), false);
  assert.equal(isValidRegion({ ...valid, x: 0.01 }), false);
  assert.throws(() => fromLegacyRegion({ page: 1, x: 99, y: 0, w: 2, h: 5 }));
});

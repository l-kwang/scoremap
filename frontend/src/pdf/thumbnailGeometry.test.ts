import { strict as assert } from "node:assert";
import { test } from "node:test";
import { thumbnailGeometry } from "./thumbnailGeometry.ts";

test("crop uses the rotated viewport and centers without distortion", () => {
  const region = { page: 2, x: 0.25, y: 0.1, width: 0.5, height: 0.2 };
  const result = thumbnailGeometry(400, 200, region, 100, 50, 2);
  assert.equal(result.pixelWidth, 200);
  assert.equal(result.pixelHeight, 100);
  assert.deepEqual(result.clip, { x: 0, y: 30, width: 200, height: 40 });
  assert.deepEqual(result.transform, [1, 0, 0, 1, -100, 10]);
});

test("DPR is capped and invalid dimensions or bounds are rejected", () => {
  const region = { page: 1, x: 0, y: 0, width: 1, height: 1 };
  assert.equal(thumbnailGeometry(100, 100, region, 10, 10, 3).pixelWidth, 20);
  assert.throws(() => thumbnailGeometry(0, 100, region, 10, 10, 1));
  assert.throws(() => thumbnailGeometry(100, 100, { ...region, x: 1 }, 10, 10, 1));
});

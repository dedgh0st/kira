import test from "node:test";
import assert from "node:assert/strict";
import { bounds, defaults, frame, transform } from "../lib/paint.ts";

function shape(tool, coords) {
  return { ...defaults(tool), tool, points: coords.map(([x, y]) => ({ x, y })) };
}

test("Redaction covers fractional edge pixels in every direction", () => {
  for (const corners of [
    [
      [0, 0],
      [99.5, 39.1],
    ],
    [
      [99.5, 39.1],
      [0, 0],
    ],
    [
      [0, 39.1],
      [99.5, 0],
    ],
  ]) {
    assert.deepEqual(bounds(shape("Redact", corners)), { x: 0, y: 0, w: 100, h: 40 });
  }
});

test("Nested crops preserve source coordinates for move, resize and undo", () => {
  const img = { width: 500, height: 320 };
  const first = shape("Crop", [
    [20, 20],
    [400, 280],
  ]);
  const next = shape("Crop", [
    [300, 200],
    [40, 50],
  ]);
  const pen = shape("Pen", [
    [60, 60],
    [80, 100],
    [90, 70],
  ]);
  const box = frame(img, [first, next, pen]);
  assert.deepEqual(box, { x: 40, y: 50, w: 260, h: 150 });
  const moved = transform(pen, { x: 60, y: 60 }, { x: 0, y: 0 }, false, box);
  assert.deepEqual(bounds(moved), { x: 40, y: 50, w: 30, h: 40 });
  const resized = transform(moved, { x: 70, y: 90 }, { x: 100, y: 130 }, true, box);
  assert.deepEqual(resized.points, [
    { x: 40, y: 50 },
    { x: 80, y: 130 },
    { x: 100, y: 70 },
  ]);
  assert.deepEqual(bounds(pen), { x: 60, y: 60, w: 30, h: 40 });
  assert.deepEqual(frame(img, [first]), bounds(first));
  assert.deepEqual(frame(img, []), { x: 0, y: 0, w: 500, h: 320 });
});

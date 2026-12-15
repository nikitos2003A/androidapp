import { test } from "node:test";
import assert from "node:assert/strict";
import { frameCrop, moveFrame, exportRatios, centered } from "../framing.ts";
import { crc32, imageZip } from "../imageArchive.ts";

test("All six export ratios use integer pixels inside both portrait and landscape images", () => {
  for (const [w, h] of [[1440, 900], [900, 1440], [1025, 1023]]) {
    for (const ratio of exportRatios) {
      const [x, y] = ratio.split(":").map(Number);
      for (const focus of [centered, { x: 0, y: 1 }, { x: 7, y: -3 }]) {
        const c = frameCrop(w, h, ratio, focus);
        assert.equal(c.width * y, c.height * x);
        assert.ok(Object.values(c).every(Number.isInteger));
        assert.ok(c.originX >= 0 && c.originX + c.width <= w);
        assert.ok(c.originY >= 0 && c.originY + c.height <= h);
      }
    }
  }
  assert.throws(() => frameCrop(3, 5, "9:16"), /слишком маленькое/);
});

test("Dragging converts points to crop offsets and clamps at image edges", () => {
  const focus = moveFrame(centered, 25, -25, 0.5, 200, 200);
  assert.deepEqual(focus, { x: 0.25, y: 0.75 });
  assert.deepEqual(moveFrame(centered, 900, -900, 1, 200, 0), { x: 0, y: 0.5 });
  assert.equal(frameCrop(1200, 800, "1:1", focus).originX, 100);
});

test("Multi-format ZIP has a valid CRC and central directory with named files", () => {
  const raw = Buffer.from("123456789");
  assert.equal(crc32(raw), 0xcbf43926);
  const bytes = Buffer.from(imageZip([
    { name: "Luma-9x16.jpg", data: raw },
    { name: "Luma-4x5.jpg", data: Buffer.from([1, 2, 3]) },
  ]));
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  assert.equal(bytes.readUInt32LE(14), 0xcbf43926);
  assert.equal(bytes.readUInt32LE(bytes.length - 22), 0x06054b50);
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 2);
  const dir = bytes.readUInt32LE(bytes.length - 6);
  assert.equal(bytes.readUInt32LE(dir), 0x02014b50);
  assert.equal(bytes.toString("ascii", dir + 46, dir + 46 + 13), "Luma-9x16.jpg");
  assert.throws(() => imageZip([{ name: "../escape.jpg", data: raw }]));
});

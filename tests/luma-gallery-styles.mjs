import { test } from "node:test";
import assert from "node:assert/strict";
import { activeGalleryRecord, galleryFilename, galleryLifetimeMs, isGalleryOwner, parseGalleryFilename, planGalleryCleanup } from "../galleryRetention.ts";
import { composeStylePrompt, stylePresets } from "../lumaStyles.ts";

const t0 = Date.UTC(2026, 11, 16, 3, 0);
const first = galleryFilename(t0, 1440, 900, "9:16", "abc123xyz");
const second = galleryFilename(t0 + 1_000, 900, 1440, "2:3", "qwe123rty");
test("A saved image expires at the exact 48-hour boundary", () => {
  const r = parseGalleryFilename(first);
  assert.equal(r.expiresAt, t0 + 48 * 60 * 60_000);
  assert.equal(r.ratio, "9:16");
  assert.equal(activeGalleryRecord(r, t0 + galleryLifetimeMs - 1), true);
  assert.equal(activeGalleryRecord(r, t0 + galleryLifetimeMs), false);
});
test("Reopening prunes independently by recorded creation time", () => {
  const mixed = [second, first, "unexpected-file.png"];
  const before = planGalleryCleanup(mixed, t0 + 1000);
  assert.deepEqual(before.recent.map((r) => r.name), [second, first]);
  assert.equal(before.nextExpiry, t0 + galleryLifetimeMs);
  const reopened = planGalleryCleanup(mixed, t0 + galleryLifetimeMs);
  assert.deepEqual(reopened.expired.map((r) => r.name), [first]);
  assert.deepEqual(reopened.recent.map((r) => r.name), [second]);
  const later = planGalleryCleanup(mixed, t0 + galleryLifetimeMs + 1000);
  assert.equal(later.recent.length, 0);
  assert.equal(later.nextExpiry, undefined);
});
test("The storage policy validates owner and file paths", () => {
  assert.equal(isGalleryOwner("3f01ce22-8984-4216-9aa4-a46506cd2625"), true);
  assert.equal(isGalleryOwner("../another-account"), false);
  assert.equal(parseGalleryFilename("../" + first), undefined);
  assert.throws(() => galleryFilename(t0, 9, 900, "1:1", "abc123"));
  assert.equal(activeGalleryRecord(parseGalleryFilename(first), t0 - 120_000), false);
});
test("25 style options are unique and include all legacy choices", () => {
  assert.equal(stylePresets.length, 25);
  assert.equal(new Set(stylePresets.map((s) => s.id)).size, 25);
  for (const label of ["Авто", "Фото", "Аниме", "3D", "Акварель"])
    assert.ok(stylePresets.some((s) => s.label === label));
});
test("Auto keeps the description; named styles append a bounded, distinct hint", () => {
  assert.equal(composeStylePrompt("  Луна  ", "auto"), "Луна");
  assert.equal(composeStylePrompt("", "auto"), "");
  const full = "Л".repeat(2000);
  for (const { id } of stylePresets.filter((s) => s.id !== "auto")) {
    const prompt = composeStylePrompt(full, id);
    assert.ok(prompt.startsWith(full + "\nСтиль: "));
    assert.ok(prompt.length < 3000);
  }
  assert.notEqual(composeStylePrompt("Луна", "pixel"), composeStylePrompt("Луна", "photo"));
});

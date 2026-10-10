import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_PHOTO_BYTES, PHOTO_MAX_EDGE, photoFits, photoResize } from "./photo-limits";

describe("photoResize", () => {
  it("shrinks a 12 MP landscape photo by its width", () => {
    assert.deepEqual(photoResize(4032, 3024), { width: PHOTO_MAX_EDGE });
  });

  it("shrinks a portrait photo by its height", () => {
    assert.deepEqual(photoResize(3024, 4032), { height: PHOTO_MAX_EDGE });
  });

  it("shrinks a square crop", () => {
    assert.deepEqual(photoResize(3024, 3024), { width: PHOTO_MAX_EDGE });
  });

  it("leaves a photo that's already small enough", () => {
    assert.equal(photoResize(1200, 900), null);
    assert.equal(photoResize(PHOTO_MAX_EDGE, PHOTO_MAX_EDGE), null);
  });

  it("leaves sizes it can't trust alone", () => {
    assert.equal(photoResize(0, 0), null);
    assert.equal(photoResize(Number.NaN, 4000), null);
  });
});

describe("photoFits", () => {
  it("refuses a photo still over the limit", () => {
    assert.equal(photoFits(MAX_PHOTO_BYTES + 1), false);
  });

  it("takes one at or under it, or of unknown size", () => {
    assert.equal(photoFits(MAX_PHOTO_BYTES), true);
    assert.equal(photoFits(450_000), true);
    assert.equal(photoFits(null), true);
  });
});

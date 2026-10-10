import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { localeChanges } from "./owner-locale";

describe("localeChanges", () => {
  it("fills a zone and language the owner never had (declined notifications)", () => {
    assert.deepEqual(
      localeChanges({ timezone: null, language: null }, { timezone: "Africa/Casablanca", language: "ar" }),
      { timezone: "Africa/Casablanca", language: "ar" },
    );
  });

  it("writes nothing when the device matches what's saved", () => {
    assert.deepEqual(
      localeChanges({ timezone: "Europe/Paris", language: "fr" }, { timezone: "Europe/Paris", language: "fr" }),
      {},
    );
  });

  it("writes only what changed", () => {
    assert.deepEqual(
      localeChanges({ timezone: "Europe/Paris", language: "fr" }, { timezone: "Europe/Paris", language: "en" }),
      { language: "en" },
    );
    assert.deepEqual(
      localeChanges({ timezone: "Europe/Paris", language: "fr" }, { timezone: "America/New_York", language: "fr" }),
      { timezone: "America/New_York" },
    );
  });

  it("ignores a zone that isn't a real IANA zone and a language PETTO doesn't speak", () => {
    assert.deepEqual(
      localeChanges({ timezone: "Europe/Paris", language: "fr" }, { timezone: "Mars/Olympus", language: "de" }),
      {},
    );
    assert.deepEqual(localeChanges({ timezone: null, language: null }, { timezone: "", language: null }), {});
  });

  it("never clears what's saved when the device sends nothing", () => {
    assert.deepEqual(localeChanges({ timezone: "Asia/Tokyo", language: "en" }, {}), {});
  });
});

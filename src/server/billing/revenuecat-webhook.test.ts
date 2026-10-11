import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAuthorizedWebhook } from "./revenuecat-webhook";

const SECRET = "rc-webhook-3f2a9c1b8d7e6f50";

describe("isAuthorizedWebhook", () => {
  it("accepts the shared secret, as it is or as a Bearer token", () => {
    assert.equal(isAuthorizedWebhook(SECRET, SECRET), true);
    assert.equal(isAuthorizedWebhook(`Bearer ${SECRET}`, SECRET), true);
    assert.equal(isAuthorizedWebhook(`bearer ${SECRET}`, SECRET), true);
    assert.equal(isAuthorizedWebhook(SECRET, `Bearer ${SECRET}`), true);
  });

  it("refuses a missing or wrong header", () => {
    assert.equal(isAuthorizedWebhook(null, SECRET), false);
    assert.equal(isAuthorizedWebhook("", SECRET), false);
    assert.equal(isAuthorizedWebhook(`${SECRET}x`, SECRET), false);
    assert.equal(isAuthorizedWebhook("Bearer ", SECRET), false);
    assert.equal(isAuthorizedWebhook(SECRET.toUpperCase(), SECRET), false);
  });

  it("refuses everything when the server has no secret, or one too short to trust", () => {
    assert.equal(isAuthorizedWebhook(SECRET, undefined), false);
    assert.equal(isAuthorizedWebhook("", ""), false);
    assert.equal(isAuthorizedWebhook("short", "short"), false);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { alertGroup, errorFingerprint, failureTags } from "./alert-group";

describe("alertGroup", () => {
  it("puts every job a reminder depends on under reminders", () => {
    for (const job of ["plan-care-reminders", "deliver-care-reminder", "mark-missed-care", "remind-health-entry"]) {
      assert.equal(alertGroup(job), "reminders", job);
    }
  });

  it("puts every job that calls the AI under ai", () => {
    for (const job of [
      "parse-pet-description",
      "describe-pet-photo",
      "polish-voice-description",
      "generate-routine",
      "assistant-reply",
      "read-pet-documents",
      "pet-intake",
      "apply-pet-intake",
    ]) {
      assert.equal(alertGroup(job), "ai", job);
    }
  });

  it("puts the jobs that change an owner's plan under billing", () => {
    assert.equal(alertGroup("apply-billing-event"), "billing");
    assert.equal(alertGroup("petto-expire-entitlements"), "billing");
    assert.equal(alertGroup("sync-billing-customer"), "billing");
  });

  it("puts RevenueCat's webhook and the billing routes under billing", () => {
    assert.equal(alertGroup("api POST /api/webhooks/revenuecat"), "billing");
    assert.equal(alertGroup("api POST /api/billing/sync"), "billing");
    assert.equal(alertGroup("api GET /api/billing/entitlement"), "billing");
    assert.equal(alertGroup("api POST /api/webhooks/clerk"), "api");
  });

  it("reads Inngest's function ids and failure handlers too", () => {
    assert.equal(alertGroup("petto-deliver-care-reminder"), "reminders");
    assert.equal(alertGroup("petto-assistant-reply-failure"), "ai");
  });

  it("puts routes under api and everything else under other", () => {
    assert.equal(alertGroup("api GET /api/pets"), "api");
    assert.equal(alertGroup("api"), "api");
    assert.equal(alertGroup("purge-idempotency-keys"), "other");
    assert.equal(alertGroup("sync-clerk-user"), "other");
  });
});

describe("errorFingerprint", () => {
  it("groups the same failure for different ids", () => {
    const a = errorFingerprint("pet-intake", "Error", "Pet 3f2a1b4c-1111-4a2b-9c3d-0123456789ab not found");
    const b = errorFingerprint("pet-intake", "Error", "Pet 9e8d7c6b-2222-4f3e-8d2c-ba9876543210 not found");
    assert.deepEqual(a, b);
  });

  it("takes Clerk ids and counts out", () => {
    assert.deepEqual(
      errorFingerprint("api GET /api/me", "Error", "user_2abcXYZ timed out after 3000 ms"),
      errorFingerprint("api GET /api/me", "Error", "user_9zzQ timed out after 12 ms"),
    );
  });

  it("keeps different failures apart", () => {
    assert.notDeepEqual(
      errorFingerprint("pet-intake", "Error", "Pet not found"),
      errorFingerprint("pet-intake", "TypeError", "Pet not found"),
    );
    assert.notDeepEqual(
      errorFingerprint("pet-intake", "Error", "Pet not found"),
      errorFingerprint("apply-pet-intake", "Error", "Pet not found"),
    );
  });
});

describe("failureTags", () => {
  it("keeps the ids and the reminder key", () => {
    assert.deepEqual(
      failureTags({ intakeId: "i1", petId: "p1", reminderKey: "plan:2026-10-10:09:00", remindAt: "2026-10-10T08:00:00Z" }),
      { intakeId: "i1", petId: "p1", reminderKey: "plan:2026-10-10:09:00" },
    );
  });

  it("never passes on what an owner typed", () => {
    assert.deepEqual(failureTags({ description: "my dog Max", transcript: "…", text: "hello", jobId: "j1" }), {
      jobId: "j1",
    });
  });

  it("drops odd values and odd input", () => {
    assert.deepEqual(failureTags({ petId: 42, userId: "x".repeat(200) }), {});
    assert.deepEqual(failureTags(null), {});
    assert.deepEqual(failureTags("petId"), {});
  });
});

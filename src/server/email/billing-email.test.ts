import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANGUAGES } from "../language";
import { billingEmailKind, receiptNumber, renderBillingEmail, type BillingEmailInput, type BillingEmailKind } from "./billing-email";

const KINDS: BillingEmailKind[] = ["welcome", "trialStarted", "resubscribed", "renewed", "canceled", "ended"];

function input(overrides: Partial<BillingEmailInput> = {}): BillingEmailInput {
  return {
    kind: "welcome",
    language: "en",
    firstName: "Sam",
    timeZone: "Europe/Paris",
    period: "annual",
    occurredAt: "2026-10-11T10:00:00.000Z",
    periodEnd: "2027-10-11T10:00:00.000Z",
    receiptId: "mock_subscribe_3f2a9c1b-0000-4000-8000-00000000abcd",
    mock: true,
    ...overrides,
  };
}

describe("billingEmailKind", () => {
  it("welcomes a first start and welcomes back a later one", () => {
    assert.equal(billingEmailKind("subscription.started", false), "welcome");
    assert.equal(billingEmailKind("subscription.started", true), "resubscribed");
  });

  it("maps the other events, and sends nothing for a development reset", () => {
    assert.equal(billingEmailKind("trial.started", false), "trialStarted");
    assert.equal(billingEmailKind("renewed", true), "renewed");
    assert.equal(billingEmailKind("canceled", true), "canceled");
    assert.equal(billingEmailKind("expired", true), "ended");
    assert.equal(billingEmailKind("reset", true), null);
  });

  it("sends nothing for renewal turned back on, a grace period or a state read from the store", () => {
    assert.equal(billingEmailKind("uncanceled", true), null);
    assert.equal(billingEmailKind("extended", true), null);
    assert.equal(billingEmailKind("synced", false), null);
  });
});

describe("renderBillingEmail", () => {
  it("renders every kind in every language, with a subject, HTML and text", () => {
    for (const language of LANGUAGES) {
      for (const kind of KINDS) {
        const email = renderBillingEmail(input({ language, kind }));
        assert.ok(email.subject.length > 5, `${language} ${kind} subject`);
        assert.ok(email.html.includes(`lang="${language}"`), `${language} ${kind} lang`);
        assert.ok(email.text.length > 50, `${language} ${kind} text`);
        assert.ok(!/undefined|NaN|\[object/.test(email.html + email.text), `${language} ${kind} has a gap`);
      }
    }
  });

  it("writes in the owner's language", () => {
    assert.equal(renderBillingEmail(input({ language: "en" })).subject, "Welcome to PETTO Plus");
    assert.equal(renderBillingEmail(input({ language: "fr" })).subject, "Bienvenue dans PETTO Plus");
    assert.equal(renderBillingEmail(input({ language: "ar" })).subject, "مرحبًا بك في PETTO Plus");
    assert.match(renderBillingEmail(input({ language: "fr" })).text, /^Bonjour Sam,$/m);
  });

  it("lays Arabic out right to left and the others left to right", () => {
    const ar = renderBillingEmail(input({ language: "ar" })).html;
    assert.match(ar, /<html lang="ar" dir="rtl">/);
    assert.match(ar, /text-align:right/);
    assert.match(renderBillingEmail(input({ language: "en" })).html, /<html lang="en" dir="ltr">/);
  });

  it("puts a receipt on purchases only", () => {
    for (const kind of ["welcome", "trialStarted", "resubscribed", "renewed"] as const) {
      assert.match(renderBillingEmail(input({ kind })).text, /Your receipt\nReceipt number: PT-/, kind);
    }
    for (const kind of ["canceled", "ended"] as const) {
      assert.doesNotMatch(renderBillingEmail(input({ kind })).text, /Your receipt/, kind);
    }
  });

  it("shows the plan, its price and its period on the receipt, in the owner's time zone", () => {
    const text = renderBillingEmail(input()).text;
    assert.match(text, /Plan: PETTO Plus, annual/);
    assert.match(text, /Amount: \$29\.99/);
    assert.match(text, /Billing period: Oct 11, 2026 – Oct 11, 2027/);
    const monthly = renderBillingEmail(input({ period: "monthly", periodEnd: "2026-11-11T10:00:00.000Z" })).text;
    assert.match(monthly, /Amount: \$3\.99/);
    // Just before midnight in Tokyo is already the next day there.
    const tokyo = renderBillingEmail(input({ timeZone: "Asia/Tokyo", occurredAt: "2026-10-11T16:00:00.000Z" })).text;
    assert.match(tokyo, /Date: Oct 12, 2026/);
  });

  it("charges nothing today on a trial and says when the trial ends", () => {
    const text = renderBillingEmail(input({ kind: "trialStarted", periodEnd: "2026-10-18T10:00:00.000Z" })).text;
    assert.match(text, /free until Oct 18, 2026/);
    assert.match(text, /Amount: \$0\.00 today, then \$29\.99 on Oct 18, 2026/);
  });

  it("says a test purchase took no payment, and a real one went through the store", () => {
    assert.match(renderBillingEmail(input({ mock: true })).text, /Payment: Test purchase: no payment was taken/);
    const real = renderBillingEmail(input({ mock: false })).text;
    assert.match(real, /Payment: Charged through your App Store or Google Play account/);
    assert.doesNotMatch(real, /still testing payments/);
  });

  it("shows what the store charged, in its currency, written the owner's way", () => {
    const eur = { amount: 34.99, currency: "EUR" };
    assert.match(renderBillingEmail(input({ mock: false, price: eur })).text, /Amount: €34\.99/);
    assert.match(renderBillingEmail(input({ mock: false, language: "fr", price: eur })).text, /34,99\s€/);
    assert.match(renderBillingEmail(input({ mock: false, language: "ar", price: eur })).text, /34\.99/);
  });

  it("tells a cancelled owner until when they keep Plus, and that everything stays", () => {
    const text = renderBillingEmail(input({ kind: "canceled", periodEnd: "2026-11-11T10:00:00.000Z" })).text;
    assert.match(text, /You keep Plus until Nov 11, 2026/);
    assert.match(text, /every pet, care plan and reminder stays/);
  });

  it("starts with a hidden preview line holding the message, before the logo's tagline", () => {
    const html = renderBillingEmail(input({ kind: "canceled", periodEnd: "2026-11-11T10:00:00.000Z" })).html;
    const preview = html.indexOf("display:none");
    assert.ok(preview > 0 && preview < html.indexOf("Know what your pet needs today"));
    assert.match(html.slice(preview, preview + 400), /Renewal is off/);
  });

  it("escapes the owner's name in the HTML", () => {
    const html = renderBillingEmail(input({ firstName: '<script>alert("x")</script>' })).html;
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
  });

  it("greets without a name when there is none", () => {
    assert.match(renderBillingEmail(input({ firstName: null })).text, /^Hi,$/m);
    assert.match(renderBillingEmail(input({ firstName: "  ", language: "ar" })).text, /^مرحبًا،$/m);
  });

  it("makes short receipt numbers from event ids", () => {
    assert.equal(receiptNumber("mock_subscribe_3f2a9c1b-0000-4000-8000-00000000abcd"), "PT-0000ABCD");
  });
});

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

const KEYS = [
  "AUTH_DELIVERY",
  "EMAIL_FROM",
  "MAILGUN_API_KEY",
  "MAILGUN_DOMAIN",
  "MAILGUN_BASE_URL",
  "RESEND_API_KEY",
] as const;

const saved: Partial<Record<(typeof KEYS)[number], string | undefined>> = {};

function stashEnv() {
  for (const k of KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
}

function restoreEnv() {
  for (const k of KEYS) {
    const v = saved[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

describe("email provider selection", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("prefers Mailgun when MAILGUN_* and EMAIL_FROM are set", async () => {
    stashEnv();
    process.env.EMAIL_FROM = "NFL Challenge <postmaster@mg.example.com>";
    process.env.MAILGUN_API_KEY = "test-key-not-real";
    process.env.MAILGUN_DOMAIN = "sandbox.mailgun.org";
    process.env.RESEND_API_KEY = "re_also_set";

    const { preferredEmailProvider, emailDeliveryConfigured } = await import("./email");
    assert.equal(preferredEmailProvider(), "mailgun");
    assert.equal(emailDeliveryConfigured(), true);
  });

  it("falls back to Resend when Mailgun unset", async () => {
    stashEnv();
    process.env.EMAIL_FROM = "NFL Challenge <noreply@example.com>";
    process.env.RESEND_API_KEY = "re_test_not_real";

    // Re-import is cached — call preferred after env set on already-loaded module
    // Functions read process.env at call time, so cached module is fine.
    const { preferredEmailProvider } = await import("./email");
    assert.equal(preferredEmailProvider(), "resend");
  });

  it("returns null when AUTH_DELIVERY=screen", async () => {
    stashEnv();
    process.env.AUTH_DELIVERY = "screen";
    process.env.EMAIL_FROM = "NFL Challenge <postmaster@mg.example.com>";
    process.env.MAILGUN_API_KEY = "test-key-not-real";
    process.env.MAILGUN_DOMAIN = "sandbox.mailgun.org";

    const { preferredEmailProvider, emailDeliveryConfigured } = await import("./email");
    assert.equal(preferredEmailProvider(), null);
    assert.equal(emailDeliveryConfigured(), false);
  });
});

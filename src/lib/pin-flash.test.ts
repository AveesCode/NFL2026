import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("pin flash contract", () => {
  it("payload must carry pin, email, and sessionToken", () => {
    const payload = {
      pin: "042891",
      email: "avinash@example.com",
      message: "Registered. Copy and save this 6-digit login PIN.",
      emailDelivered: false,
      sessionToken: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    };
    assert.match(payload.pin, /^\d{6}$/);
    assert.ok(payload.email.includes("@"));
    assert.ok(payload.sessionToken.length >= 8);
  });

  it("round-trips through base64url JSON (cookie-safe)", () => {
    const payload = {
      pin: "123456",
      email: "a@b.com",
      message: "PIN reset — copy this login PIN.",
      emailDelivered: false,
      sessionToken: "tok-12345678",
    };
    const raw = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as typeof payload;
    assert.equal(parsed.pin, payload.pin);
    assert.equal(parsed.sessionToken, payload.sessionToken);
    assert.equal(parsed.message, payload.message);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("pin flash contract", () => {
  it("payload must carry a 6-digit pin and email for /join/pin", () => {
    const payload = {
      pin: "042891",
      email: "avinash@example.com",
      message: "Registered. Copy and save this 6-digit login PIN.",
      emailDelivered: false,
    };
    assert.match(payload.pin, /^\d{6}$/);
    assert.ok(payload.email.includes("@"));
    assert.equal(payload.emailDelivered, false);
  });

  it("round-trips through encodeURIComponent JSON (cookie-safe)", () => {
    const payload = {
      pin: "123456",
      email: "a@b.com",
      message: "PIN reset — copy this login PIN.",
      emailDelivered: false,
    };
    const raw = encodeURIComponent(JSON.stringify(payload));
    const parsed = JSON.parse(decodeURIComponent(raw)) as typeof payload;
    assert.equal(parsed.pin, payload.pin);
    assert.equal(parsed.message, payload.message);
  });
});

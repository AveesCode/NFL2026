import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generatePin,
  hashPin,
  isValidPinFormat,
  normalizePin,
  PIN_LENGTH,
  verifyPin,
} from "./pin";

describe("pin helpers", () => {
  it("generatePin always returns a zero-padded 6-digit string", () => {
    for (let i = 0; i < 40; i += 1) {
      const pin = generatePin();
      assert.equal(pin.length, PIN_LENGTH);
      assert.ok(isValidPinFormat(pin));
    }
  });

  it("normalizePin strips spaces and non-digits", () => {
    assert.equal(normalizePin(" 12 34 56 "), "123456");
    assert.equal(normalizePin("12-34-56"), "123456");
  });

  it("hashPin / verifyPin round-trip (including leading zeros)", async () => {
    const pins = ["000000", "012345", "999999", generatePin()];
    for (const pin of pins) {
      const hash = await hashPin(pin);
      assert.ok(hash.startsWith("$2"));
      assert.equal(await verifyPin(pin, hash), true);
      assert.equal(await verifyPin(normalizePin(` ${pin} `), hash), true);
      assert.equal(await verifyPin("111111" === pin ? "222222" : "111111", hash), false);
    }
  });

  it("verifyPin rejects malformed input", async () => {
    const hash = await hashPin("424242");
    assert.equal(await verifyPin("42424", hash), false);
    assert.equal(await verifyPin("4242427", hash), false);
    assert.equal(await verifyPin("", hash), false);
  });

  it("AUTH_PEPPER mismatch fails verify (documents env consistency requirement)", async () => {
    const pin = "565656";
    process.env.AUTH_PEPPER = "pepper-a";
    const hash = await hashPin(pin);
    process.env.AUTH_PEPPER = "pepper-b";
    assert.equal(await verifyPin(pin, hash), false);
    process.env.AUTH_PEPPER = "pepper-a";
    assert.equal(await verifyPin(pin, hash), true);
    delete process.env.AUTH_PEPPER;
  });
});

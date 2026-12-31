import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidEmail, normalizeEmail } from "./otp";

describe("email helpers", () => {
  it("normalizeEmail trims and lowercases", () => {
    assert.equal(normalizeEmail("  Alex.Rivera@Gmail.COM "), "alex.rivera@gmail.com");
  });

  it("isValidEmail accepts common addresses", () => {
    assert.equal(isValidEmail("a@b.co"), true);
    assert.equal(isValidEmail("user+tag@company.com"), true);
  });

  it("isValidEmail rejects junk", () => {
    assert.equal(isValidEmail("not-an-email"), false);
    assert.equal(isValidEmail(""), false);
    assert.equal(isValidEmail("a@b"), false);
  });
});

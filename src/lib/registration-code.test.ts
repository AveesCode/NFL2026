import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateRegistrationCode,
  isValidRegistrationCodeFormat,
  normalizeRegistrationCode,
} from "./registration-code";

describe("registration-code helpers", () => {
  it("normalize strips spaces/dashes and uppercases", () => {
    assert.equal(normalizeRegistrationCode(" nfl-ab12cd "), "NFLAB12CD");
    assert.equal(normalizeRegistrationCode("NFL-AB12CD"), "NFLAB12CD");
  });

  it("generateRegistrationCode returns NFL- prefix + 6 chars", () => {
    const code = generateRegistrationCode();
    assert.match(code, /^NFL-[A-Z0-9]{6}$/);
    assert.equal(isValidRegistrationCodeFormat(code), true);
  });

  it("rejects empty / short codes", () => {
    assert.equal(isValidRegistrationCodeFormat(""), false);
    assert.equal(isValidRegistrationCodeFormat("ab"), false);
  });
});

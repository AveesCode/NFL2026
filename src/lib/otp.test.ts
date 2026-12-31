import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidEmail, normalizeEmail } from "./otp";

describe("email helpers", () => {
  it("normalizeEmail trims and lowercases", () => {
    assert.equal(normalizeEmail("  Alex.Rivera@Gmail.COM "), "alex.rivera@gmail.com");
  });

  it("normalizeEmail strips zero-width spaces", () => {
    assert.equal(normalizeEmail("\u200balex@gmail.com"), "alex@gmail.com");
    assert.equal(normalizeEmail("alex\u200b@gmail.com"), "alex@gmail.com");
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

describe("leave→login email redirect contract", () => {
  it("documents the join URL shape Leave must use so prefill works", () => {
    const email = "avinash@example.com";
    const path = `/join?mode=login&email=${encodeURIComponent(email)}`;
    assert.equal(path, "/join?mode=login&email=avinash%40example.com");
    // A bare /join?mode=login&email=… while session cookie exists still redirects to /games;
    // Leave must clear the cookie first (leaveAction / leaveToLoginAction).
  });
});

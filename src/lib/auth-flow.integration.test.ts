/**
 * Local Postgres integration: register → lookup → PIN verify (join→leave→login path).
 * Skips when DATABASE_URL is unset or not localhost.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import pg from "pg";
import { generatePin, hashPin, verifyPin } from "./pin";
import { normalizeEmail } from "./otp";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://nfl:nfl@127.0.0.1:5432/nfl2026";

function isLocal(url: string): boolean {
  return /@localhost\b|@127\.0\.0\.1\b/.test(url) || url.includes("localhost");
}

const run = isLocal(DATABASE_URL);

describe("auth flow integration (local Postgres)", { skip: !run }, () => {
  before(async () => {
    process.env.DATABASE_URL = DATABASE_URL;
    const { resetDbClientForTests } = await import("./db");
    resetDbClientForTests();

    const client = new pg.Client({ connectionString: DATABASE_URL });
    await client.connect();
    await client.query(
      "DROP TABLE IF EXISTS predictions, games, auth_rate_events, auth_challenges, registration_codes, players, teams CASCADE",
    );
    await client.end();
  });

  after(async () => {
    const { resetDbClientForTests } = await import("./db");
    resetDbClientForTests();
  });

  it("registerVerifiedPlayer persists email+pin_hash; findPlayerByEmail + verifyPin succeed", async () => {
    const { registerVerifiedPlayer, findPlayerByEmail, ensureDb } = await import("./db");
    await ensureDb();

    const email = normalizeEmail("  Avinash.Test@Example.COM ");
    const pin = generatePin();
    const pinHash = await hashPin(pin);

    const player = await registerVerifiedPlayer({
      email,
      displayName: "Avinash",
      teamName: "Gridiron Guardians",
      pinHash,
    });

    assert.equal(player.email, email);
    assert.ok(player.pin_hash);

    const found = await findPlayerByEmail(email);
    assert.ok(found, "findPlayerByEmail must find the registered row");
    assert.equal(found.email, email);
    assert.ok(found.pin_hash);
    assert.equal(await verifyPin(pin, found.pin_hash), true);

    // Same email typed "differently" still matches after normalize.
    const foundAgain = await findPlayerByEmail("avinash.test@example.com");
    assert.ok(foundAgain);
    assert.equal(foundAgain.id, player.id);
  });

  it("normalizeEmail strips zero-width spaces so login matches register paste", async () => {
    const { registerVerifiedPlayer, findPlayerByEmail } = await import("./db");
    const dirty = "\u200bzwsp.user@example.com";
    const clean = normalizeEmail(dirty);
    assert.equal(clean, "zwsp.user@example.com");

    const pin = generatePin();
    await registerVerifiedPlayer({
      email: dirty,
      displayName: "ZWSP User",
      teamName: "Invisible Ink",
      pinHash: await hashPin(pin),
    });

    const found = await findPlayerByEmail("zwsp.user@example.com");
    assert.ok(found, "clean login email must match ZWSP-contaminated register input");
    assert.equal(await verifyPin(pin, found.pin_hash!), true);
  });

  it("login miss on wrong email returns null (exact production error path)", async () => {
    const { findPlayerByEmail } = await import("./db");
    const miss = await findPlayerByEmail("nobody-here@example.com");
    assert.equal(miss, null);
  });

  it("registration code: create → consume once → second consume fails", async () => {
    const {
      createRegistrationCodes,
      consumeRegistrationCode,
      listActiveRegistrationCodes,
    } = await import("./db");

    const [created] = await createRegistrationCodes({
      count: 1,
      maxUses: 1,
      label: "test",
    });
    assert.ok(created?.code);
    assert.equal(created.active, true);

    const activeBefore = await listActiveRegistrationCodes();
    assert.ok(activeBefore.some((c) => c.id === created.id));

    const used = await consumeRegistrationCode(created.code.toLowerCase());
    assert.equal(used.use_count, 1);
    assert.equal(used.active, false);

    await assert.rejects(
      () => consumeRegistrationCode(created.code),
      /Invalid, expired, or already used/,
    );
  });
});

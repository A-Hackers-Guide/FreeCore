// Round 8 security audit: the encrypted Hidden album (vaultcrypto.js + vault.js).
//   - new vaults use 600 000 PBKDF2 iterations; the count is stored per vault
//     record and checked (a restored or tampered record can't ask for 1 or a
//     billion iterations, or use a short salt);
//   - old 310 000-iteration vaults (and records without a count) still open and
//     are re-encrypted to 600 000 on unlock, with the same key pair, so every
//     photo encrypted before the upgrade still opens;
//   - wrong passphrases slow down, the vault locks itself when idle or hidden,
//     and locking drops keys and every decrypted object URL / bitmap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Worker } from "node:worker_threads";
import * as vc from "../vaultcrypto.js";

const BASE = new URL("../", import.meta.url).href;
const src = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
function isolated(fn, data = null, ms = 8000) {
  return new Promise((resolve) => {
    const w = new Worker(`const { parentPort, workerData } = require("node:worker_threads");
      (async () => { try { const r = await (${fn})(workerData); parentPort.postMessage({ ok: true, r }); }
        catch (e) { parentPort.postMessage({ ok: false, err: String((e && e.stack) || e) }); } })();`,
      { eval: true, workerData: { base: BASE, data } });
    const t = setTimeout(() => { w.terminate(); resolve({ timeout: true }); }, ms);
    w.on("message", (m) => { clearTimeout(t); w.terminate(); resolve(m); });
    w.on("error", (e) => { clearTimeout(t); resolve({ ok: false, err: String(e) }); });
  });
}
const bytes = (s) => new TextEncoder().encode(s);

test("new vaults use 600 000 iterations, stored in the record", async () => {
  assert.equal(vc.ITER, 600000);
  assert.equal(vc.LEGACY_ITER, 310000);
  const { record } = await vc.createVault("correct horse battery");
  assert.equal(record.iter, 600000);
  assert.equal(vc.needsUpgrade(record), false);
  assert.equal(vc.unb64(record.salt).length, 16);
});

test("old vaults stay readable and are upgraded on unlock with the same key pair", async () => {
  const { record: old } = await vc.createVault("old pass phrase", 310000);
  const legacy = { ...old }; delete legacy.iter; // the oldest records had no count: 310 000 is assumed
  // a photo encrypted before the upgrade
  const { key, wrapped } = await vc.newItemKey(await vc.importPub(old));
  const ct = await vc.aesEncrypt(key, bytes("photo"));
  for (const rec of [old, legacy]) {
    assert.equal(vc.needsUpgrade(rec), true);
    assert.ok(await vc.openVault(rec, "old pass phrase"), "still opens");
    assert.equal(await vc.openAndUpgrade(rec, "wrong one"), null);
    const got = await vc.openAndUpgrade(rec, "old pass phrase");
    assert.ok(got && got.priv);
    const up = got.upgraded;
    assert.ok(up, "upgraded record returned");
    assert.equal(up.iter, 600000);
    assert.notEqual(up.salt, old.salt, "fresh salt");
    assert.notEqual(up.priv, old.priv);
    assert.equal(up.pub, old.pub, "same key pair");
    assert.equal(vc.needsUpgrade(up), false);
    const priv = await vc.openVault(up, "old pass phrase");
    assert.deepEqual(await vc.aesDecrypt(await vc.unwrapItemKey(priv, wrapped), ct), bytes("photo"), "photos from before the upgrade open");
    assert.equal(await vc.openVault(up, "wrong one"), null);
    const again = await vc.openAndUpgrade(up, "old pass phrase");
    assert.equal(again.upgraded, null, "nothing to do the second time");
  }
});

test("vault records with unsafe settings are refused, never run (no hang on a billion iterations)", async () => {
  const { record } = await vc.createVault("pass phrase 1", 100000);
  for (const iter of [1, 2000, 99999, 2.5, -1, "600000", 5000001]) {
    assert.equal(await vc.openVault({ ...record, iter }, "pass phrase 1"), null, "iter " + iter);
    assert.throws(() => vc.checkRecord({ ...record, iter }), /Unsupported/);
  }
  assert.equal(await vc.openVault({ ...record, salt: vc.b64(new Uint8Array(4)) }, "pass phrase 1"), null, "short salt");
  assert.equal(await vc.openVault({ ...record, priv: "AAAA" }, "pass phrase 1"), null, "truncated key box");
  assert.equal(await vc.openVault(null, "x"), null);
  const r = await isolated(`async ({ base, data }) => { const vc = await import(base + "vaultcrypto.js"); return await vc.openVault({ ...data, iter: 1e9 }, "pass phrase 1"); }`, record, 8000);
  assert.ok(!r.timeout, "a record asking for 1e9 iterations is refused at once");
  assert.equal(r.r, null);
  await assert.rejects(vc.createVault("pass phrase 1", 1000), /Unsupported/);
  await assert.rejects(vc.changePassphrase(record, "pass phrase 1", "new pass phrase", 10), /Unsupported/);
  const ch = await vc.changePassphrase(record, "pass phrase 1", "new pass phrase");
  assert.equal(ch.iter, 600000, "changing the passphrase also upgrades");
});

test("wrong passphrases slow down (backoff), capped at a minute", () => {
  assert.equal(vc.unlockDelay(0), 0);
  assert.equal(vc.unlockDelay(4), 0, "a few typos cost nothing");
  let last = 0;
  for (let f = 5; f < 20; f++) { const d = vc.unlockDelay(f); assert.ok(d >= last && d > 0 && d <= 60000, `f=${f} d=${d}`); last = d; }
  assert.equal(vc.unlockDelay(50), 60000);
});

test("auto-lock: idle timeout, hidden for a while, touch extends, stop is quiet", () => {
  let t = 1000; const locks = [];
  const a = vc.makeAutoLock({ idleMs: 300000, hiddenMs: 30000, now: () => t, onLock: (why) => locks.push(why) });
  a.tick(); assert.deepEqual(locks, [], "nothing while stopped");
  a.start();
  t += 299000; a.tick(); assert.deepEqual(locks, []);
  a.touch(); t += 299000; a.tick(); assert.deepEqual(locks, [], "touch extends");
  t += 2000; a.tick(); assert.deepEqual(locks, ["idle"]);
  assert.equal(a.active, false);
  a.start(); a.hidden(); t += 10000; a.visible(); assert.deepEqual(locks, ["idle"], "a short switch away is fine");
  a.hidden(); t += 31000; a.tick(); assert.deepEqual(locks, ["idle", "hidden"], "locks while hidden (timer)");
  a.start(); a.hidden(); t += 600000; a.visible(); assert.deepEqual(locks, ["idle", "hidden", "hidden"], "locks on return when timers were frozen");
  a.start(); a.pagehide(); assert.deepEqual(locks.at(-1), "pagehide");
  a.start(); a.stop(); t += 1e7; a.tick(); assert.equal(locks.length, 4);
});

test("vault.js wiring: auto-lock events, keys and decrypted URLs dropped, plaintext leftovers scrubbed, upgrade on unlock", () => {
  const v = src("vault.js");
  assert.match(v, /makeAutoLock\(/);
  assert.match(v, /addEventListener\("visibilitychange"/);
  assert.match(v, /addEventListener\("pagehide"/);
  const lock = v.slice(v.indexOf("export function lockVault"), v.indexOf("export function lockVault") + 900);
  assert.match(lock, /priv = null/); assert.match(lock, /itemKeys\.clear\(\)/);
  assert.match(lock, /dropURL\(/, "full-size decrypted object URLs (library LRU) are revoked");
  assert.match(lock, /emit\("vaultlock"/);
  assert.match(v, /openAndUpgrade\(/);
  assert.match(v, /unlockDelay\(/);
  assert.match(v, /async function scrubPlain\(/);
  assert.match(src("render.js"), /on\("vaultlock"/, "decoded bitmaps of encrypted photos are dropped");
  assert.match(src("viewer.js"), /on\("vaultlock"/, "the viewer closes encrypted photos on lock");
  assert.match(src("editor.js"), /on\("vaultlock"/, "the editor closes an encrypted photo on lock");
  assert.match(src("smart.js"), /onWhile\(page, "vaultlock"/, "Hidden page shows the lock screen again");
});

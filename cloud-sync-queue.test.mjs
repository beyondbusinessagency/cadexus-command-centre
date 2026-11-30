/**
 * Guards the cloud sync queue: a second save while a PUT is in flight must be
 * retried, and hydrate must not merge remote until unsynced local state is pushed
 * (otherwise deleted leads/customers come back from the account copy).
 *
 * Run: node --test cloud-sync-queue.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(root, "app.js"), "utf8");

test("syncCloud marks a pending retry instead of dropping when busy", () => {
  assert.match(source, /cloudSyncPending/);
  assert.match(
    source,
    /if \(cloudSyncBusy\) \{\s*cloudSyncPending = true;\s*return;/,
  );
  assert.match(source, /if \(cloudSyncPending\) scheduleCloudSync\(\)/);
});

test("persist marks cloudDirty so hydrate can detect unsynced local deletes", () => {
  assert.match(source, /cloudDirty = true/);
  assert.match(source, /cloudDirty = false/);
  const persistIdx = source.indexOf("function persist(silent)");
  const dirtyInPersist = source.indexOf("cloudDirty = true", persistIdx);
  assert.ok(dirtyInPersist > persistIdx, "persist must set cloudDirty");
});

test("hydrateCloud pushes unsynced local state before merging remote rows", () => {
  const hydrate = source.slice(source.indexOf("async function hydrateCloud()"));
  const pushGuard = hydrate.indexOf("if (cloudDirty || cloudSyncTimer)");
  const mergeCall = hydrate.indexOf("mergeCloudRecords(result.data.leads");
  assert.ok(pushGuard >= 0, "hydrate must check for unsynced local state");
  assert.ok(mergeCall > pushGuard, "push-before-merge must run before mergeCloudRecords");
  assert.match(hydrate, /await syncCloud\(\)/);
  assert.match(hydrate, /if \(cloudDirty\) return/);
});

test("hydrate finally flushes pending syncs blocked while hydrating", () => {
  const hydrate = source.slice(
    source.indexOf("async function hydrateCloud()"),
    source.indexOf("function setupCloudSync()"),
  );
  assert.match(hydrate, /if \(cloudSyncPending \|\| cloudDirty\) scheduleCloudSync\(\)/);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function compile(path) {
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    { exports, setTimeout, clearTimeout },
  );
  return exports;
}

const { WakeLockController, WAKE_LOCK_TIMEOUT_MS, isWakeLockSupported } = compile("../src/lib/wake-lock.ts");

function createFakeEnv() {
  let requests = 0;
  let releases = 0;
  const docListeners = new Map();
  const winListeners = new Map();

  const doc = {
    visibilityState: "visible",
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of docListeners.get(type) ?? []) fn();
    },
  };

  const win = {
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of winListeners.get(type) ?? []) fn();
    },
  };

  let activeSentinel = null;
  const nav = {
    wakeLock: {
      async request(type) {
        assert.equal(type, "screen");
        requests += 1;
        const releaseListeners = new Set();
        const sentinel = {
          released: false,
          async release() {
            if (sentinel.released) return;
            sentinel.released = true;
            releases += 1;
            for (const fn of releaseListeners) fn();
          },
          addEventListener(event, fn) {
            if (event === "release") releaseListeners.add(fn);
          },
          removeEventListener(event, fn) {
            if (event === "release") releaseListeners.delete(fn);
          },
        };
        activeSentinel = sentinel;
        return sentinel;
      },
    },
  };

  return {
    doc,
    win,
    nav,
    get requests() {
      return requests;
    },
    get releases() {
      return releases;
    },
    get activeSentinel() {
      return activeSentinel;
    },
  };
}

test("default timeout is 1 hour", () => {
  assert.equal(WAKE_LOCK_TIMEOUT_MS, 60 * 60 * 1000);
  assert.equal(isWakeLockSupported({}), false);
  assert.equal(isWakeLockSupported({ wakeLock: { request: async () => ({ release: async () => {} }) } }), true);
});

test("acquires wake lock, releases after idle timeout, and re-acquires on activity", async () => {
  const env = createFakeEnv();
  const states = [];
  const controller = new WakeLockController({
    timeoutMs: 30,
    onStateChange: (active) => states.push(active),
    nav: env.nav,
    doc: env.doc,
    win: env.win,
  });

  controller.enable();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.requests, 1);
  assert.equal(states.at(-1), true);

  // Wait for idle timeout to fire
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(env.releases, 1);
  assert.equal(states.at(-1), false);

  // Returning to visible after timeout does not re-acquire without user activity
  env.doc.emit("visibilitychange");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.requests, 1);

  // User interaction re-acquires the wake lock
  env.win.emit("pointerdown");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.requests, 2);
  assert.equal(states.at(-1), true);

  controller.dispose();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.releases, 2);
  assert.equal(states.at(-1), false);
});

test("re-acquires wake lock on visibilitychange when browser releases it on tab switch", async () => {
  const env = createFakeEnv();
  const controller = new WakeLockController({
    timeoutMs: 500,
    nav: env.nav,
    doc: env.doc,
    win: env.win,
  });

  controller.enable();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.requests, 1);

  // Simulate browser releasing wake lock when tab is hidden
  env.doc.visibilityState = "hidden";
  await env.activeSentinel.release();
  assert.equal(env.releases, 1);

  // Tab becomes visible again
  env.doc.visibilityState = "visible";
  env.doc.emit("visibilitychange");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(env.requests, 2);

  controller.dispose();
});

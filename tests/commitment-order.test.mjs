import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/commitment-order.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports });
const { moveCommitment } = exports;
const items = [{ id: "a", done: false, dueAt: "2026-12-01" }, { id: "done", done: true }, { id: "b", done: false }];
test("priority moves skip completed items and preserve their position and task data", () => {
  const moved = moveCommitment(items, "b", -1);
  assert.equal(moved.map((item) => item.id).join(), "b,done,a");
  assert.equal(moved[2].dueAt, items[0].dueAt);
  assert.equal(items[0].id, "a");
  assert.equal(moveCommitment(moved, "b", 1).map((item) => item.id).join(), "a,done,b");
});
test("moving beyond list boundaries or moving completed/missing items does nothing", () => {
  for (const [id, direction] of [["a", -1], ["b", 1], ["done", -1], ["missing", 1]]) {
    assert.equal(moveCommitment(items, id, direction), items);
  }
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
function compile(path) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports });
  return exports;
}
const { ReminderSchedule } = compile("../src/lib/reminder-schedule.ts");
const { spokenCheckInPrompt } = compile("../src/lib/prompts.ts");
const gap = 29 * 60_000;

test("completing the highest-priority item arms speech for the next item after check-in", () => {
  const schedule = new ReminderSchedule();
  const items = [{ id: "first", title: "First task", done: false }, { id: "next", title: "Next task", done: false }];
  schedule.setFocus(items[0].id, 0);
  schedule.checkIn();
  items[0].done = true;
  assert.equal(schedule.setFocus(items.find((item) => !item.done).id, 100_000), true);
  assert.equal(schedule.due(114_999), null);
  assert.notEqual(schedule.due(115_000), null);
  assert.match(spokenCheckInPrompt(items, "gentle"), /Next task/);
  assert.doesNotMatch(spokenCheckInPrompt(items, "gentle"), /First task/);
});

test("time announcements never postpone a pending reminder", () => {
  const schedule = new ReminderSchedule();
  schedule.setFocus("task", 0);
  schedule.openSlot(10_000, gap);
  const ticket = schedule.due(15_000);
  assert.notEqual(ticket, null);
  schedule.settled(ticket, 16_000, true, gap);
  schedule.openSlot(30 * 60_000, gap);
  assert.notEqual(schedule.due(30 * 60_000), null);
});

test("reordering arms a reminder for the new first item without repeated resets", () => {
  const schedule = new ReminderSchedule();
  schedule.setFocus("a", 0);
  schedule.setFocus("b", 1000);
  assert.equal(schedule.setFocus("b", 15000), false);
  assert.notEqual(schedule.due(16000), null);
});

test("check-in and finishing all tasks cancel pending reminders", () => {
  const schedule = new ReminderSchedule();
  schedule.setFocus("a", 0);
  const ticket = schedule.due(15000);
  schedule.checkIn();
  schedule.settled(ticket, 16000, true, gap);
  assert.equal(schedule.due(2_000_000), null);
  schedule.setFocus("b", 2_000_001);
  schedule.setFocus(null, 2_000_002);
  assert.equal(schedule.due(4_000_000), null);
});

test("failed reminder speech retries after 15 seconds", () => {
  const schedule = new ReminderSchedule();
  schedule.setFocus("a", 0);
  const ticket = schedule.due(15000);
  schedule.settled(ticket, 16000, false, gap);
  assert.equal(schedule.due(30999), null);
  assert.notEqual(schedule.due(31000), null);
});

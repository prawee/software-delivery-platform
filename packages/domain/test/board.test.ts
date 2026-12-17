import test from "node:test";
import assert from "node:assert/strict";
import {
  WipLimitError,
  diffLabels,
  isWipStatus,
  normalizeComment,
  normalizeLabelName,
  parseLabelColor,
  parseLabelIds,
  parseWipSetting,
  statuses,
  wipVerdict,
} from "../index.ts";

const unprocessable = { status: 422 };

test("only Ready, In Progress, Code Review and Testing accept a WIP limit", () => {
  for (const status of statuses) {
    const run = () => parseWipSetting({ status, limit: 2, mode: "block" });
    if (["Backlog", "Done"].includes(status)) assert.throws(run, unprocessable);
    else assert.deepEqual(run(), { status, limit: 2, mode: "block" });
    assert.equal(isWipStatus(status), !["Backlog", "Done"].includes(status));
  }
  assert.throws(
    () => parseWipSetting({ status: "Nope", limit: 2, mode: "warn" }),
    unprocessable,
  );
});

test("WIP setting validates limit and mode, null removes the limit", () => {
  const set = (limit: number | null, mode?: string) =>
    parseWipSetting({ status: "Ready", limit, mode });
  assert.deepEqual(set(null), { status: "Ready", limit: null });
  assert.deepEqual(set(null, "anything"), { status: "Ready", limit: null });
  assert.deepEqual(set(1, "warn"), { status: "Ready", limit: 1, mode: "warn" });
  assert.deepEqual(set(2_147_483_647, "block").limit, 2_147_483_647);
  for (const limit of [0, -1, 1.5, Number.NaN, Infinity, 2_147_483_648])
    assert.throws(() => set(limit, "warn"), unprocessable);
  for (const mode of [undefined, "", "off", "WARN", "block "])
    assert.throws(() => set(2, mode), unprocessable);
});

test("block rejects when the move would exceed the limit, nobody overrides", () => {
  const block = { limit: 2, mode: "block" } as const;
  assert.equal(wipVerdict("In Progress", block, 0), null);
  assert.equal(wipVerdict("In Progress", block, 1), null);
  assert.throws(
    () => wipVerdict("In Progress", block, 2),
    (error) => {
      assert.ok(error instanceof WipLimitError);
      assert.deepEqual(
        [error.status, error.code, error.column, error.limit, error.count],
        [422, "WIP_LIMIT_REACHED", "In Progress", 2, 2],
      );
      return true;
    },
  );
  // ลดเพดานต่ำกว่าจำนวนงานปัจจุบัน: ยังปฏิเสธจนกว่าจำนวนจะต่ำกว่าเพดาน
  assert.throws(() => wipVerdict("In Progress", block, 3), { status: 422 });
});

test("warn allows the move and reports the count after it", () => {
  const warn = { limit: 2, mode: "warn" } as const;
  assert.equal(wipVerdict("Testing", warn, 1), null);
  assert.deepEqual(wipVerdict("Testing", warn, 2), {
    column: "Testing",
    limit: 2,
    count: 3,
  });
  assert.deepEqual(wipVerdict("Testing", warn, 4)?.count, 5);
});

test("no limit means no WIP check", () => {
  assert.equal(wipVerdict("Ready", null, 1000), null);
});

test("comment is trimmed, stored trimmed and counted in code points", () => {
  assert.equal(normalizeComment("  hi  "), "hi");
  assert.equal(normalizeComment("\u00a0\u3000hi\u3000\u00a0"), "hi");
  assert.equal(normalizeComment("a".repeat(5000)).length, 5000);
  // emoji เป็นหนึ่ง code point (สองหน่วย UTF-16) 5,000 ตัวผ่าน 5,001 ไม่ผ่าน
  assert.equal([...normalizeComment("😀".repeat(5000))].length, 5000);
  assert.throws(() => normalizeComment("😀".repeat(5001)), unprocessable);
  assert.throws(() => normalizeComment("a".repeat(5001)), unprocessable);
  // ยาวเกินเพราะช่องว่างหัวท้าย แต่หลังตัดแล้วผ่าน
  assert.equal(normalizeComment(` ${"a".repeat(5000)} `).length, 5000);
  for (const blank of ["", " ", "\u00a0", "\u3000", "\n\t "])
    assert.throws(() => normalizeComment(blank), unprocessable);
});

test("U+0000 is rejected anywhere in comment and label name", () => {
  for (const text of ["a\0b", "\0", "a\0", " \0 "]) {
    assert.throws(() => normalizeComment(text), unprocessable);
    assert.throws(() => normalizeLabelName(text), unprocessable);
  }
});

test("label name is trimmed, 1-50 code points", () => {
  assert.equal(normalizeLabelName("  bug "), "bug");
  assert.equal([...normalizeLabelName("😀".repeat(50))].length, 50);
  assert.throws(() => normalizeLabelName("😀".repeat(51)), unprocessable);
  assert.throws(() => normalizeLabelName("　"), unprocessable);
  assert.throws(() => normalizeLabelName(""), unprocessable);
});

test("label color is exactly #RRGGBB", () => {
  for (const color of ["#000000", "#AbCdEf", "#ffffff"])
    assert.equal(parseLabelColor(color), color);
  for (const color of [
    "red",
    "#12345",
    "#1234567",
    "#12345g",
    "123456",
    "#123456\n",
    " #123456",
    "",
  ])
    assert.throws(() => parseLabelColor(color), unprocessable);
});

test("label IDs: at most 20, no duplicates, empty allowed, sorted", () => {
  assert.deepEqual(parseLabelIds([]), []);
  assert.deepEqual(parseLabelIds(["b", "a"]), ["a", "b"]);
  const twenty = Array.from({ length: 20 }, (_, i) => `l${i}`);
  assert.equal(parseLabelIds(twenty).length, 20);
  assert.throws(() => parseLabelIds([...twenty, "l20"]), unprocessable);
  assert.throws(() => parseLabelIds(["a", "b", "a"]), unprocessable);
});

test("label diff returns sorted added/removed and rejects an unchanged set", () => {
  assert.deepEqual(diffLabels(["a", "b"], ["b", "c", "d"]), {
    added: ["c", "d"],
    removed: ["a"],
  });
  assert.deepEqual(diffLabels(["a"], []), { added: [], removed: ["a"] });
  assert.deepEqual(diffLabels([], ["a"]), { added: ["a"], removed: [] });
  assert.throws(() => diffLabels(["a", "b"], ["b", "a"]), unprocessable);
  assert.throws(() => diffLabels([], []), unprocessable);
});

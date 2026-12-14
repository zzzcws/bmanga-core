import assert from "node:assert/strict";
import test from "node:test";

import { readerForwardPrefetchIndices } from "../src/lib/readerPrefetch.ts";

test("同人本顺序准备后两页且不会越过结尾", () => {
  assert.deepEqual(readerForwardPrefetchIndices(3, 12, 2), [4, 5]);
  assert.deepEqual(readerForwardPrefetchIndices(10, 12, 2), [11]);
  assert.deepEqual(readerForwardPrefetchIndices(11, 12, 2), []);
});

test("高清漫画可限制为只准备紧邻下一页", () => {
  assert.deepEqual(readerForwardPrefetchIndices(3, 12, 1), [4]);
});

test("异常输入不会生成无界预取计划", () => {
  assert.deepEqual(readerForwardPrefetchIndices(-3, 3, 99), [1, 2]);
  assert.deepEqual(readerForwardPrefetchIndices(1, 3, 0), []);
});

test("reader pace respects slow links, backward turns and metered connections", async () => {
  const { ReaderPace, readerPrefetchDepth, prefetchReaderWindow } = await import("../src/lib/readerPrefetch.ts");
  assert.equal(readerPrefetchDepth(800, 1200, { saveData: true }), 0);
  assert.equal(readerPrefetchDepth(800, 1200, { effectiveType: "3g" }), 1);
  assert.equal(readerPrefetchDepth(800, 5000), 1);
  const pace = new ReaderPace();
  pace.observe("a", 0, 0, 100, 100);
  pace.observe("a", 1, 3100, 3200, 100);
  assert.equal(pace.observe("a", 2, 6200, 6300, 100).depth, 1);
  assert.equal(pace.observe("a", 1, 6800, 6900, 100).depth, 1);
  const requests = [];
  await prefetchReaderWindow(["first", "stale"], async key => requests.push(key), { isCurrent: () => !requests.length });
  assert.deepEqual(requests, ["first"]);
});

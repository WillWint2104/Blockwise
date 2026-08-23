import assert from "node:assert/strict";
import test from "node:test";
import { mergeAuthoredChange } from "../app/authored-change";

test("a stale authored field edit preserves newer sibling and nested values", () => {
  const previous = {
    title: "Original",
    body: "Original body",
    presentation: { overlay: "soft", cover: { url: "old.jpg", focalPosition: "center" } },
  };
  const current = {
    title: "Original",
    body: "Original body",
    presentation: { overlay: "soft", cover: { url: "new.jpg", focalPosition: "center" } },
  };
  const updated = {
    ...previous,
    body: "Edited body",
    presentation: {
      ...previous.presentation,
      cover: { ...previous.presentation.cover, focalPosition: "left" },
    },
  };

  assert.deepEqual(mergeAuthoredChange(current, previous, updated), {
    title: "Original",
    body: "Edited body",
    presentation: { overlay: "soft", cover: { url: "new.jpg", focalPosition: "left" } },
  });
});

test("explicit property removal is applied to the latest entity", () => {
  const previous = { presentation: { overlay: "soft", cover: { url: "old.jpg" } } };
  const current = { presentation: { overlay: "strong", cover: { url: "new.jpg" } } };
  const updated = { presentation: { overlay: "soft" } };

  assert.deepEqual(mergeAuthoredChange(current, previous, updated), {
    presentation: { overlay: "strong" },
  });
});

test("unchanged snapshots return the current identity", () => {
  const previous = { body: "A", nested: { value: 1 } };
  const current = { body: "B", nested: { value: 2 } };
  assert.equal(mergeAuthoredChange(current, previous, previous), current);
});

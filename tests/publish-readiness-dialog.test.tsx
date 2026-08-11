import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { starterLessonDocument } from "../app/lesson-document";
import {
  choosePublishReturnFocus,
  createCompletedPublishCheckState,
  createFailedPublishCheckState,
  createPendingPublishCheckState,
  PublishReadinessDialog,
} from "../app/publish-readiness-dialog";

test("publishing readiness begins with an accessible modal package check", () => {
  const html = renderToStaticMarkup(createElement(PublishReadinessDialog, {
    open: true,
    document: starterLessonDocument,
    onClose() {},
    async createPackage() {
      return {
        filename: "gradient-and-change.zip",
        bytes: new Uint8Array(),
        mimeType: "application/zip" as const,
        publicationStatus: "draft" as const,
        warnings: [],
        files: ["index.html"],
      };
    },
  }));

  assert.match(html, /<dialog[^>]+class="publish-dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="publish-dialog-title"/);
  assert.match(html, /aria-describedby="publish-dialog-summary"/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /role="status"[^>]+aria-live="polite"/);
  assert.match(html, /Checking the learner package/);
  assert.match(html, /aria-label="Close publishing readiness"/);
  assert.match(html, /<button[^>]+disabled=""[^>]*>Checking…<\/button>/);
});

test("a new publish check clears stale bytes and a failed rebuild cannot download them", () => {
  const pending = createPendingPublishCheckState(starterLessonDocument);
  const failed = createFailedPublishCheckState(starterLessonDocument);

  assert.equal(pending.checking, true);
  assert.equal(pending.lessonPackage, undefined);
  assert.equal(pending.downloadNotice, "");
  assert.equal(failed.checking, false);
  assert.equal(failed.lessonPackage, undefined);
  assert.equal(failed.readiness.canPublish, false);
});

test("completed package state preserves its explicit publication status", () => {
  const completed = createCompletedPublishCheckState(starterLessonDocument, {
    filename: "gradient-and-change.zip",
    bytes: new Uint8Array([1]),
    mimeType: "application/zip",
    publicationStatus: "ready",
    warnings: [],
    files: ["index.html", "blockwise-package.json"],
  });

  assert.equal(completed.checking, false);
  assert.equal(completed.lessonPackage?.publicationStatus, "ready");
});

test("explicit connected launch control wins focus restoration", () => {
  const fileTrigger = { isConnected: true } as HTMLElement;
  const previousBody = { isConnected: true } as HTMLElement;
  const disconnected = { isConnected: false } as HTMLElement;

  assert.equal(choosePublishReturnFocus(fileTrigger, previousBody), fileTrigger);
  assert.equal(choosePublishReturnFocus(disconnected, previousBody), previousBody);
});

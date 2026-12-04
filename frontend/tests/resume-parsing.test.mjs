import assert from "node:assert/strict";
import test from "node:test";
import { parsingState, parsingUnavailable } from "../src/features/resumes/parsingState.ts";

test("pending and processing jobs refresh status without another parse request", () => {
  for (const status of ["pending", "processing"]) {
    const data = { status, parsing_error: "" };
    assert.deepEqual(parsingState(data, null), { label: status, retry: "refresh", message: "", showResults: false });
    const temporarilyUnavailable = parsingState(data, parsingUnavailable("refresh"));
    assert.equal(temporarilyUnavailable.label, status);
    assert.equal(temporarilyUnavailable.retry, "refresh");
    assert.match(temporarilyUnavailable.message, /temporarily unavailable/);
  }
});

test("failed publishing can retry parsing immediately or after reopening", () => {
  assert.equal(parsingState(null, parsingUnavailable("parse")).retry, "parse");
  const persisted = parsingState({ status: "failed", parsing_error: "Resume parsing could not be queued. Please try again." }, null);
  assert.equal(persisted.label, "Service unavailable");
  assert.equal(persisted.retry, "parse");
});

test("completed results and permanent failure stay distinct", () => {
  const complete = parsingState({ status: "completed", parsing_error: "" }, null);
  assert.equal(complete.showResults, true);
  assert.equal(complete.retry, null);
  const detail = "No extractable text was found.";
  const failed = parsingState({ status: "failed", parsing_error: detail }, null);
  assert.deepEqual(failed, { label: "failed", retry: "parse", message: detail, showResults: false });
});

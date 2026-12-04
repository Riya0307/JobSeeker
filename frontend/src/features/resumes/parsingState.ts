import type { ParsedResumeData } from "./types";

export type ParsingRequestError = { message: string; retry: "parse" | "refresh" };

const serviceErrors = new Set([
  "Resume parsing could not be queued. Please try again.",
  "The resume file is temporarily unavailable. Please try again.",
  "Resume parsing results could not be saved. Please try again.",
]);

export function parsingState(data: ParsedResumeData | null, error: ParsingRequestError | null) {
  const temporary = data?.status === "failed" && serviceErrors.has(data.parsing_error);
  const label = temporary ? "Service unavailable" : data?.status;
  const retry = error?.retry ?? (label === "pending" || label === "processing" ? "refresh" :
    data?.status === "failed" ? "parse" : null);
  return {
    label,
    retry,
    message: error?.message || data?.parsing_error || "",
    showResults: data?.status === "completed",
  };
}

export function parsingUnavailable(action: "parse" | "refresh"): ParsingRequestError {
  return {
    message: action === "parse"
      ? "Resume parsing is temporarily unavailable. Try parsing again shortly."
      : "Parsing status is temporarily unavailable. Refresh the status again shortly.",
    retry: action,
  };
}

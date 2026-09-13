import { threadName } from "worker_threads";

const EMAIL_PATTERN =
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function extractEmailAddresses(input: string): string[] {
  const matches = input.match(EMAIL_PATTERN) ?? [];

  const uniqueEmails = new Set(
    matches.map((email) => email.trim().toLowerCase())
  );

  return [...uniqueEmails];
}
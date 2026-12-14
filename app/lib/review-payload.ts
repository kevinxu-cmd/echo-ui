// Decides whether an approval input is a reviewable payload (today: an email).
// Pure and total: used by components and server loaders, so it must never throw.

export type EmailReview = {
  format: "email";
  status: "ready" | "blocked";
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  attachments: string[];
  notes: string[];
};

export type ReviewPayload = EmailReview;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADDRESS = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
// A header line break shows differently from what is sent, and Gmail refuses the header.
const LINE_BREAK = /[\r\n]/;

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

function parseEmail(v: Record<string, unknown>): EmailReview | null {
  const { status, to, cc, subject, body, attachments, notes } = v;
  if (status !== "ready" && status !== "blocked") return null;
  if (!isStringArray(to) || !isStringArray(cc) || !isStringArray(notes))
    return null;
  if (typeof subject !== "string" || typeof body !== "string") return null;
  if ([subject, ...to, ...cc].some((header) => LINE_BREAK.test(header)))
    return null;
  if (!isStringArray(attachments) || !attachments.every((a) => UUID.test(a)))
    return null;
  return { format: "email", status, to, cc, subject, body, attachments, notes };
}

const PARSERS: Record<
  string,
  (value: Record<string, unknown>) => ReviewPayload | null
> = {
  email: parseEmail,
};

function parseJsonObject(text: string): Record<string, unknown> | null {
  const attempts = [text];
  // Also covers a surrounding Markdown fence or stray prose.
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) attempts.push(text.slice(start, end + 1));
  for (const attempt of attempts) {
    try {
      const value: unknown = JSON.parse(attempt);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
      }
    } catch {
      // try the next shape
    }
  }
  return null;
}

export function parseReviewPayload(
  input: string | null | undefined,
): ReviewPayload | null {
  try {
    if (!input) return null;
    const value = parseJsonObject(input);
    if (!value || typeof value.format !== "string") return null;
    const parse = Object.hasOwn(PARSERS, value.format)
      ? PARSERS[value.format]
      : undefined;
    return parse ? parse(value) : null;
  } catch {
    return null;
  }
}

// Fixed key order so an edited payload diffs cleanly against the original.
export function serializeReviewPayload(payload: ReviewPayload): string {
  const { format, status, to, cc, subject, body, attachments, notes } = payload;
  return JSON.stringify(
    { format, status, to, cc, subject, body, attachments, notes },
    null,
    2,
  );
}

const EMAIL_KEYS = [
  "format",
  "status",
  "to",
  "cc",
  "subject",
  "body",
  "attachments",
  "notes",
];
// Every string literal in valid JSON, with the colon that makes it a key; matching each whole keeps it in step.
const JSON_STRING = /"(?:[^"\\]|\\.)*"(\s*:)?/g;

/**
 * Whether the input is exactly the email the review shows: strict JSON with the eight keys, each once.
 * Otherwise the Sender, which reads the raw text, might read a fence, an extra `bcc`, or the other copy of a
 * duplicate key (JSON.parse keeps the last).
 */
function isExactEmailInput(input: string): boolean {
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch {
    return false;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== EMAIL_KEYS.length) return false;
  if (!keys.every((key) => EMAIL_KEYS.includes(key))) return false;
  // Counted at any depth: a ninth key is a duplicate, since no email value holds an object.
  let keyCount = 0;
  for (const match of input.matchAll(JSON_STRING)) {
    if (match[1]) keyCount += 1;
  }
  return keyCount === EMAIL_KEYS.length;
}

const isRecipient = (text: string) => parseRecipient(text) != null;

/** Whether every To and Cc entry is a recipient a header can carry. */
function recipientsValid(payload: EmailReview): boolean {
  return [...payload.to, ...payload.cc].every(isRecipient);
}

export function canApproveEmail(
  payload: EmailReview,
  overridden: boolean,
): boolean {
  return (
    payload.to.length > 0 &&
    recipientsValid(payload) &&
    (payload.status === "ready" || overridden)
  );
}

export function withOverride(payload: EmailReview): EmailReview {
  return { ...payload, status: "ready" };
}

const ANGLED = /^(.*?)\s*<([^<>]*)>$/;
// RFC 5322 specials that split or corrupt an unquoted display name in a To/Cc header.
const NAME_SPECIALS = /[,;"<>]/;

const isQuoted = (name: string) =>
  name.length >= 2 && name.startsWith('"') && name.endsWith('"');

/** A recipient ready for a To/Cc header; a display name with specials comes back quoted. */
export function parseRecipient(text: string): string | null {
  if (LINE_BREAK.test(text)) return null;
  const trimmed = text.trim();
  const angled = ANGLED.exec(trimmed);
  if (!angled) return ADDRESS.test(trimmed) ? trimmed : null;
  const name = angled[1].trim();
  const address = angled[2];
  if (!ADDRESS.test(address)) return null;
  if (!name || isQuoted(name) || !NAME_SPECIALS.test(name)) return trimmed;
  return `"${name.replace(/["\\]/g, "\\$&")}" <${address}>`;
}

/** The display name (unquoted and unescaped, null when absent) and the address of a recipient. */
export function splitRecipient(text: string): {
  name: string | null;
  address: string;
} {
  const trimmed = text.trim();
  const angled = ANGLED.exec(trimmed);
  if (!angled) return { name: null, address: trimmed };
  const raw = angled[1].trim();
  const name = isQuoted(raw)
    ? raw.slice(1, -1).replace(/\\(["\\])/g, "$1").trim()
    : raw;
  return { name: name || null, address: angled[2] };
}

/** Text typed into the To and Cc add inputs but not yet turned into chips. */
export type TypedRecipients = { to: string; cc: string };

export const NOTHING_TYPED: TypedRecipients = { to: "", cc: "" };

/** A reviewer's work on an email so far: the edits (null while untouched), add-input text, and the override. */
export type EmailEdits = {
  email: EmailReview | null;
  typed: TypedRecipients;
  overridden: boolean;
};

/** What approving sends right now, for the card and the review dialog alike; `input` is the raw step input. */
export function reviewEmail(
  original: EmailReview,
  edits: EmailEdits,
  input: string,
) {
  const draft = edits.email ?? original;
  // Typed recipients count as added: a click usually commits them on blur first, but not one that never moves focus.
  const typedTo = parseRecipient(edits.typed.to);
  const typedCc = parseRecipient(edits.typed.cc);
  const email: EmailReview = {
    ...draft,
    to: typedTo ? [...draft.to, typedTo] : draft.to,
    cc: typedCc ? [...draft.cc, typedCc] : draft.cc,
  };
  const unfinished = [edits.typed.to, edits.typed.cc].some(
    (text) => text.trim() !== "" && !parseRecipient(text),
  );
  const originalText = serializeReviewPayload(original);
  const sent = serializeReviewPayload(
    edits.overridden ? withOverride(email) : email,
  );
  return {
    email,
    edited: serializeReviewPayload(email) !== originalText,
    /** An add input holds text that is not a recipient yet. */
    unfinished,
    /** A To or Cc entry is not a recipient (blank, or a name without an address). */
    invalidRecipient: !recipientsValid(email),
    approvable: canApproveEmail(email, edits.overridden) && !unfinished,
    // An input the review had to clean up is replaced by what it showed, even unedited.
    editedInput:
      sent !== originalText || !isExactEmailInput(input) ? sent : undefined,
  };
}

/**
 * Listing a published agent or workflow on the Marketplace: the vocabulary, the
 * rules, and the pre-listing review. Pure and free of React, so every rule here
 * is testable without rendering the dialog that enforces it.
 *
 * The product has two axes and they are independent, which is the whole reason
 * this module exists separately from publishing (`ai/FE/information-architecture-audit.md`
 * section 9):
 *
 *  - **Lifecycle** - Draft or Published. `Publish` freezes a mutable draft into
 *    an immutable snapshot. It says nothing about who can see it.
 *  - **Visibility** - Private or Listed. `List` puts a published snapshot in the
 *    Marketplace, where people outside this workspace can find it.
 *
 * They were one axis once, and the word doing both jobs was "publish", which is
 * why the audit retired "Public": it read as "not draft" to one person and "not
 * private" to the next. Nothing here may reintroduce that. `Publish` is never a
 * synonym for `List`, and a listed thing is always already published, because
 * you cannot share a snapshot that does not exist yet.
 */

/** What can be listed. Skills are a kind the catalog has, not a thing a workspace owns yet. */
export type ListableKind = "agent" | "workflow";

/**
 * The refusal whose fix is on the build rather than on the listing form.
 *
 * Matched on the sentence, not on the word "description": the server's leak
 * refusal names the field it rejected, and for a workflow that field IS called
 * "workflow description" - so a looser test offers "add one" to a build whose
 * description is the problem.
 */
export const HAS_NO_DESCRIPTION = /has no description/i;

/**
 * What a pre-listing scan can find, in the order a reader should worry about it.
 *
 * Listing is the one action in this product that moves content across a tenant
 * boundary, and the thing being moved is a frozen snapshot: an agent's prompt,
 * the names its steps bind to, the folders it reads. Those are written for one
 * workspace and routinely name a customer, a channel, a person's inbox. Nobody
 * is thinking about that at the moment they list something, so the flow has to
 * do the thinking - `ai/FE/information-architecture-audit.md` section 9 calls
 * this out as a hard requirement before listing can ship.
 */
/*
 * No `person` kind. It had a label, an explanation and a place in the sort
 * order, and no matcher, so it was a promise the scan never kept - and naming a
 * colleague in a prompt is a real risk that a name detector would have caught
 * badly, flagging every "Sarah" in a worked example. Better absent than
 * pretended at.
 */
export type LeakKind = "email" | "url" | "phone" | "secret" | "internal-host" | "private-ip";

export type LeakFinding = {
  kind: LeakKind;
  /** The matched text, shown verbatim so the author can recognise it. */
  match: string;
  /** Where it was found, in the author's words: "Prompt", "Step 2: Notify". */
  source: string;
};

/**
 * Public hosts a listing may legitimately reference. Everything else is worth a
 * glance, because the failure this catches is an internal host that nobody
 * outside the workspace can resolve - a link to `wiki.internal` looks like
 * documentation and is a dead end for every person who takes the listing.
 */
const PUBLIC_HOSTS = new Set([
  "wikipedia.org",
  "en.wikipedia.org",
  "example.com",
  "www.example.com",
  "developer.mozilla.org",
  "www.w3.org",
]);

/*
  Two hosts are deliberately NOT on that list, having briefly been: docs.google.com
  and github.com. They look like the safest entries on it and are the least
  safe, because they are exactly where private content lives - an internal
  runbook is a Google Doc, and a private repo is a github.com URL. Allowlisting
  them suppresses the finding precisely when it matters. The list is for hosts
  whose content is public by construction, and a document host is not one.
*/

/*
  One matcher per kind, each deliberately loose.

  This is a prompt for a human, not a filter - a false positive costs one
  glance, and a false negative ships a customer's address to a public catalog.
  So the patterns err toward noticing, and the dialog frames every finding as
  "is this meant to be public?" rather than as an error.
*/
// The local part is bounded rather than left open. `[\w.+-]+` restarts at every
// word boundary inside a long hyphenated run and rescans to the end each time,
// which is quadratic: a prompt carrying a pasted SKU table - 100KB of
// `SKU-1234-ABCD-` - took seconds on the main thread, and this scan runs when
// the dialog opens. 64 is the RFC's own limit on a local part, so bounding it
// costs no real address.
const EMAIL_RE = /\b[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}\b/g;
const URL_RE = /\bhttps?:\/\/[^\s<>"')]+/gi;
/*
  A bare host with a path, which is how an internal wiki is usually written
  down. Scheme-less, so `URL_RE` never sees it, and an internal host is the
  finding this whole check exists for.

  Written as one label, then dot-prefixed labels, then a required suffix -
  rather than the obvious `(?:[a-z0-9-]+\.)+suffix`. That form is `(a+)+` over a
  class containing `-`, and it is quadratic on exactly the input this scan is
  most likely to meet: a pasted SKU table. Measured at 1.6 s on 70KB of
  `SKU-1234-ABCD-`, which is 1.6 s of frozen tab when the dialog opens.

  Here each repetition has to consume its own literal `.`, so there is no
  ambiguity for the engine to explore, and the required suffix lets a
  non-matching run fail immediately. Same 70KB now scans in under a millisecond.
*/
const BARE_HOST_RE =
  /\b[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){0,5}\.(?:internal|local|corp|lan|intranet|test)\b[^\s<>"')]*/gi;
// A private-range address, with or without a port. Nothing in a public catalog
// entry can resolve one.
const PRIVATE_IP_RE = /\b(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}(?::\d{2,5})?\b/g;
// The same two shapes tested against a URL's host alone, so a scheme'd internal
// link is classified as what the server will refuse it for. Not `g`: these are
// asked about one host at a time, and a sticky lastIndex would answer the
// second question with the first one's cursor.
const PRIVATE_SUFFIX_RE = /\.(?:internal|local|corp|lan|intranet|test)$/i;
const PRIVATE_IP_HOST_RE = /^(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01]))\./;
// Long digit runs with separators, plus E.164 written solid. Deliberately not a
// real phone grammar: this also catches account and order numbers, which are
// worth the same second look.
// No leading `\b`: the boundary sits between two word characters, and a `+` is
// not one, so anchoring the whole alternation on it silently killed the E.164
// arm - `+14155551234` matched nothing at all.
const PHONE_RE =
  /(?:\+\d{6,15}|\b(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{3,4}[\s.-]\d{3,4}(?:[\s.-]\d{3,4})?)\b/g;
/*
  Credentials, and the one pattern here that is allowed to be strict.

  Everything else in this scan asks a question; this one blocks a listing
  outright, so a false positive costs the author a whole new published version
  rather than a glance. The generic arm used to read
  `(?:token|secret|...)["'\s:=]+[A-Za-z0-9_\-.]{16,}`, which flagged ordinary
  English: "ask the shopper for a token before-processing-the-refund" and "keep
  the launch secret until-the-press-release-goes-out" both matched and both
  became un-dismissable blocks.

  Two changes fix that without weakening it against real keys. The separator
  must be an assignment - a colon, an equals or a quote - because that is how a
  credential is written and not how a sentence is; bare whitespace no longer
  qualifies, which is what let a following English clause match. And the value
  must contain a digit, which opaque keys do and prose does not.

  The prefixed arms need neither, because a literal `sk_live_` is already
  unambiguous.
*/
const SECRET_RE = new RegExp(
  [
    "(?:",
    // Provider-prefixed keys, which say what they are. The boundary belongs to
    // these arms alone: there is none between `_` and `T`, so a leading `\b`
    // over the whole alternation skipped `AUTH_TOKEN=` and `STRIPE_SECRET=`,
    // the two commonest real spellings.
    "\\b(?:",
    "sk-[A-Za-z0-9_-]{16,}",
    "|sk_(?:live|test)_[A-Za-z0-9]{16,}",
    "|xox[baprs]-[A-Za-z0-9-]{10,}",
    "|gh[pousr]_[A-Za-z0-9]{20,}",
    "|github_pat_[A-Za-z0-9_]{20,}",
    "|AKIA[0-9A-Z]{12,}",
    "|AIza[A-Za-z0-9_-]{30,}",
    "|eyJ[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}\\.[A-Za-z0-9_-]{10,}",
    ")",
    // The generic arm: an assignment, then an opaque value carrying a digit.
    "|(?:api[_-]?key|secret|token|password|passwd|bearer)[\"']?\\s*[:=]\\s*[\"']?" +
      "(?=[A-Za-z0-9_\\-.]*\\d)[A-Za-z0-9_\\-.]{16,}",
    ")",
  ].join(""),
  "gi",
);

/**
 * Scan one authored document for things that should not cross a tenant boundary.
 *
 * `source` is the author's own word for where the text came from, because a
 * finding a person cannot locate is a finding they cannot act on: "Prompt" and
 * "Step 4: Notify the channel" are both answers somebody can go and check.
 *
 * Deduped on kind plus match, so a repeated address is one finding rather than
 * six. A list that repeats itself reads as noise, and a reviewer who starts
 * skimming is a reviewer who has stopped reviewing.
 */
export function scanForLeaks(text: string, source: string): LeakFinding[] {
  const found: LeakFinding[] = [];
  const seen = new Set<string>();

  const push = (kind: LeakKind, match: string) => {
    const trimmed = match.trim();
    const key = `${kind}:${trimmed.toLowerCase()}`;
    if (trimmed === "" || seen.has(key)) return;
    seen.add(key);
    found.push({ kind, match: trimmed, source });
  };

  for (const match of text.matchAll(SECRET_RE)) push("secret", match[0]);
  for (const match of text.matchAll(EMAIL_RE)) push("email", match[0]);
  for (const match of text.matchAll(URL_RE)) {
    // A reference host whose content is public by construction is the ordinary
    // case and worth staying quiet about; flagging every URL would bury the
    // internal host among them.
    const host = hostOf(match[0]);
    if (host != null && PUBLIC_HOSTS.has(host)) continue;
    // A private suffix behind a scheme is the same refusal as one without: the
    // server matches its host pattern on the raw text, so it never sees the
    // `https://` either. Classified here rather than left as a link, or the
    // one shape the server refuses outright would arrive as a checkbox.
    if (host != null && PRIVATE_SUFFIX_RE.test(host)) push("internal-host", match[0]);
    else if (host != null && PRIVATE_IP_HOST_RE.test(host)) push("private-ip", match[0]);
    else push("url", match[0]);
  }
  /*
    The scheme-less passes run over the text with the full URLs blanked out.

    `https://wiki.acme.internal/runbook` matches `URL_RE` and would match
    `BARE_HOST_RE` again on its own substring; the dedupe above is keyed on the
    matched text, which differs by the scheme, so both would be listed. Two rows
    for one link is the noise this scan cannot afford - a reviewer who starts
    skimming has stopped reviewing.
  */
  const outsideUrls = text.replace(URL_RE, (match) => " ".repeat(match.length));
  for (const match of outsideUrls.matchAll(BARE_HOST_RE)) push("internal-host", match[0]);
  for (const match of outsideUrls.matchAll(PRIVATE_IP_RE)) push("private-ip", match[0]);
  for (const match of text.matchAll(PHONE_RE)) push("phone", match[0]);

  return found;
}

function hostOf(raw: string): string | null {
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** One document to review, as the flow's caller describes it. */
export type ReviewableSource = { source: string; text: string };

/**
 * What actually leaves the workspace when an agent is listed.
 *
 * One builder, called by the dialog and by the route action, so the two cannot
 * scan different text. The name and description come too: an internal name is
 * frequently a customer's, and the description is now published verbatim as the
 * listing's copy.
 */
export function agentListingSources(agent: {
  name: string;
  systemPrompt: string;
  description?: string | null;
}): ReviewableSource[] {
  const sources: ReviewableSource[] = [{ source: "Prompt", text: agent.systemPrompt }];
  if (agent.name.trim() !== "") sources.push({ source: "Agent name", text: agent.name });
  if (agent.description != null && agent.description.trim() !== "") {
    sources.push({ source: "Description", text: agent.description });
  }
  return sources;
}

/**
 * The same for a workflow, which authors no instructions of its own.
 *
 * What leaves is its description and the names of the agents its steps run.
 * Those names are the usual offenders - an agent called after the customer it
 * was built for - and they are labelled as what they are. An earlier version
 * called them "Step names", which they are not: a step has a name of its own,
 * and pointing a reviewer at the wrong artifact is worse than not naming it.
 */
export function workflowListingSources(workflow: {
  name: string;
  description: string;
  agentNames: readonly string[];
}): ReviewableSource[] {
  const sources: ReviewableSource[] = [];
  if (workflow.description.trim() !== "") {
    sources.push({ source: "Description", text: workflow.description });
  }
  if (workflow.name.trim() !== "") sources.push({ source: "Workflow name", text: workflow.name });
  if (workflow.agentNames.length > 0) {
    sources.push({ source: "Agents on the steps", text: workflow.agentNames.join("\n") });
  }
  return sources;
}

/**
 * Every finding across everything that would leave the workspace.
 *
 * Ordered by kind severity first and by source second, so a possible credential
 * is never below a link to a public doc. The order is what the reviewer reads
 * top to bottom, and the one finding that must never be scrolled past is the
 * one that ends an engagement.
 */
const KIND_ORDER: LeakKind[] = [
  "secret",
  "internal-host",
  "private-ip",
  "email",
  "phone",
  "url",
];

export function reviewListing(sources: readonly ReviewableSource[]): LeakFinding[] {
  const all = sources.flatMap(({ source, text }) => scanForLeaks(text, source));
  return all.sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.source.localeCompare(b.source),
  );
}

/**
 * The three shapes the server refuses outright, so there is nothing to
 * acknowledge: a credential, a private network address, an internal hostname.
 *
 * These are not the dialog's judgement. `review_listing_text` on the server
 * applies the same three rules to the authored copy AND to the agent's own
 * prompt, and it offers no acknowledgement path - so a checkbox here saying
 * "meant to be public" over `wiki.acme.internal` bought a 400 on submit
 * instead of a listing. Email, phone and a public link stay a judgement the
 * author is entitled to make, because the server allows them.
 */
const BLOCKING_KINDS: ReadonlySet<LeakKind> = new Set<LeakKind>([
  "secret",
  "internal-host",
  "private-ip",
]);

export function isBlockingFinding(finding: LeakFinding): boolean {
  return BLOCKING_KINDS.has(finding.kind);
}

export function blockingFindings(findings: readonly LeakFinding[]): LeakFinding[] {
  return findings.filter(isBlockingFinding);
}

/**
 * The credential rule, applied where it cannot be skipped.
 *
 * The dialog blocks on a credential, but a dialog only blocks the person using
 * it. Listing is a cross-tenant publish reachable by POST, so the rule has to
 * hold on the server too, against the snapshot the server fetched rather than
 * against anything the request said about it. This is the function both route
 * actions call, and the reason they fetch the agent or workflow at all.
 *
 * Only the blocking kind is enforced. Everything else is a judgement the author
 * is entitled to make, and the acknowledgement of it is a UI affordance rather
 * than a permission - re-deciding those here would refuse listings the product
 * means to allow.
 */
export function listingIsBlocked(sources: readonly ReviewableSource[]): LeakFinding[] {
  return blockingFindings(reviewListing(sources));
}

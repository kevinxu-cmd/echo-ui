/**
 * The department axis, and the colour it spends on a card.
 *
 * This is the vocabulary the marketplace filters by - `MARKETPLACE_DOMAINS` is
 * this list, aliased - and it lives here rather than in `components/marketplace`
 * because the agent and workflow libraries now colour by it too. A feature
 * module is the wrong home for something three features read.
 *
 * Deliberately a SECOND axis, orthogonal to the card-art families. Family says
 * what a thing IS (a workflow, a chat agent, a tool agent, a skill) and owns
 * the banner's gradient; category says which department it serves and owns one
 * narrow streak inside that gradient. Keeping them apart is what lets a person
 * read both off one card without either drowning the other.
 *
 * Pure and free of React, like `card-art`, which is what makes it testable.
 */

/**
 * Closed, curated, countable, and ordered.
 *
 * The order is the marketplace's filter order, and it is load-bearing twice
 * over: the facet menu lists them in it, and `categoryFromTags` breaks a tie by
 * it. Reordering changes which department a two-way tie resolves to.
 *
 * `ecommerce` is the one entry that is not a department, and it is deliberate
 * rather than an oversight. Every other value names a function a company has -
 * a support team, a finance team - while this one names the kind of business
 * the work is for. It earns its place because it is what the catalog is
 * actually organised around for a storefront customer: the seeded e-commerce
 * presets span support, sales and operations, and a shopkeeper looking for
 * them will not think to filter by any of the three. It sits last in the tie
 * order for the same reason - between "this is a sales agent" and "this is an
 * e-commerce agent", the department is the more specific claim.
 */
export const CARD_CATEGORIES = [
  "support",
  "sales",
  "finance",
  "legal",
  "people",
  "engineering",
  "data",
  "operations",
  "marketing",
  "ecommerce",
] as const;

export type CardCategory = (typeof CARD_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<CardCategory, string> = {
  support: "Support",
  sales: "Sales",
  finance: "Finance",
  legal: "Legal & Compliance",
  people: "People",
  engineering: "Engineering",
  data: "Data",
  operations: "Operations",
  marketing: "Marketing",
  ecommerce: "Ecommerce",
};

/**
 * The CSS custom property each category paints its streak with, and names
 * itself in.
 *
 * Derived from the name rather than written out, so a category cannot be added
 * to the union and then silently ship without a colour: the token would resolve
 * to nothing and the streak would vanish. The matching `--category-*` variables
 * are defined in `app.css` in both themes; the test here asserts the shape of
 * the name, and the visual check is the only thing that can assert the hue.
 *
 * Only the hue is ever painted raw. `card-art` re-sits the token twice - at
 * the `--category-tuned-*` pair for the glow, and at the `--category-ink-*`
 * pair for the word that names the category on the card and in the detail
 * byline - and `card-category-ink.test.ts` holds that word to 4.5:1 on every
 * banner it can land on.
 */
export const CATEGORY_TOKEN = Object.fromEntries(
  CARD_CATEGORIES.map((category) => [category, `--category-${category}`]),
) as Record<CardCategory, string>;

/**
 * Tag words that stand for a department, keyed by the department.
 *
 * This exists because neither library stores a category. The marketplace has an
 * authored `domains` array on every listing; an agent has only open,
 * author-supplied `tags`, and a workflow has nothing at all. Rather than block
 * the colour on a backend field, the libraries infer it - and the inference is
 * kept honest by returning null whenever the tags do not actually say.
 *
 * Words are normalised before lookup, so an entry covers its own spacing,
 * casing and punctuation variants: `helpdesk` matches "Help Desk", `ecommerce`
 * matches "E-Commerce", `problemsolving` matches "Problem-solving".
 *
 * A word belongs to exactly one department. Several are genuinely ambiguous in
 * English and were placed by which reading a person tagging an agent is more
 * likely to have meant:
 *  - `audit` is legal, not finance. In this product an audit trail is a
 *    governance artefact, and that is the meaning our own nav uses.
 *  - `design` is engineering, not marketing. It arrives on the seeded Engineer
 *    agent meaning system design.
 *  - `strategy` is marketing. It is a marketing tag on the seeded catalog and
 *    means nothing specific anywhere else.
 * Words too ambiguous to place at all are simply absent - `research`,
 * `performance`, `discovery`, `roadmap` - because scoring them wrong is worse
 * than not scoring them.
 */
const CATEGORY_TAGS: Record<CardCategory, readonly string[]> = {
  support: [
    "support",
    "helpdesk",
    "servicedesk",
    "ticket",
    "tickets",
    "ticketing",
    "escalation",
    "escalations",
    "sla",
    "slas",
    "csat",
    "customersuccess",
    "customerservice",
    "customersupport",
    "triage",
  ],
  sales: [
    "sales",
    "pipeline",
    "revenue",
    "negotiation",
    "crm",
    "lead",
    "leads",
    "leadgen",
    "prospecting",
    "quota",
    "deal",
    "deals",
    "upsell",
    "renewals",
    "partnerships",
  ],
  finance: [
    "finance",
    "financial",
    "accounting",
    "valuation",
    "forecasting",
    "budget",
    "budgeting",
    "invoice",
    "invoices",
    "invoicing",
    "billing",
    "payments",
    "expenses",
    "treasury",
    "procurement",
    "payables",
    "receivables",
    "tax",
  ],
  legal: [
    "legal",
    "compliance",
    "contract",
    "contracts",
    "litigation",
    "governance",
    "policy",
    "policies",
    "privacy",
    "gdpr",
    "kyc",
    "aml",
    "regulatory",
    "risk",
    "audit",
    "disclosure",
    "nda",
  ],
  people: [
    "people",
    "hr",
    "humanresources",
    "recruiting",
    "recruitment",
    "hiring",
    "onboarding",
    "payroll",
    "benefits",
    "culture",
    "leadership",
    "talent",
    "employee",
    "staffing",
  ],
  engineering: [
    "engineering",
    "engineer",
    "developer",
    "code",
    "coding",
    "design",
    "devops",
    "infrastructure",
    "testing",
    "qa",
    "debugging",
    "deployment",
    "release",
    "security",
    "architecture",
    "problemsolving",
    "api",
    "sre",
  ],
  data: [
    "data",
    "analytics",
    "analysis",
    "reporting",
    "reports",
    "bi",
    "sql",
    "etl",
    "dashboard",
    "dashboards",
    "metrics",
    "insights",
    "warehouse",
    "statistics",
  ],
  operations: [
    "operations",
    "ops",
    "process",
    "processes",
    "automation",
    "logistics",
    "supplychain",
    "inventory",
    "vendor",
    "vendors",
    "fulfilment",
    "fulfillment",
    "scheduling",
    "capacity",
  ],
  marketing: [
    "marketing",
    "campaign",
    "campaigns",
    "seo",
    "sem",
    "content",
    "copywriting",
    "copy",
    "brand",
    "branding",
    "social",
    "socialmedia",
    "email",
    "growth",
    "strategy",
    "narrative",
    "editing",
    "messaging",
    "positioning",
    "ads",
    "advertising",
    "newsletter",
  ],
  // Storefront words only. The neighbouring departments keep everything an
  // e-commerce business shares with every other business: `inventory` and
  // `fulfilment` stay operations because a warehouse is a warehouse, `crm` and
  // `pipeline` stay sales. What is left here is the handful of words that mean
  // nothing outside a shop - a `sku`, a `cart`, a `storefront` - which is what
  // keeps this from quietly annexing the two departments either side of it.
  ecommerce: [
    "ecommerce",
    "retail",
    "storefront",
    "shopper",
    "shopify",
    "cart",
    "checkout",
    "sku",
    "merchandising",
    "dropshipping",
    // `catalog` and `shop` are deliberately absent, having briefly been here.
    // Both are ordinary words elsewhere - a data catalog, a service catalog, a
    // build shop - and the tie-break only rescues a card that ALSO carries a
    // department word. An agent tagged only "Data Catalog" would have come out
    // of this table coloured as a storefront.
  ],
};

/** Built once. Lookup is per card, per render, across a whole grid. */
const CATEGORY_BY_TAG: ReadonlyMap<string, CardCategory> = new Map(
  CARD_CATEGORIES.flatMap((category) =>
    CATEGORY_TAGS[category].map((word) => [word, category] as const),
  ),
);

/**
 * Lowercase and drop everything that is not a letter or digit.
 *
 * One rule covers spacing, casing and every punctuation style an author might
 * type, so the table holds one entry per word rather than one per spelling.
 */
function normalise(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** For the collision test, which has to see the table to prove it is disjoint. */
export const CATEGORY_TAG_TABLE = CATEGORY_TAGS;

/**
 * The department the most tags agree on, or null when they do not say.
 *
 * Counted rather than first-match, because a tag list is not ordered by
 * importance and its first entry is often its least specific. The seeded
 * Marketing agent is tagged Analytics, Strategy, Campaigns: read in order it is
 * a data agent, counted it is the marketing agent it says it is on the tin.
 *
 * Ties break by `CARD_CATEGORIES` order rather than by input order, so the same
 * agent gets the same colour however its tags were typed. That makes the
 * outcome arbitrary but stable, which is the right trade for a decoration - a
 * colour that flickered between renders would be worse than either answer.
 *
 * Returns null on no tags, on no matches, and on a tag list that only matches
 * words absent from the table. A card with no category draws no streak; nothing
 * is invented to fill the space.
 */
export function categoryFromTags(tags: readonly string[]): CardCategory | null {
  const scores = new Map<CardCategory, number>();
  for (const tag of tags) {
    const category = CATEGORY_BY_TAG.get(normalise(tag));
    if (category) scores.set(category, (scores.get(category) ?? 0) + 1);
  }
  let best: CardCategory | null = null;
  let bestScore = 0;
  // Iterating the vocabulary rather than the map is what makes the tie-break
  // the vocabulary's order: the first category to reach the high score keeps it.
  for (const category of CARD_CATEGORIES) {
    const score = scores.get(category) ?? 0;
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

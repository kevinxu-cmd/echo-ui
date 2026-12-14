# House lint rules

Rules for conventions that are specific to this app, kept here rather than
installed from a package.
Each one started as a sentence in `CLAUDE.md`, where it only bound whoever
happened to read the file.

Vendored on purpose: they are ours to change, they version with the code that
obeys them, and nothing outside this repo gets a say in when they tighten.

## `echo/no-server-only-in-browser`

Enforces the BFF boundary: the browser never talks to FastAPI, and the Remix
server proxies every call with the tokens in an httpOnly cookie.
Reports three ways that breaks - a value import of a `.server` module, a read
of `process.env`, and a `fetch` to an absolute URL.

The first is the one worth the rule on its own.
A `.server` import that is only ever used for its types is erased at build
time and is fine, but the same import used for a value passes lint, typecheck,
vitest and a `curl` of the page, then fails in the browser on hydration.

**Off for:** `.server` modules and `.server/` directories, where this all
belongs; route modules, `root.tsx` and `entry.server.tsx`, whose loaders and
actions React Router strips out of the client bundle; and tests, which run in
node and in the `*.server.test.ts` case have to import what they test.

## `echo/no-hardcoded-font-size`

Body copy comes from the type scale.
Reports the four px values that a token already resolves to - 16, 14, 12 and
10 - because writing the number gets the size without the line height and
letter spacing that travel with it.

Sizes with no token are the escape hatch and are not reported: 11px
micro-labels, display numerals, and one-off heading sizes.

## `echo/no-hardcoded-tracking`

Letter spacing is token-driven app-wide.
Reports a raw length in `tracking-[...]`; `tracking-[var(--tracking-body)]` is
the token spelled the long way and passes.

Uppercase micro-labels are the known exception - all-caps at that size has to
be opened up by hand - and they carry a one-line disable with the reason.

## `echo/no-raw-hex-color`

Reports a literal hex inside a Tailwind class, such as `bg-[#fff]`, which has
no name and no dark-mode counterpart, so it survives every theme sweep.

Only class names.
A hex in plain data stays legal and is not reported: a theme preview swatch
has to paint the theme you are not in, a colour picker's value is user data,
and a canvas fill reads `var(--token, #fallback)` because canvas cannot
resolve a custom property.

## Where the type rules are off

The type scale and the letter-spacing scale were rolled out everywhere except
the workflow canvas and onboarding, which carry their own hand-tuned density
and were held back deliberately.
Turning the two rules on there today would report about 120 choices that were
made on purpose, so they stay off for those paths until each surface gets its
own pass.
The exclusion list lives in `eslint.config.mjs`, next to the reason.

## Adding a rule

Write it as its own `.mjs` file with a comment saying what breaks without it,
register it in `index.mjs`, and turn it on in `eslint.config.mjs`.
A rule that cannot be turned on at `error` today is not ready: scope it to the
paths where it holds and say why, rather than leaving a warning nobody reads.

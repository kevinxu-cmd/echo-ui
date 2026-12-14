import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, it } from "vitest";

import echo from "./index.mjs";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const { rules } = echo;

ruleTester.run("no-hardcoded-font-size", rules["no-hardcoded-font-size"], {
  valid: [
    `<p className="text-small" />`,
    // 11px micro-labels have no token, so they are the escape hatch.
    `<p className="text-[11px] uppercase" />`,
  ],
  invalid: [
    { code: `<p className="truncate text-[12px]" />`, errors: [{ messageId: "useToken" }] },
    { code: `cn("text-[14px]", on && "text-[10px]")`, errors: 2 },
    { code: "const c = `px-2 text-[16px]`;", errors: [{ messageId: "useToken" }] },
  ],
});

ruleTester.run("no-hardcoded-tracking", rules["no-hardcoded-tracking"], {
  valid: [`<p className="tracking-wide" />`, `<p className="tracking-[var(--tracking-body)]" />`],
  invalid: [{ code: `<p className="uppercase tracking-[0.04em]" />`, errors: 1 }],
});

ruleTester.run("no-raw-hex-color", rules["no-raw-hex-color"], {
  valid: [
    `<p className="bg-[var(--bg-primary)]" />`,
    // A hex in plain data, such as a placeholder or a swatch value, is not a class.
    `<input placeholder="#db2777" />`,
  ],
  invalid: [
    { code: `cn("bg-[#fff]")`, errors: 1 },
    { code: `cn(off ? "" : "hover:bg-[#282c36]")`, errors: 1 },
  ],
});

ruleTester.run("no-server-only-in-browser", rules["no-server-only-in-browser"], {
  valid: [
    `import type { User } from "~/lib/auth.server";`,
    `import { type User } from "~/lib/auth.server";`,
    `fetch("/api/runs");`,
  ],
  invalid: [
    { code: `import { getUser } from "~/lib/auth.server";`, errors: [{ messageId: "serverImport" }] },
    { code: `import { x } from "~/.server/env";`, errors: [{ messageId: "serverImport" }] },
    { code: `const url = process.env.FASTAPI_URL;`, errors: [{ messageId: "processEnv" }] },
    { code: "fetch(`http://127.0.0.1:8000/runs`);", errors: [{ messageId: "absoluteFetch" }] },
  ],
});

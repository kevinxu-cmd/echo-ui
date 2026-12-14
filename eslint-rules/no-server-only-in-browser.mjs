/**
 * The BFF boundary, as a check rather than a paragraph.
 *
 * The browser never talks to FastAPI: the Remix server proxies every call and
 * keeps the tokens in an httpOnly cookie. Three things break that, and all
 * three fail somewhere far from the edit that caused them.
 *
 * 1. Importing a `.server` module for its value. A type-only import is erased
 *    at build time and is fine; a value import pulls server code toward the
 *    client bundle. This is the one that passes lint, typecheck and vitest,
 *    serves a 200 from curl, and only breaks once a browser hydrates it.
 * 2. Reading `process.env` outside server code. There is nothing there in the
 *    browser, so the value is `undefined` and whatever it configured is
 *    silently wrong. Secrets read this way would also ship to the client.
 * 3. `fetch` to an absolute URL. Browser code calls its own server with a
 *    relative path; an absolute one is either the backend (which the browser
 *    must not reach) or a third party (which belongs behind the proxy).
 */

const SERVER_MODULE = /(^|\/)[^/]*\.server$|(^|\/)\.server\//;

/** True when every binding in the import is erased at build time. */
function isTypeOnlyImport(node) {
  if (node.importKind === "type") return true;
  if (node.specifiers.length === 0) return false; // bare `import "x.server"`
  return node.specifiers.every((specifier) => specifier.importKind === "type");
}

function absoluteUrlOf(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.quasis.length > 0) return node.quasis[0].value.raw;
  return null;
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Keep server-only access out of browser code (the BFF boundary)." },
    schema: [],
    messages: {
      serverImport:
        "`{{source}}` is a server module, and this is browser code. Import it with `import type` if you only need its types, or move the call into a loader or action.",
      processEnv:
        "`process.env` is empty in the browser. Read it in a `.server` module and pass the value down through a loader.",
      absoluteFetch:
        "`fetch` to an absolute URL crosses the BFF boundary. Call this server with a relative path and let it proxy the request.",
    },
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (!SERVER_MODULE.test(node.source.value)) return;
        if (isTypeOnlyImport(node)) return;
        context.report({ node, messageId: "serverImport", data: { source: node.source.value } });
      },
      "MemberExpression[object.name='process'][property.name='env']"(node) {
        context.report({ node, messageId: "processEnv" });
      },
      "CallExpression[callee.name='fetch']"(node) {
        const url = absoluteUrlOf(node.arguments[0]);
        if (url && /^https?:\/\//.test(url)) {
          context.report({ node: node.arguments[0], messageId: "absoluteFetch" });
        }
      },
    };
  },
};

/**
 * Authenticated API-trigger invoke helpers + Lyzr-style webhook curl snippets.
 *
 * Design: `POST /workflows/{id}/runs` with Bearer JWT or `echo_sk_*` API key
 * (`ai/workflow-design.md` §3.1). Webhook uses a shared public execute URL +
 * `x-webhook-secret` header (secret selects the workflow; not a JWT).
 */

export const WORKFLOW_WEBHOOK_SECRET_HEADER = "x-webhook-secret";

/** Shared Lyzr-style ingress — same URL for every workflow; secret selects which. */
export function workflowWebhookExecuteUrl(apiBaseUrl: string): string {
  const base = apiBaseUrl.replace(/\/$/, "");
  return `${base}/hooks/workflows/execute`;
}

export function workflowRunsUrl(apiBaseUrl: string, workflowId: string): string {
  const base = apiBaseUrl.replace(/\/$/, "");
  return `${base}/workflows/${encodeURIComponent(workflowId)}/runs`;
}

/** Clipboard / docs snippet — placeholder key so users can paste into a shell. */
export function workflowRunsCurl(
  runsUrl: string,
  opts?: { apiKeyPlaceholder?: string; inputJson?: string },
): string {
  const key = opts?.apiKeyPlaceholder ?? "echo_sk_YOUR_KEY";
  const body = opts?.inputJson ?? '{"input":{}}';
  return [
    `curl -sS -X POST '${runsUrl}' \\`,
    `  -H 'Authorization: Bearer ${key}' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '${body}'`,
  ].join("\n");
}

/** Lyzr-style webhook invoke: shared execute URL + secret header + JSON body → run input. */
export function workflowWebhookCurl(
  webhookUrl: string,
  opts?: { secretPlaceholder?: string },
): string {
  const secret = opts?.secretPlaceholder ?? "<your-secret>";
  return [
    `curl -sS -X POST '${webhookUrl}' \\`,
    `  -H '${WORKFLOW_WEBHOOK_SECRET_HEADER}: ${secret}' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '{"key": "value"}'`,
  ].join("\n");
}

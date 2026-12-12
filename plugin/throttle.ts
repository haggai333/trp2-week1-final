/**
 * Rate throttle for Pi (separate from the router; identical for A, B and Best).
 * Added 2026-12-12 ~18:40 EAT after Gemini free-tier 429s:
 *   GenerateRequestsPerMinutePerProjectPerModel-FreeTier = 15, GenerateContentInputTokensPerModelPerMinute-FreeTier = 250000.
 * Per provider, rolling 60 s window. Only providers listed in BUDGETS are held back (Groq is not).
 * It only WAITS before a request; it never changes prompts, payloads or the model.
 * Trace: <dir>/throttle.jsonl, one line per LLM call: provider, wait_ms, window usage before the call.
 */
import * as fs from "node:fs";
import * as path from "node:path";

const BUDGETS: Record<string, { tokensPerMin: number; requestsPerMin: number }> = {
  google: { tokensPerMin: 200_000, requestsPerMin: 12 },
};
const WINDOW_MS = 60_000;
if (process.env.THROTTLE_TEST_GOOGLE_RPM) BUDGETS.google.requestsPerMin = Number(process.env.THROTTLE_TEST_GOOGLE_RPM); // test only

export function throttleExtension(pi: any) {
  const dir = process.env.THROTTLE_TRACE_DIR || (fs.existsSync("/logs/agent") ? "/logs/agent/throttle" : path.join(process.cwd(), "traces"));
  fs.mkdirSync(dir, { recursive: true });
  const log = (r: any) => fs.appendFileSync(path.join(dir, "throttle.jsonl"), JSON.stringify(r) + "\n");
  const hist: Record<string, { t: number; tokens: number }[]> = {};
  let pending: { t: number; tokens: number } | null = null;
  let totalWait = 0, calls = 0;
  const g = globalThis as any;
  g.__throttle = { lastWaitMs: 0, totalWaitMs: 0 };

  pi.on("before_provider_request", async (_e: any, ctx: any) => {
    const provider = String(ctx.model?.provider || "unknown");
    const budget = BUDGETS[provider];
    const est = Math.max(1, Number(ctx.getContextUsage?.()?.tokens ?? 0));
    const h = (hist[provider] = hist[provider] || []);
    const start = Date.now();
    let waited = 0;
    if (budget) {
      for (;;) {
        const now = Date.now();
        while (h.length && now - h[0].t >= WINDOW_MS) h.shift();
        const used = h.reduce((a, b) => a + b.tokens, 0);
        if (h.length < budget.requestsPerMin && used + est <= budget.tokensPerMin) break;
        if (h.length === 0) break; // a single request larger than the budget: send it, never deadlock
        const wait = Math.max(250, h[0].t + WINDOW_MS - now + 50);
        await new Promise((r) => setTimeout(r, wait));
      }
      waited = Date.now() - start;
    }
    pending = { t: Date.now(), tokens: est };
    h.push(pending);
    totalWait += waited; calls += 1;
    g.__throttle.lastWaitMs = waited; g.__throttle.totalWaitMs = totalWait;
    log({ ts: new Date().toISOString(), call: calls, provider, throttled: !!budget, wait_ms: waited, est_prompt_tokens: est,
          window_requests_before: h.length - 1, window_tokens_before: h.slice(0, -1).reduce((a, b) => a + b.tokens, 0) });
  });

  // After the call: replace the estimate with the provider-reported prompt tokens.
  pi.on("message_end", (e: any) => {
    const m = e.message;
    if (m?.role !== "assistant" || !pending) return;
    const u = m.usage || {};
    const actual = (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
    if (actual > 0) pending.tokens = actual;
    pending = null;
  });

  pi.on("agent_settled", () => fs.writeFileSync(path.join(dir, "throttle_summary.json"),
    JSON.stringify({ calls, total_wait_ms: totalWait, budgets: BUDGETS, window_ms: WINDOW_MS }, null, 2)));
}

export default throttleExtension;

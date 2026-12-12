/**
 * Copperline routing plugin for Pi (@earendil-works/pi-coding-agent 1.10.0).
 *
 * Routes every LLM call (level 1) and delegated sub-tasks (level 2) between the
 * models listed in policy.yaml. Engines advise; the policy has the last word
 * (floors are applied last, so advice can raise a tier but never go below a floor).
 *
 * Load:   pi -e plugin/router.ts            (policy from $ROUTER_POLICY or ./policy.json)
 * OFF:    ROUTER_OFF=1  -> every call pinned to policy.pinned_model (still traced)
 * Traces: $ROUTER_TRACE_DIR/decisions.jsonl (one record per decision), receipt.json
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

// Replaced with the JSON policy when bundled for Harbor (scripts/bundle_plugin.py).
const EMBEDDED_POLICY: any = /*__POLICY_JSON__*/ null;

// ---------------------------------------------------------------- types
type Tier = "strong" | "cheap";
export interface Advice { model: Tier; effort: string | null; confidence: number; reason: string }
export interface Features {
  callIndex: number; current: Tier; callsSinceSwitch: number;
  failedCmdStreak: number; failingTestRuns: number; testsPassedSinceLast: boolean;
  maxEditsSameFile: number; turnsNoProgress: number; cleanTurnsOnStrong: number;
  spentUsd: number; prefixTokens: number; secondsSinceLastCall: number | null;
  cacheReset: string | null; floorTier: number; floorPath: string | null;
}
export interface Engine { name: string; decide(f: Features, p: any): Advice }

// ---------------------------------------------------------------- policy
// Guard G0 (root cause shared by all three interim scenarios: "renamed-field-read-as-default"):
// a missing, renamed or unknown policy field must stop the run, never fall back to a default.
const REQUIRED: Record<string, string[]> = {
  "": ["version", "updated", "owner", "models", "start_model", "routing_enabled", "pinned_model", "cost_ceiling_per_task_usd",
       "latency_target_ms_per_call", "floors", "step_up", "step_down", "no_switch", "engine", "tool_guard"],
  step_up: ["failed_commands_in_a_row", "failing_test_runs", "edits_to_same_file", "turns_without_progress",
            "provider_error_on_cheap", "max_provider_error_recoveries"],
  step_down: ["after_successful_turns_on_strong", "or_when_tests_pass", "only_if_switch_pays_back_within_calls"],
  no_switch: ["min_calls_between_switches", "keep_warm_cache_unless_step_up"],
  tool_guard: ["bash_default_timeout_s", "bash_max_timeout_s", "block_search_outside_repo"],
};
export function validatePolicy(pol: any): any {
  const errs: string[] = [];
  for (const [sec, keys] of Object.entries(REQUIRED)) {
    const obj = sec ? pol[sec] : pol;
    if (obj == null || typeof obj !== "object") { errs.push(`missing section ${sec}`); continue; }
    for (const k of keys) if (!(k in obj)) errs.push(`missing ${sec ? sec + "." : ""}${k}`);
    for (const k of Object.keys(obj)) if (!keys.includes(k)) errs.push(`unknown ${sec ? sec + "." : ""}${k}`);
  }
  for (const t of ["strong", "cheap"]) for (const k of ["id", "tier", "price", "cache_ttl_seconds"])
    if (pol.models?.[t]?.[k] == null) errs.push(`missing models.${t}.${k}`);
  for (const fl of pol.floors || []) if (typeof fl.path !== "string" || typeof fl.min_tier !== "number") errs.push(`bad floor ${JSON.stringify(fl)}`);
  if (errs.length) throw new Error(`router: policy rejected (no defaults applied): ${errs.join("; ")}`);
  return pol;
}
function loadPolicy(): any {
  if (EMBEDDED_POLICY) return validatePolicy(EMBEDDED_POLICY);
  const p = process.env.ROUTER_POLICY || path.join(__dirname, "policy.json");
  return validatePolicy(JSON.parse(fs.readFileSync(p, "utf8")));
}
const tierNum = (pol: any, t: Tier) => pol.models[t].tier as number;
const splitId = (id: string) => { const i = id.indexOf("/"); return { provider: id.slice(0, i), id: id.slice(i + 1) }; };

// ---------------------------------------------------------------- engines
/** (a) Rules engine: fixed thresholds from the policy, no LLM. */
export const rulesEngine: Engine = {
  name: "rules",
  decide(f, p) {
    const s = p.step_up;
    if (f.failedCmdStreak >= s.failed_commands_in_a_row) return { model: "strong", effort: null, confidence: 0.8, reason: `step_up.failed_commands(${f.failedCmdStreak})` };
    if (f.failingTestRuns >= s.failing_test_runs && !f.testsPassedSinceLast) return { model: "strong", effort: null, confidence: 0.8, reason: `step_up.failing_tests(${f.failingTestRuns})` };
    if (f.maxEditsSameFile >= s.edits_to_same_file) return { model: "strong", effort: null, confidence: 0.7, reason: `step_up.repeated_edits(${f.maxEditsSameFile})` };
    if (f.turnsNoProgress >= s.turns_without_progress) return { model: "strong", effort: null, confidence: 0.6, reason: `step_up.no_progress(${f.turnsNoProgress})` };
    if (f.current === "strong") {
      if (p.step_down.or_when_tests_pass && f.testsPassedSinceLast) return { model: "cheap", effort: null, confidence: 0.7, reason: "step_down.tests_pass" };
      if (f.cleanTurnsOnStrong >= p.step_down.after_successful_turns_on_strong) return { model: "cheap", effort: null, confidence: 0.6, reason: `step_down.clean_turns(${f.cleanTurnsOnStrong})` };
    }
    return { model: f.current, effort: null, confidence: 0.5, reason: "stay.no_signal" };
  },
};

/** (b) Scoring engine: weighted difficulty score in [0,1] with hysteresis. */
export const scoreEngine: Engine = {
  name: "score",
  decide(f, p) {
    const s = p.step_up;
    const score = Math.max(0, Math.min(1,
      0.35 * Math.min(f.failedCmdStreak / s.failed_commands_in_a_row, 1) +
      0.35 * (f.failingTestRuns > 0 && !f.testsPassedSinceLast ? 1 : 0) +
      0.15 * Math.min(f.maxEditsSameFile / s.edits_to_same_file, 1) +
      0.15 * Math.min(f.turnsNoProgress / s.turns_without_progress, 1) -
      (f.testsPassedSinceLast ? 0.3 : 0) - 0.03 * f.cleanTurnsOnStrong));
    const threshold = f.current === "strong" ? 0.3 : 0.5; // hysteresis
    const model: Tier = score >= threshold ? "strong" : "cheap";
    return { model, effort: null, confidence: Math.round(Math.min(1, Math.abs(score - threshold) * 2) * 100) / 100, reason: `score=${score.toFixed(2)} thr=${threshold}` };
  },
};
const ENGINES: Record<string, Engine> = { rules: rulesEngine, score: scoreEngine };

// ---------------------------------------------------------------- switch-cost estimator
export function estimateSwitch(p: any, from: Tier, to: Tier, f: Features, avgOut: number, prevPrefix: number) {
  const pf = p.models[from].price, pt = p.models[to].price, M = 1e6;
  const ttl = p.models[from].cache_ttl_seconds;
  const warm = f.secondsSinceLastCall != null && f.secondsSinceLastCall < ttl && f.cacheReset == null;
  const P = f.prefixTokens, fresh = Math.max(0, P - prevPrefix);
  const stay = warm
    ? (prevPrefix * pf.cached_input + fresh * pf.cache_write + avgOut * pf.output) / M
    : (P * pf.cache_write + avgOut * pf.output) / M;
  const sw = (P * pt.cache_write + avgOut * pt.output) / M; // new model: always cold
  const steadyFrom = (P * pf.cached_input + avgOut * pf.output) / M;
  const steadyTo = (P * pt.cached_input + avgOut * pt.output) / M;
  const savingPerCall = steadyFrom - steadyTo;
  const penalty = sw - stay;
  const paybackCalls = penalty <= 0 ? 0 : savingPerCall > 0 ? penalty / savingPerCall : Infinity;
  return { cache: warm ? "warm" : "cold", prefix_tokens: P, stay_usd: +stay.toFixed(6), switch_usd: +sw.toFixed(6),
           penalty_usd: +penalty.toFixed(6), saving_per_call_usd: +savingPerCall.toFixed(6),
           payback_calls: Number.isFinite(paybackCalls) ? +paybackCalls.toFixed(2) : null, ttl_s: ttl,
           note: "list-price estimate; cache_write premium per policy" };
}

// ---------------------------------------------------------------- policy layer
export function applyPolicy(p: any, f: Features, adv: Advice, est: any, off: boolean): { model: Tier; rule: string } {
  if (off) return { model: p.pinned_model, rule: "routing_off.pinned" };
  let model = adv.model, rule = `engine:${adv.reason}`;
  const stepUp = model === "strong" && f.current === "cheap";
  const stepDown = model === "cheap" && f.current === "strong";
  if (f.spentUsd >= 0.8 * p.cost_ceiling_per_task_usd && model === "strong") { model = "cheap"; rule = "cost_ceiling.force_cheap"; }
  else if ((stepUp || stepDown) && f.callsSinceSwitch < p.no_switch.min_calls_between_switches) { model = f.current; rule = `no_switch.min_calls(${f.callsSinceSwitch})`; }
  else if (stepDown && p.no_switch.keep_warm_cache_unless_step_up && est.cache === "warm" && f.cacheReset == null
           && !(est.payback_calls != null && est.payback_calls <= p.step_down.only_if_switch_pays_back_within_calls)) {
    model = f.current; rule = `no_switch.warm_cache(payback=${est.payback_calls})`;
  }
  // Floors LAST: advice may raise a tier, never go below a floor.
  if (f.floorTier > tierNum(p, model)) {
    const up = (Object.keys(p.models) as Tier[]).find((t) => tierNum(p, t) >= f.floorTier)!;
    model = up; rule = `floor:${f.floorPath}>=tier${f.floorTier}`;
  }
  return { model, rule };
}

// ---------------------------------------------------------------- the extension
export function routerExtension(pi: any) {
  const pol = loadPolicy();
  const off = process.env.ROUTER_OFF === "1" || pol.routing_enabled === false;
  const engine = ENGINES[process.env.ROUTER_ENGINE || pol.engine] || rulesEngine;
  const traceDir = process.env.ROUTER_TRACE_DIR || path.join(process.cwd(), "traces");
  const taskId = process.env.ROUTER_TASK_ID || "unknown";
  const forceAt = Number(process.env.ROUTER_FORCE_SWITCH_AT_CALL || 0); // test hook only
  fs.mkdirSync(traceDir, { recursive: true });
  const polHash = createHash("sha256").update(JSON.stringify(pol)).digest("hex").slice(0, 12);
  const trace = (rec: any) => fs.appendFileSync(path.join(traceDir, "decisions.jsonl"), JSON.stringify({ policy_version: pol.version, policy_sha: polHash, ...rec }) + "\n");

  const st = {
    current: (off ? pol.pinned_model : pol.start_model) as Tier, callIndex: 0, callsSinceSwitch: 99,
    failedCmdStreak: 0, failingTestRuns: 0, testsPassedSinceLast: false, edits: {} as Record<string, number>,
    turnsNoProgress: 0, cleanTurnsOnStrong: 0, progressThisTurn: false, errorThisTurn: false,
    spentUsd: 0, lastCallEnd: null as number | null, prevPrefix: 0, outs: [] as number[],
    cacheReset: "session_start" as string | null, floorTier: 0, floorPath: null as string | null,
    pending: null as any, callStart: 0, switches: 0, decisions: [] as any[],
    mix: {} as Record<string, { calls: number; usd: number }>, tok: { input: 0, cached: 0, write: 0, output: 0 },
    pinnedUsd: 0, latencies: [] as number[], providerError: null as any, recoveries: 0,
    stepUps: {} as Record<string, number>,
  };

  const notePath = (p: string) => {
    for (const fl of pol.floors || []) if (p && p.includes(fl.path) && fl.min_tier > st.floorTier) { st.floorTier = fl.min_tier; st.floorPath = fl.path; }
  };
  const priceOf = (t: Tier, u: any) => {
    const pr = pol.models[t].price;
    return ((u.input || 0) * pr.input + (u.cacheRead || 0) * pr.cached_input + (u.cacheWrite || 0) * pr.cache_write + (u.output || 0) * pr.output) / 1e6;
  };
  const setTier = async (t: Tier, ctx: any) => {
    const { provider, id } = splitId(pol.models[t].id);
    const m = ctx.modelRegistry.find(provider, id);
    if (!m) throw new Error(`router: model ${pol.models[t].id} not in catalog`);
    return pi.setModel(m);
  };

  // --- signals from tools
  pi.on("tool_execution_start", (e: any) => {
    const a = e.args || {};
    notePath(String(a.path || a.file_path || a.command || ""));
  });
  pi.on("tool_execution_end", (e: any) => {
    const text = JSON.stringify(e.result?.content ?? e.result ?? "").slice(-4000);
    if (e.toolName === "bash") {
      const cmd = String(e.args?.command || "");
      const failed = e.isError || /exit(ed)? (with )?code:? ?[1-9]/i.test(text) || /Command exited with code [1-9]/.test(text);
      st.failedCmdStreak = failed ? st.failedCmdStreak + 1 : 0;
      if (failed) st.errorThisTurn = true;
      if (/pytest|unittest|tox|nox|npm (run )?test|go test|cargo test|make test/.test(cmd)) {
        const bad = /\b\d+ (failed|errors?)\b|FAILED|ERROR:|Traceback/.test(text);
        const good = /\b\d+ passed\b/.test(text) && !bad;
        if (bad) { st.failingTestRuns += 1; st.testsPassedSinceLast = false; }
        if (good) { st.testsPassedSinceLast = true; st.progressThisTurn = true; }
      }
    } else if ((e.toolName === "edit" || e.toolName === "write") && !e.isError) {
      const p = String(e.args?.path || e.args?.file_path || "");
      st.edits[p] = (st.edits[p] || 0) + 1; st.progressThisTurn = true;
    } else if (e.isError) st.errorThisTurn = true;
  });

  // --- cache resets (cheap moments to switch)
  // Guard G2 (interim scenario "Spend climbs after a long Pi session"): compaction rewrites the
  // prefix, so the provider cache is gone; never estimate the next call as warm.
  pi.on("session_compact", () => { st.cacheReset = "compaction"; st.prevPrefix = 0; });
  // Guard G3 (interim scenario "The green build that should not ship"): a floor path named in the
  // task text itself (ticket) raises the floor before the first call.
  pi.on("before_agent_start", (e: any) => { notePath(String(e.prompt ?? e.text ?? "")); });

  // --- level 1: route each LLM call, before the request is sent
  pi.on("turn_start", async (_e: any, ctx: any) => {
    const now = Date.now();
    const since = st.lastCallEnd == null ? null : (now - st.lastCallEnd) / 1000;
    if (since != null && since > pol.models[st.current].cache_ttl_seconds && !st.cacheReset) st.cacheReset = "idle_gt_ttl";
    const usage = ctx.getContextUsage?.();
    const f: Features = {
      callIndex: st.callIndex, current: st.current, callsSinceSwitch: st.callsSinceSwitch,
      failedCmdStreak: st.failedCmdStreak, failingTestRuns: st.failingTestRuns, testsPassedSinceLast: st.testsPassedSinceLast,
      maxEditsSameFile: Math.max(0, ...Object.values(st.edits)), turnsNoProgress: st.turnsNoProgress,
      cleanTurnsOnStrong: st.cleanTurnsOnStrong, spentUsd: +st.spentUsd.toFixed(6),
      prefixTokens: usage?.tokens ?? st.prevPrefix, secondsSinceLastCall: since == null ? null : +since.toFixed(1),
      cacheReset: st.cacheReset, floorTier: st.floorTier, floorPath: st.floorPath,
    };
    const adv = engine.decide(f, pol);
    const avgOut = st.outs.length ? st.outs.slice(-5).reduce((a, b) => a + b, 0) / Math.min(5, st.outs.length) : 500;
    const target: Tier = adv.model;
    const est = estimateSwitch(pol, st.current, target === st.current ? (st.current === "strong" ? "cheap" : "strong") : target, f, avgOut, st.prevPrefix);
    let { model, rule } = applyPolicy(pol, f, adv, est, off);
    if (forceAt && st.callIndex === forceAt) { model = st.current === "strong" ? "cheap" : "strong"; rule = `test.force_switch_at_call_${forceAt}`; }
    const switched = model !== st.current || st.callIndex === 0;
    if (switched) {
      const ok = await setTier(model, ctx);
      if (!ok) { rule += "|setModel_failed_kept_current"; model = st.current; }
      else if (st.callIndex > 0) { st.switches += 1; st.callsSinceSwitch = 0; st.cleanTurnsOnStrong = 0; }
    }
    if (adv.effort) pi.setThinkingLevel(adv.effort);
    st.current = model;
    st.pending = { ts: new Date(now).toISOString(), task: taskId, level: "call", call_index: st.callIndex,
      engine: engine.name, engine_input: f, engine_output: adv, policy_rule: rule, routing_off: off,
      decided_model: pol.models[model].id, switched: switched && st.callIndex > 0, estimate: est };
    st.callStart = now; st.cacheReset = null;
  });

  // Cross-provider switch fix (found by the mid-run switch test, see traces/switch-test):
  // Gemini 3.x rejects history whose functionCall parts lack a thought_signature (HTTP 400) —
  // which is every tool call made by another provider. Google documents a placeholder value
  // for exactly this case (history from other models); we set it only where it is missing.
  pi.on("before_provider_request", (e: any) => {
    const pl = e.payload;
    if (st.pending) st.pending.request_model_in_payload = pl?.model ?? null;
    if (process.env.ROUTER_TEST_FAIL_CHEAP_AT_CALL && st.current === "cheap" && st.callIndex === Number(process.env.ROUTER_TEST_FAIL_CHEAP_AT_CALL))
      return { ...pl, model: "router-test-nonexistent-model" }; // test only: makes the provider return an error
    if (!Array.isArray(pl?.contents)) return;
    let patched = 0;
    for (const c of pl.contents) for (const part of c.parts || [])
      if (part.functionCall && !part.thoughtSignature) { part.thoughtSignature = "skip_thought_signature_validator"; patched++; }
    if (st.pending) st.pending.foreign_tool_calls_patched = patched;
    return patched ? pl : undefined;
  });

  // --- after the call: provider-reported usage, and whether the switch took effect
  pi.on("message_end", (e: any) => {
    const m = e.message;
    if (m?.role !== "assistant" || !st.pending) return;
    const u = m.usage || {};
    const latency = Date.now() - st.callStart;
    const usd = priceOf(st.current, u);
    const pinned = priceOf(pol.pinned_model, u); // same tokens, priced at A's model
    st.spentUsd += usd; st.pinnedUsd += pinned; st.latencies.push(latency);
    st.tok.input += u.input || 0; st.tok.cached += u.cacheRead || 0; st.tok.write += u.cacheWrite || 0; st.tok.output += u.output || 0;
    const key = pol.models[st.current].id; st.mix[key] = st.mix[key] || { calls: 0, usd: 0 };
    st.mix[key].calls += 1; st.mix[key].usd += usd;
    st.outs.push(u.output || 0);
    st.prevPrefix = (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0);
    const served = `${m.provider}/${m.model}`;
    const rec = { ...st.pending, reported_usage: { input: u.input, cached: u.cacheRead, cache_write: u.cacheWrite, output: u.output, provider_cost: u.cost?.total ?? null },
      list_price_usd: +usd.toFixed(6), latency_ms: latency, served_model: served,
      throttle_wait_ms: (globalThis as any).__throttle?.lastWaitMs ?? null,
      latency_ms_excl_throttle: latency - ((globalThis as any).__throttle?.lastWaitMs ?? 0),
      // Guard G1 check (interim scenario "The unexpectedly expensive switch"): compare the estimator's
      // cache state with what the provider reported. A mismatch is logged, never hidden.
      estimate_check: st.pending.level === "call" ? {
        estimated_cache: st.pending.estimate.cache,
        observed_cached_tokens: u.cacheRead || 0,
        mismatch: st.pending.estimate.cache === "cold" ? false : (u.cacheRead || 0) === 0 && !st.pending.switched,
      } : null,
      guards: { G1_real_cache_state: true, G2_compaction_reset: st.pending.engine_input.cacheReset === "compaction", G3_floor_after_engine: String(st.pending.policy_rule).startsWith("floor:") },
      applied_on_this_call: served === st.pending.decided_model || served.endsWith(splitId(st.pending.decided_model).id),
      stop_reason: m.stopReason, error: m.errorMessage ?? null };
    trace(rec); st.decisions.push(rec); st.pending = null;
    if (m.stopReason === "error") st.providerError = { model: key, error: String(m.errorMessage || "").slice(0, 300), call_index: st.callIndex };
    else st.providerError = null;
    if (rec.switched && /step_up/.test(String(rec.policy_rule))) { const r = String(rec.policy_rule).replace(/^engine:/, "").split("(")[0]; st.stepUps[r] = (st.stepUps[r] || 0) + 1; }
    st.callIndex += 1; st.callsSinceSwitch += 1; st.lastCallEnd = Date.now();
  });

  pi.on("turn_end", () => {
    st.turnsNoProgress = st.progressThisTurn ? 0 : st.turnsNoProgress + 1;
    if (st.current === "strong") st.cleanTurnsOnStrong = st.errorThisTurn ? 0 : st.cleanTurnsOnStrong + 1;
    st.progressThisTurn = false; st.errorThisTurn = false;
  });

  // --- step_up.provider_error (policy v5, added 2026-12-12 18:20 EAT after gpt-oss-20b produced the
  // malformed tool name "read<|channel|>commentary" on olofk__fusesoc-776_interface and Pi ended the run):
  // if the CHEAP model's last call ended in a provider error, switch to the strong model and continue.
  pi.on("agent_before_settle", async (e: any, ctx: any) => {
    const pe = st.providerError;
    if (off || !pe || !pol.step_up.provider_error_on_cheap || st.current !== "cheap") return;
    if (st.recoveries >= pol.step_up.max_provider_error_recoveries) return;
    const ok = await setTier("strong", ctx);
    const rec = { ts: new Date().toISOString(), task: taskId, level: "call", call_index: st.callIndex, engine: "policy",
      engine_input: { provider_error: pe }, engine_output: { model: "strong", effort: null, confidence: 1 },
      policy_rule: "step_up.provider_error", from_model: pol.models.cheap.id, to_model: pol.models.strong.id,
      decided_model: pol.models.strong.id, switched: !!ok, recovery_n: st.recoveries + 1, setModel_ok: !!ok };
    trace(rec); st.decisions.push(rec);
    if (!ok) return;
    st.recoveries += 1; st.current = "strong"; st.switches += 1; st.callsSinceSwitch = 0; st.cleanTurnsOnStrong = 0;
    st.stepUps["step_up.provider_error"] = (st.stepUps["step_up.provider_error"] || 0) + 1;
    st.providerError = null; st.cacheReset = "model_switch_after_error";
    return { entries: [...(e.entries || []), { type: "custom_message", customType: "router-recovery",
      content: "The previous model call failed with a provider error. Continue the task from where you were.", display: false }], continue: true };
  });

  // --- tool guard (policy v6, added 2026-12-12 ~20:10 EAT after two Best losses, copier and olofk:
  // the cheap model ran `grep -R ... ..` with no timeout, the command never returned, and the agent hit its
  // 1200 s timeout. The router decides per LLM call, so a hung tool call blinds it. The guard acts on the tool call.)
  const SEARCH_OUTSIDE = /\b(grep|rg|ag|find|ls|du|tree)\b[^|;&]*?(\s|=)(\.\.(\/[^\s]*)?|\/)(?=\s|$|["'|;&)])/;
  pi.on("tool_call", (e: any) => {
    if (e.toolName !== "bash" || !e.input) return;
    const g = pol.tool_guard, cmd = String(e.input.command || "");
    const rec: any = { ts: new Date().toISOString(), task: taskId, level: "tool_guard", call_index: st.callIndex, command: cmd.slice(0, 300) };
    if (g.block_search_outside_repo && SEARCH_OUTSIDE.test(cmd)) {
      trace({ ...rec, action: "blocked", rule: "tool_guard.search_outside_repo" });
      return { block: true, reason: "Blocked by router policy: searching outside the repository (`..` or `/`) can run for a very long time. Search inside the repository, e.g. `grep -rn PATTERN .` or `git grep PATTERN`." };
    }
    const t = Number(e.input.timeout);
    const fixed = !Number.isFinite(t) || t <= 0 ? g.bash_default_timeout_s : Math.min(t, g.bash_max_timeout_s);
    if (fixed !== t) { trace({ ...rec, action: "timeout_set", rule: "tool_guard.bash_timeout", from: Number.isFinite(t) ? t : null, to: fixed }); e.input.timeout = fixed; }
  });

  // --- level 2: hand a sub-task to a fresh context with a written spec
  pi.registerTool({
    name: "delegate_subtask",
    label: "Delegate sub-task",
    description: "Hand a self-contained sub-task (e.g. 'write a regression test for X', 'find where Y is defined') to a fresh agent with its own context. Give a complete written spec: goal, files, constraints, what to return. Returns the sub-agent's final answer.",
    parameters: { type: "object", properties: { title: { type: "string" }, spec: { type: "string" } }, required: ["title", "spec"] },
    async execute(_id: string, params: any, signal: any, _onUpdate: any, ctx: any) {
      const n = st.decisions.filter((d) => d.level === "subtask").length + 1;
      notePath(params.spec);
      const hard = /test|debug|fail|race|concurren|security|auth|payment/i.test(params.spec) || params.spec.length > 1500;
      let tier: Tier = off ? pol.pinned_model : hard ? "strong" : "cheap";
      let rule = off ? "routing_off.pinned" : hard ? "subtask.rules.hard_spec" : "subtask.rules.simple_spec";
      if (st.floorTier > tierNum(pol, tier)) { tier = "strong"; rule = `floor:${st.floorPath}>=tier${st.floorTier}`; }
      const specFile = path.join(traceDir, `subtask-${n}.md`);
      fs.writeFileSync(specFile, `# ${params.title}\n\n${params.spec}\n`);
      const { provider, id } = splitId(pol.models[tier].id);
      const t0 = Date.now();
      const out = await new Promise<string>((resolve) => {
        const child = spawn(process.execPath, [process.env.ROUTER_SUBTASK_PI || process.argv[1], "--print", "--mode", "json", "--no-session", "--provider", provider, "--model", id, `Read and do the task in ${specFile}. Reply with a short final answer.`],
          { cwd: ctx.cwd, env: process.env, signal });
        let buf = ""; child.stdout.on("data", (d) => (buf += d)); child.on("close", () => resolve(buf)); child.on("error", () => resolve(buf));
        setTimeout(() => child.kill("SIGTERM"), 600_000);
      });
      const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }; let answer = "";
      for (const line of out.split("\n")) {
        try { const ev = JSON.parse(line); const m = ev.message;
          if (ev.type === "message_end" && m?.role === "assistant") {
            for (const k of Object.keys(usage) as (keyof typeof usage)[]) usage[k] += m.usage?.[k] || 0;
            answer = (m.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n") || answer;
          } } catch { /* non-JSON line */ }
      }
      const usd = priceOf(tier, usage); st.spentUsd += usd; st.pinnedUsd += priceOf(pol.pinned_model, usage);
      const key = pol.models[tier].id; st.mix[key] = st.mix[key] || { calls: 0, usd: 0 }; st.mix[key].calls += 1; st.mix[key].usd += usd;
      const rec = { ts: new Date().toISOString(), task: taskId, level: "subtask", title: params.title, spec_file: path.basename(specFile),
        engine: "subtask-rules", engine_input: { spec_chars: params.spec.length, hard, floorTier: st.floorTier },
        engine_output: { model: tier, effort: null, confidence: 0.6 }, policy_rule: rule, decided_model: key,
        cache_reset: "new_subtask (fresh context, cold cache by design)", reported_usage: usage, list_price_usd: +usd.toFixed(6), latency_ms: Date.now() - t0 };
      trace(rec); st.decisions.push(rec);
      return { content: [{ type: "text", text: answer || "(sub-agent returned no text)" }], details: rec };
    },
  });

  // --- /route: explain recent decisions
  const receipt = () => {
    const tot = st.tok.input + st.tok.cached + st.tok.write;
    const lat = [...st.latencies].sort((a, b) => a - b);
    return { task: taskId, routing_off: off, engine: engine.name, calls: st.callIndex, switches: st.switches, model_mix: st.mix,
      cost_usd_list_price: +st.spentUsd.toFixed(6), tokens: st.tok, cache_hit_rate: tot ? +(st.tok.cached / tot).toFixed(4) : null,
      median_latency_ms: lat.length ? lat[Math.floor(lat.length / 2)] : null,
      estimate_if_pinned_to_A_usd: { value: +st.pinnedUsd.toFixed(6), label: "estimate: same reported tokens priced at the pinned model; ignores that A would take a different path" },
      floor_hit: st.floorPath, step_ups: st.stepUps, provider_error_recoveries: st.recoveries,
      policy_version: pol.version, policy_sha: polHash };
  };
  pi.registerCommand("route", {
    description: "Explain recent routing decisions",
    handler: async (_args: string, ctx: any) => {
      const lines = st.decisions.slice(-10).map((d) => `#${d.call_index ?? "sub"} ${d.decided_model.split("/").pop()} ← ${d.policy_rule} (conf ${d.engine_output?.confidence}; stay $${d.estimate?.stay_usd} vs switch $${d.estimate?.switch_usd}, cache ${d.estimate?.cache})`);
      ctx.ui.notify([`routing ${off ? "OFF (pinned)" : "ON"} · engine=${engine.name}`, ...lines, JSON.stringify(receipt())].join("\n"), "info");
    },
  });

  // --- end-of-task receipt
  const writeReceipt = () => fs.writeFileSync(path.join(traceDir, "receipt.json"), JSON.stringify(receipt(), null, 2));
  pi.on("agent_settled", writeReceipt);
  pi.on("session_shutdown", writeReceipt);
}

export default routerExtension;

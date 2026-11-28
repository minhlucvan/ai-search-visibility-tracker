import { Actor, log } from 'apify';
import { parseBrand, analyzeAnswer, changeType } from './analyze.js';
import { ask, askAnthropic, PROVIDERS, openrouterModelIds } from './llm.js';
import { mapLimit } from './util.js';

await Actor.init();
const input = (await Actor.getInput()) || {};

const brand = parseBrand([input.brand, ...(input.brandAliases || []), ...(input.brandDomains || [])].filter(Boolean).join('|'));
if (!brand) await Actor.fail('Set "brand" (your brand name). Aliases and domains are optional.');
const competitors = (input.competitors || []).map(parseBrand).filter(Boolean);
const prompts = (input.prompts || []).map((p) => String(p).trim()).filter(Boolean);
if (!prompts.length) await Actor.fail('Add at least one prompt, e.g. "What is the best CRM for a 10-person startup?"');

// ---- engines (official APIs only, the user's own keys)
const engines = [];
const orKey = input.openrouterApiKey || process.env.OPENROUTER_API_KEY;
if (orKey) {
    const known = await openrouterModelIds();
    for (const raw of input.openrouterModels?.length ? input.openrouterModels : ['openai/gpt-6.2-astra', 'anthropic/claude-sonnet-5.5', 'google/gemini-4-neon', 'perplexity/sonar']) {
        const base = String(raw).trim();
        if (known && !known.has(base.split(':')[0])) { log.warning(`OpenRouter model "${base}" not found in the public model list; skipping.`); continue; }
        const online = input.webSearch !== false && !base.startsWith('perplexity/') && !base.includes(':');
        engines.push({ provider: 'openrouter', baseUrl: PROVIDERS.openrouter, apiKey: orKey, model: online ? `${base}:online` : base, label: base, webSearch: online || base.startsWith('perplexity/') });
    }
}
const pxKey = input.perplexityApiKey || process.env.PERPLEXITY_API_KEY;
if (pxKey) for (const m of input.perplexityModels?.length ? input.perplexityModels : ['sonar']) engines.push({ provider: 'perplexity', baseUrl: PROVIDERS.perplexity, apiKey: pxKey, model: m, label: `perplexity/${m}`, webSearch: true });
const oaKey = input.openaiApiKey || process.env.OPENAI_API_KEY;
if (oaKey) for (const m of input.openaiModels || []) engines.push({ provider: 'openai', baseUrl: PROVIDERS.openai, apiKey: oaKey, model: m, label: `openai/${m}`, webSearch: false });
const anKey = input.anthropicApiKey || process.env.ANTHROPIC_API_KEY;
if (anKey) for (const m of input.anthropicModels || []) engines.push({ provider: 'anthropic', format: 'anthropic', baseUrl: PROVIDERS.anthropic, apiKey: anKey, model: m, label: `anthropic/${m}`, webSearch: false });
const cuKey = input.customApiKey || process.env.CUSTOM_LLM_API_KEY;
const cuBase = input.customBaseUrl || process.env.CUSTOM_LLM_BASE_URL;
if (cuKey && cuBase) for (const m of input.customModels || []) engines.push({ provider: 'custom', format: (input.customApiFormat === 'anthropic' || (input.customApiFormat !== 'openai' && /^claude/i.test(m))) ? 'anthropic' : 'openai', baseUrl: cuBase, apiKey: cuKey, model: m, label: m, webSearch: false });
if (!engines.length) await Actor.fail('Add at least one API key: OpenRouter (one key for GPT, Claude, Gemini, Grok, Perplexity), Perplexity, OpenAI, or a custom OpenAI-compatible endpoint.');

const samples = Math.max(1, Math.min(Number(input.samplesPerPrompt) || 1, 10));
const maxChecks = Math.max(1, Number(input.maxChecksPerRun) || 200);
const mode = input.mode === 'changes' ? 'changes' : 'all';
const includeAnswer = input.includeAnswerText !== false;
const stateKey = String(input.stateKey || brand.name).toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 30) || 'default';
const store = await Actor.openKeyValueStore(`llm-visibility-state-${stateKey}`);
const prevState = (await store.getValue('last')) || {};
const nextState = { ...prevState };

const jobs = [];
for (const prompt of prompts) for (const e of engines) for (let s = 1; s <= samples; s++) jobs.push({ prompt, e, s });
if (jobs.length > maxChecks) log.warning(`${jobs.length} checks requested; running the first ${maxChecks} (maxChecksPerRun).`);
const run = jobs.slice(0, maxChecks);
log.info(`Brand "${brand.name}" vs ${competitors.length} competitors: ${prompts.length} prompts × ${engines.length} models × ${samples} samples = ${run.length} checks`);

const results = [];
let stop = false;
let pushed = 0;
const checkedAt = new Date().toISOString();

await mapLimit(run, Math.max(1, Math.min(Number(input.concurrency) || 4, 10)), async ({ prompt, e, s }) => {
    if (stop) return;
    let row;
    try {
        const r = await (e.format === 'anthropic' ? askAnthropic : ask)({ baseUrl: e.baseUrl, apiKey: e.apiKey, model: e.model, prompt, system: input.systemPrompt || undefined, maxTokens: Number(input.maxAnswerTokens) || 1200, temperature: input.temperature });
        const a = analyzeAnswer(r.answer, brand, competitors, r.citations);
        const key = `${e.label}::${prompt}`.slice(0, 500);
        const ct = s === 1 ? changeType(prevState[key], a) : null;
        if (s === 1) nextState[key] = { m: a.brandMentioned, r: a.brandRank, c: a.brandCited, at: checkedAt };
        row = {
            type: 'answer', brand: brand.name, prompt, provider: e.provider, model: e.label, modelUsed: r.modelUsed, webSearch: e.webSearch, sample: s,
            changeType: ct, previous: ct && ct !== 'new' && prevState[key] ? { brandMentioned: prevState[key].m, brandRank: prevState[key].r, checkedAt: prevState[key].at } : null,
            ...a, ...(includeAnswer ? { answerText: r.answer } : {}), usage: r.usage, latencyMs: r.latencyMs, checkedAt,
        };
    } catch (err) {
        const msg = err.status === 401 || err.status === 403 ? `authentication failed for ${e.provider}` : err.status === 402 ? `${e.provider}: insufficient credits` : `${err.message}${err.body ? `: ${err.body}` : ''}`;
        log.warning(`${e.label} failed on "${prompt.slice(0, 50)}": ${msg}`);
        row = { type: 'answer', brand: brand.name, prompt, provider: e.provider, model: e.label, sample: s, error: msg.slice(0, 300), checkedAt };
    }
    results.push(row);
    if (row.error) return;
    if (mode === 'changes' && (row.changeType === 'unchanged' || row.changeType === null)) return;
    const res = await Actor.pushData(row, 'answer');
    if (res?.eventChargeLimitReached) { stop = true; log.warning('Maximum charge per run reached; stopping.'); }
    pushed++;
});

// ---- summary: share of voice, mention rate, average rank, citation rate (per model and overall)
const ok = results.filter((r) => !r.error);
const brands = [brand.name, ...competitors.map((c) => c.name)];
function stats(rows) {
    if (!rows.length) return { answers: 0 };
    const n = rows.length;
    const sov = Object.fromEntries(brands.map((b) => [b, Math.round((rows.filter((r) => r.brandsMentionedInOrder.includes(b)).length / n) * 1000) / 10]));
    const ranks = rows.filter((r) => r.brandRank).map((r) => r.brandRank);
    return {
        answers: rows.length,
        brandMentionRatePct: sov[brand.name],
        brandAvgRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 100) / 100 : null,
        brandFirstPct: Math.round((rows.filter((r) => r.brandRank === 1).length / n) * 1000) / 10,
        brandCitedPct: Math.round((rows.filter((r) => r.brandCited).length / n) * 1000) / 10,
        shareOfVoicePct: sov,
    };
}
const byModel = Object.fromEntries(engines.map((e) => [e.label, stats(ok.filter((r) => r.model === e.label))]));
const summary = { type: 'summary', brand: brand.name, competitors: competitors.map((c) => c.name), checkedAt, checks: results.length, errors: results.length - ok.length, overall: stats(ok), byModel };
if (input.pushSummaryRow !== false && ok.length) await Actor.pushData(summary);
await Actor.setValue('OUTPUT', summary);
await store.setValue('last', nextState);
if (!ok.length) await Actor.fail(`All ${results.length} checks failed. First error: ${results[0]?.error}`);
await Actor.exit(`Done: ${ok.length} answers, ${brand.name} mentioned in ${summary.overall.brandMentionRatePct}% (avg rank ${summary.overall.brandAvgRank ?? 'n/a'}); ${pushed} rows pushed.`);

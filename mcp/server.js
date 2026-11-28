#!/usr/bin/env node
// MCP server (stdio): does ChatGPT / Claude / Gemini / Grok / Perplexity mention your brand? Rank, competitors, citations, share of voice.
// Keys come from the server's environment (set them in your MCP client config): OPENROUTER_API_KEY, PERPLEXITY_API_KEY,
// OPENAI_API_KEY, ANTHROPIC_API_KEY, or CUSTOM_LLM_BASE_URL + CUSTOM_LLM_API_KEY + CUSTOM_LLM_MODELS (comma-separated).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseBrand, analyzeAnswer, changeType } from './lib/analyze.js';
import { ask, askAnthropic, PROVIDERS } from './lib/llm.js';
import { mapLimit } from './lib/util.js';

const VERSION = '0.1.0';
const STATE_DIR = process.env.AI_VISIBILITY_MCP_STATE_DIR || path.join(os.homedir(), '.cache', 'ai-visibility-mcp');
const env = process.env;
const DEFAULT_OR = (env.OPENROUTER_MODELS || 'openai/gpt-6.2-astra,anthropic/claude-sonnet-5.5,google/gemini-4-neon,perplexity/sonar').split(',').map((s) => s.trim()).filter(Boolean);

function engines(models, webSearch) {
    const out = [];
    const want = (label) => !models?.length || models.some((m) => label === m || label.endsWith(`/${m}`) || label.includes(m));
    if (env.OPENROUTER_API_KEY) for (const m of DEFAULT_OR.concat((models || []).filter((x) => x.includes('/') && !DEFAULT_OR.includes(x)))) {
        if (!want(m)) continue;
        const online = webSearch !== false && !m.startsWith('perplexity/') && !m.includes(':');
        out.push({ format: 'openai', baseUrl: PROVIDERS.openrouter, apiKey: env.OPENROUTER_API_KEY, model: online ? `${m}:online` : m, label: m });
    }
    if (env.PERPLEXITY_API_KEY) for (const m of (env.PERPLEXITY_MODELS || 'sonar').split(',')) if (want(`perplexity/${m}`)) out.push({ format: 'openai', baseUrl: PROVIDERS.perplexity, apiKey: env.PERPLEXITY_API_KEY, model: m, label: `perplexity/${m}` });
    if (env.OPENAI_API_KEY) for (const m of (env.OPENAI_MODELS || '').split(',').filter(Boolean)) if (want(m)) out.push({ format: 'openai', baseUrl: PROVIDERS.openai, apiKey: env.OPENAI_API_KEY, model: m, label: `openai/${m}` });
    if (env.ANTHROPIC_API_KEY) for (const m of (env.ANTHROPIC_MODELS || '').split(',').filter(Boolean)) if (want(m)) out.push({ format: 'anthropic', baseUrl: PROVIDERS.anthropic, apiKey: env.ANTHROPIC_API_KEY, model: m, label: `anthropic/${m}` });
    if (env.CUSTOM_LLM_BASE_URL && env.CUSTOM_LLM_API_KEY) for (const m of (env.CUSTOM_LLM_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean)) if (want(m)) out.push({ format: /^claude/i.test(m) ? 'anthropic' : 'openai', baseUrl: env.CUSTOM_LLM_BASE_URL, apiKey: env.CUSTOM_LLM_API_KEY, model: m, label: m });
    return out;
}

const json = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] });
const fail = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true });
const server = new McpServer({ name: 'ai-search-visibility', version: VERSION });

server.registerTool('list_ai_models', {
    title: 'Which AI models can be checked',
    description: 'Show which providers and models are configured (from the API keys in this server\'s environment).',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
}, async () => {
    const e = engines(null, true);
    return json({ configured: e.map((x) => ({ model: x.label, via: x.baseUrl, webSearch: x.model.endsWith(':online') || x.label.startsWith('perplexity/') })),
        hint: e.length ? undefined : 'Add OPENROUTER_API_KEY (one key for GPT, Claude, Gemini, Grok, Perplexity) to this server\'s env in your MCP client config.' });
});

server.registerTool('check_ai_visibility', {
    title: 'Check brand visibility in AI answers',
    description: 'Ask the configured AI models the given buyer questions and report, per answer: is the brand mentioned, its rank (order of first mention among tracked brands), list position, the sentence describing it, competitors mentioned, cited URLs and whether the brand\'s domain is cited. Returns share of voice per brand overall and per model. With watchName, also reports changes since the last check (gained, lost, rank up/down). Each answer costs model tokens on your own API key.',
    inputSchema: {
        brand: z.string().describe('Brand name, e.g. "HubSpot".'),
        brandAliases: z.array(z.string()).optional(),
        brandDomains: z.array(z.string()).optional().describe('e.g. ["hubspot.com"], to detect citations of your site.'),
        competitors: z.array(z.string()).optional().describe('"Name|alias|domain.com" per competitor.'),
        prompts: z.array(z.string()).min(1).max(30).describe('Buyer questions, e.g. "Best CRM for a 10-person startup?"'),
        models: z.array(z.string()).optional().describe('Subset of configured models (see list_ai_models). Default: all configured.'),
        samples: z.number().int().min(1).max(5).optional().describe('Answers per prompt and model (default 1; 3 gives steadier rates).'),
        webSearch: z.boolean().optional().describe('Use live web search on OpenRouter models (default true).'),
        includeAnswers: z.boolean().optional().describe('Include the full answer text (default false, to save context).'),
        watchName: z.string().max(60).optional().describe('Save results under this name and report changes vs the previous check.'),
    },
    annotations: { readOnlyHint: false, openWorldHint: true },
}, async (a) => {
    const brand = parseBrand([a.brand, ...(a.brandAliases || []), ...(a.brandDomains || [])].join('|'));
    const competitors = (a.competitors || []).map(parseBrand).filter(Boolean);
    const eng = engines(a.models, a.webSearch);
    if (!eng.length) return fail('No models configured. Set OPENROUTER_API_KEY (or another provider key) in this MCP server\'s env, then call list_ai_models.');
    const jobs = [];
    for (const p of a.prompts) for (const e of eng) for (let s = 1; s <= (a.samples ?? 1); s++) jobs.push({ p, e, s });
    if (jobs.length > 120) return fail(`That is ${jobs.length} model calls; keep prompts × models × samples at 120 or fewer per call.`);
    const watchFile = a.watchName ? path.join(STATE_DIR, `${a.watchName.toLowerCase().replace(/[^a-z0-9-]/g, '-')}.json`) : null;
    const prev = watchFile && fs.existsSync(watchFile) ? JSON.parse(fs.readFileSync(watchFile, 'utf8')) : {};
    const next = { ...prev };
    const now = new Date().toISOString();
    const rows = await mapLimit(jobs, 4, async ({ p, e, s }) => {
        try {
            const r = await (e.format === 'anthropic' ? askAnthropic : ask)({ baseUrl: e.baseUrl, apiKey: e.apiKey, model: e.model, prompt: p, maxTokens: 1000 });
            const x = analyzeAnswer(r.answer, brand, competitors, r.citations);
            const key = `${e.label}::${p}`;
            const ct = watchFile && s === 1 ? changeType(prev[key], x) : undefined;
            if (watchFile && s === 1) next[key] = { m: x.brandMentioned, r: x.brandRank, c: x.brandCited, at: now };
            return { model: e.label, prompt: p, sample: s, ...(ct ? { change: ct } : {}), mentioned: x.brandMentioned, rank: x.brandRank, listPosition: x.brandListPosition,
                snippet: x.brandSnippet, brandsInOrder: x.brandsMentionedInOrder, brandCited: x.brandCited, citedDomains: x.citedDomains.slice(0, 8), ...(a.includeAnswers ? { answer: r.answer } : {}) };
        } catch (err) {
            return { model: e.label, prompt: p, sample: s, error: (err.status === 401 || err.status === 403) ? 'authentication failed' : `${err.message}`.slice(0, 200) };
        }
    });
    if (watchFile) { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(watchFile, JSON.stringify(next)); }
    const ok = rows.filter((r) => !r.error);
    const names = [brand.name, ...competitors.map((c) => c.name)];
    const sov = (rs) => Object.fromEntries(names.map((n) => [n, rs.length ? Math.round((rs.filter((r) => r.brandsInOrder.includes(n)).length / rs.length) * 1000) / 10 : null]));
    const ranks = ok.filter((r) => r.rank).map((r) => r.rank);
    const byModel = Object.fromEntries(eng.map((e) => { const rs = ok.filter((r) => r.model === e.label); return [e.label, { answers: rs.length, mentionRatePct: sov(rs)[brand.name], shareOfVoicePct: sov(rs) }]; }));
    return json({
        brand: brand.name, checkedAt: now, answers: ok.length, errors: rows.length - ok.length,
        summary: { mentionRatePct: sov(ok)[brand.name], avgRank: ranks.length ? Math.round((ranks.reduce((x, y) => x + y, 0) / ranks.length) * 100) / 100 : null, firstPlacePct: ok.length ? Math.round((ok.filter((r) => r.rank === 1).length / ok.length) * 1000) / 10 : null, citedPct: ok.length ? Math.round((ok.filter((r) => r.brandCited).length / ok.length) * 1000) / 10 : null, shareOfVoicePct: sov(ok) },
        byModel, results: rows,
    });
});

await server.connect(new StdioServerTransport());

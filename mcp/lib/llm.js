// OpenAI-compatible chat completion client (OpenRouter, Perplexity, OpenAI, Topview, any compatible router) with citation extraction.
import { fetchRaw, fetchJson } from './util.js';

export const PROVIDERS = {
    openrouter: 'https://openrouter.ai/api/v1',
    perplexity: 'https://api.perplexity.ai',
    openai: 'https://api.openai.com/v1',
    anthropic: 'https://api.anthropic.com/v1',
};

/** Collect cited URLs from the different shapes providers use. */
export function extractCitations(d) {
    const urls = [];
    const msg = d?.choices?.[0]?.message || {};
    for (const c of d?.citations || []) urls.push(typeof c === 'string' ? c : c?.url);
    for (const r of d?.search_results || []) urls.push(r?.url);
    for (const a of msg.annotations || []) urls.push(a?.url_citation?.url || a?.url);
    return [...new Set(urls.filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)))];
}

export async function ask({ baseUrl, apiKey, model, prompt, system, maxTokens = 1200, temperature, extraHeaders = {} }) {
    const t0 = Date.now();
    const body = {
        model,
        messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }],
        max_tokens: maxTokens,
        ...(temperature !== undefined && temperature !== null ? { temperature } : {}),
    };
    const { text } = await fetchRaw(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST', body, retries: 3, timeoutMs: 180000,
        headers: { Authorization: `Bearer ${apiKey}`, ...extraHeaders },
    });
    const d = JSON.parse(text);
    const content = d?.choices?.[0]?.message?.content;
    const answer = Array.isArray(content) ? content.map((c) => c.text || '').join('') : (content || '');
    return {
        answer,
        citations: extractCitations(d),
        modelUsed: d.model || model,
        usage: d.usage ? { promptTokens: d.usage.prompt_tokens ?? null, completionTokens: d.usage.completion_tokens ?? null, costUsd: d.usage.cost ?? null } : null,
        latencyMs: Date.now() - t0,
    };
}

/** OpenRouter's public model list, to warn early about mistyped or retired model ids. */
export async function openrouterModelIds() {
    try {
        const d = await fetchJson('https://openrouter.ai/api/v1/models', { retries: 1 });
        return new Set((d.data || []).map((m) => m.id));
    } catch {
        return null;
    }
}

/** Anthropic Messages API (Anthropic directly, or routers that require it for Claude models). */
export async function askAnthropic({ baseUrl, apiKey, model, prompt, system, maxTokens = 1200, temperature }) {
    const t0 = Date.now();
    const body = { model, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }], ...(system ? { system } : {}), ...(temperature !== undefined && temperature !== null ? { temperature } : {}) };
    const { text } = await fetchRaw(`${baseUrl.replace(/\/+$/, '')}/messages`, {
        method: 'POST', body, retries: 3, timeoutMs: 180000,
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    });
    const d = JSON.parse(text);
    const blocks = d.content || [];
    const answer = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const citations = [...new Set(blocks.flatMap((b) => (b.citations || []).map((c) => c.url)).filter(Boolean))];
    return {
        answer, citations, modelUsed: d.model || model,
        usage: d.usage ? { promptTokens: d.usage.input_tokens ?? null, completionTokens: d.usage.output_tokens ?? null, costUsd: null } : null,
        latencyMs: Date.now() - t0,
    };
}

// Brand mention analysis of one LLM answer: mentions, rank among tracked brands, list position, snippet, citations.

/** "HubSpot|hubspot.com|Hub Spot" -> { name: 'HubSpot', aliases: ['HubSpot', 'Hub Spot'], domains: ['hubspot.com'] } */
export function parseBrand(spec) {
    const parts = String(spec || '').split('|').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return null;
    const domains = parts.filter((p) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(p) && !/\s/.test(p)).map((d) => d.toLowerCase().replace(/^www\./, ''));
    const aliases = parts.filter((p) => !domains.includes(p.toLowerCase().replace(/^www\./, '')));
    return { name: aliases[0] || parts[0], aliases: aliases.length ? aliases : [parts[0]], domains };
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Word-boundary, case-insensitive matcher across aliases and bare domains (e.g. "notion.so"). */
export function brandRegex(brand) {
    const terms = [...brand.aliases, ...brand.domains].filter(Boolean).sort((a, b) => b.length - a.length).map(esc);
    return new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

function listItems(text) {
    // Numbered ("1." / "1)") or bulleted lines, in order.
    return text.split('\n').map((l) => l.trim()).filter((l) => /^(\d+[.)]|[-*•])\s+/.test(l));
}

function sentenceAt(text, idx) {
    const start = Math.max(text.lastIndexOf('\n', idx), text.lastIndexOf('. ', idx) + 1, 0);
    let end = text.slice(idx).search(/(\.\s|\n)/);
    end = end === -1 ? text.length : idx + end + 1;
    return text.slice(start, end).replace(/[*#_`]/g, '').trim().slice(0, 300);
}

export function domainOf(url) {
    try {
        return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
        return null;
    }
}

/**
 * @param text answer text
 * @param brand target brand
 * @param competitors list of brands
 * @param citations list of URLs
 */
export function analyzeAnswer(text, brand, competitors, citations = []) {
    const all = [brand, ...competitors];
    const items = listItems(text);
    const found = all.map((b) => {
        const re = brandRegex(b);
        const hits = [...text.matchAll(re)];
        const first = hits.length ? hits[0].index : null;
        const listPos = items.findIndex((it) => brandRegex(b).test(it));
        return { name: b.name, count: hits.length, first, listPosition: listPos >= 0 ? listPos + 1 : null, isTarget: b === brand };
    });
    const mentioned = found.filter((f) => f.count > 0).sort((a, b) => a.first - b.first);
    mentioned.forEach((f, i) => { f.rank = i + 1; });
    const target = found[0];
    const citedDomains = [...new Set(citations.map(domainOf).filter(Boolean))];
    const domainHit = (b) => b.domains.some((d) => citedDomains.some((c) => c === d || c.endsWith(`.${d}`)));
    return {
        brandMentioned: target.count > 0,
        brandMentionCount: target.count,
        brandRank: target.count ? target.rank : null,
        brandListPosition: target.listPosition,
        brandSnippet: target.count ? sentenceAt(text, target.first) : null,
        brandsMentionedInOrder: mentioned.map((f) => f.name),
        competitorsMentioned: mentioned.filter((f) => !f.isTarget).map((f) => ({ name: f.name, rank: f.rank, count: f.count, listPosition: f.listPosition })),
        citations,
        citedDomains,
        brandCited: domainHit(brand),
        competitorsCited: competitors.filter(domainHit).map((c) => c.name),
        listItemCount: items.length,
    };
}

/** Compare with the previous result of the same prompt + model. */
export function changeType(prev, cur) {
    if (!prev) return 'new';
    if (!prev.m && cur.brandMentioned) return 'gained';
    if (prev.m && !cur.brandMentioned) return 'lost';
    if (prev.r && cur.brandRank && cur.brandRank < prev.r) return 'rank_up';
    if (prev.r && cur.brandRank && cur.brandRank > prev.r) return 'rank_down';
    if (!!prev.c !== !!cur.brandCited) return cur.brandCited ? 'citation_gained' : 'citation_lost';
    return 'unchanged';
}

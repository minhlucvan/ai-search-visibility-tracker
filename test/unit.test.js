import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBrand, analyzeAnswer, changeType } from '../src/analyze.js';
import { extractCitations } from '../src/llm.js';

const hub = parseBrand('HubSpot|hubspot.com');
const comp = ['Salesforce|salesforce.com', 'Pipedrive', 'Zoho CRM|Zoho'].map(parseBrand);

test('parse brand spec', () => {
    assert.deepEqual(hub, { name: 'HubSpot', aliases: ['HubSpot'], domains: ['hubspot.com'] });
    assert.deepEqual(parseBrand('Zoho CRM|Zoho').aliases, ['Zoho CRM', 'Zoho']);
});

test('mentions, rank, list position, snippet, citations', () => {
    const text = 'Top picks for small teams:\n1. **Pipedrive** - simple pipelines.\n2. HubSpot - free tier and great marketing tools. HubSpot scales well.\n3. Zoho for budget teams.\nSalesforce is overkill here.';
    const a = analyzeAnswer(text, hub, comp, ['https://www.hubspot.com/pricing', 'https://g2.com/x']);
    assert.equal(a.brandMentioned, true);
    assert.equal(a.brandMentionCount, 2);
    assert.equal(a.brandRank, 2);
    assert.equal(a.brandListPosition, 2);
    assert.match(a.brandSnippet, /^HubSpot - free tier/);
    assert.deepEqual(a.brandsMentionedInOrder, ['Pipedrive', 'HubSpot', 'Zoho CRM', 'Salesforce']);
    assert.equal(a.brandCited, true);
    assert.deepEqual(a.citedDomains, ['hubspot.com', 'g2.com']);
});

test('no false positives inside words', () => {
    const a = analyzeAnswer('Use a hubspotter tool or Notion.', hub, comp, []);
    assert.equal(a.brandMentioned, false);
});

test('change detection', () => {
    assert.equal(changeType(null, { brandMentioned: true }), 'new');
    assert.equal(changeType({ m: false }, { brandMentioned: true, brandRank: 3 }), 'gained');
    assert.equal(changeType({ m: true, r: 1 }, { brandMentioned: false }), 'lost');
    assert.equal(changeType({ m: true, r: 3 }, { brandMentioned: true, brandRank: 1 }), 'rank_up');
    assert.equal(changeType({ m: true, r: 1, c: false }, { brandMentioned: true, brandRank: 1, brandCited: true }), 'citation_gained');
    assert.equal(changeType({ m: true, r: 2, c: false }, { brandMentioned: true, brandRank: 2, brandCited: false }), 'unchanged');
});

test('citation shapes', () => {
    assert.deepEqual(extractCitations({ citations: ['https://a.com'], choices: [{ message: { annotations: [{ type: 'url_citation', url_citation: { url: 'https://b.com' } }] } }] }), ['https://a.com', 'https://b.com']);
});

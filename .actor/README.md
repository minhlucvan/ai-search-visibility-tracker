# AI Search Visibility Tracker: is your brand in ChatGPT, Claude, Gemini and Perplexity answers?

![AI Search Visibility Tracker](https://raw.githubusercontent.com/minhlucvan/ai-search-visibility-tracker/main/assets/out/hero-ai-search-visibility-tracker.png)

Your buyers now ask AI assistants "what's the best tool for X?" before they ever search Google. This actor asks **ChatGPT (GPT), Claude, Gemini, Grok and Perplexity** the questions your buyers ask and measures, for every answer: **is your brand mentioned, at what rank, in which list position, next to which competitors, and which sources are cited**. You get **share of voice per model** and, in changes mode, alerts when you **gain or lose a spot**. A ChatGPT rank tracker and LLM rank checker for generative engine optimization (GEO), built on **official APIs with your own keys**, with no scraping of chat apps.

**What it costs:** pay per answer analyzed (see the Pricing tab). Model tokens are billed by your provider (OpenRouter, Perplexity, OpenAI, Anthropic), typically a fraction of a cent per answer.

## Who uses it
- **SEO and GEO agencies:** monthly AI visibility reports for clients, per model and per prompt.
- **SaaS and ecommerce marketers:** know whether ChatGPT recommends you or a competitor for your money keywords, and whether your site is cited.
- **Founders:** a weekly check of "best X for Y" prompts in your category.
- **Brand and PR teams:** track how answers describe you (the snippet) after a launch, a review or a crisis.

## How to use
1. Set **your brand** (plus aliases and domain) and your **competitors** (`Name|alias|domain.com`).
2. Add **prompts**: the real questions buyers ask, e.g. "What is the best CRM for a 10-person B2B startup?".
3. Add an **OpenRouter API key** (one key for GPT, Claude, Gemini, Grok and Perplexity), or Perplexity, OpenAI, Anthropic or any OpenAI-compatible endpoint.
4. Run it, or **schedule it weekly** in changes mode and send results to Google Sheets, Looker Studio, Slack or a webhook.

## Output example
![Sample output](https://raw.githubusercontent.com/minhlucvan/ai-search-visibility-tracker/main/assets/out/output-preview.png)

One answer (a real result from a test run, answer text omitted):
```json
{
  "type": "answer",
  "brand": "HubSpot",
  "prompt": "What is the best CRM for a 10-person B2B startup? Give a short ranked list.",
  "model": "claude-haiku-5-5",
  "changeType": "new",
  "brandMentioned": true,
  "brandMentionCount": 2,
  "brandRank": 1,
  "brandListPosition": 1,
  "brandSnippet": "HubSpot CRM (free or Starter tier): Easiest to adopt, generous free plan, strong email and pipeline tools, and it scales well if you grow.",
  "brandsMentionedInOrder": ["HubSpot", "Pipedrive", "Zoho CRM", "Salesforce"],
  "competitorsMentioned": [{ "name": "Pipedrive", "rank": 2, "count": 1, "listPosition": 2 }, { "name": "Zoho CRM", "rank": 3, "count": 2, "listPosition": 3 }],
  "citations": [],
  "brandCited": false,
  "usage": { "promptTokens": 36, "completionTokens": 372 }
}
```
Each run also adds one **summary** row (`type: "summary"`): mention rate, average rank, first-place rate, citation rate and **share of voice per brand**, overall and per model.

## Metrics
| Field | Meaning |
|---|---|
| brandMentioned / brandMentionCount | Your brand (or an alias or domain) appears in the answer, and how often |
| brandRank | Order of first mention among all tracked brands (1 = mentioned first) |
| brandListPosition | Position in the answer's numbered or bulleted list, if any |
| brandSnippet | The sentence that mentions you: how the model describes your brand |
| competitorsMentioned | Each competitor's rank, count and list position |
| citations / brandCited | URLs the model cited (web search models) and whether your domain is among them |
| changeType | `new`, `gained`, `lost`, `rank_up`, `rank_down`, `citation_gained`, `citation_lost`, `unchanged` (vs the previous run, first sample) |

## Tips for reliable numbers
- Use **3 samples per prompt**: answers vary between calls, and the mention rate across samples is the honest number.
- Turn on **web search** for models that support it: that is closest to what ChatGPT search and Perplexity users see, and it returns citations.
- Keep the same prompts over time and change one thing at a time when you test content changes.

## Notes and limits
- Official model APIs answer like the apps do, but not identically: app versions may add personalization, memory or different search settings. Treat results as a consistent benchmark, not a screenshot of one user's chat.
- Google AI Overviews have no official API and are not covered.
- Your API keys are stored as secret inputs and sent only to the provider you choose.

## Use with n8n, MCP and the API
- **API:** `POST https://api.apify.com/v2/acts/minhlucvan~ai-search-visibility-tracker/run-sync-get-dataset-items?token=...`
- **n8n:** Apify node or the community node `n8n-nodes-apify`, then Google Sheets for a weekly visibility report.

## Related actors
- [Podcast Transcript API](https://apify.com/minhlucvan/podcast-transcript-api)
- [Shopify & WooCommerce Price Monitor](https://apify.com/minhlucvan/store-price-monitor)
- [Career Page Job Scraper](https://apify.com/minhlucvan/career-page-job-scraper)

## Need a custom setup?
Prompt sets for your category, sentiment scoring, Looker Studio dashboards or an agency white-label report: open an issue or contact me through Apify.

Keywords: AI search visibility, ChatGPT rank tracker, LLM rank checker, track brand mentions in ChatGPT, AI share of voice, generative engine optimization, LLM SEO, Perplexity rank tracking, Claude brand mentions, Gemini brand visibility.

# AI Search Visibility Tracker: your brand's rank in ChatGPT, Claude, Gemini and Perplexity answers

![AI Search Visibility Tracker](assets/out/hero-ai-search-visibility-tracker.png)

An [Apify](https://apify.com) actor for generative engine optimization (GEO). It asks **GPT, Claude, Gemini, Grok and Perplexity** the questions your buyers ask and measures, per answer: **brand mentioned, rank (order of first mention), list position, competitors, the sentence that describes you, and cited URLs**. Each run adds a summary with **share of voice per brand and per model**; changes mode reports **gained, lost, rank up/down and citation changes**.

Official model APIs only, with your own keys: OpenRouter (one key for all major models, optional live web search with citations), Perplexity, OpenAI, Anthropic, or any OpenAI-compatible endpoint. No scraping of chat apps.

**Use it on Apify:** [AI Search Visibility Tracker](https://apify.com/minhlucvan/ai-search-visibility-tracker)

![Sample output](assets/out/output-preview.png)

## Use it as an MCP server
The same engine ships as an MCP server for Claude, Cursor and other MCP clients: `npx -y @minhlucvan/ai-visibility-mcp`. Tools: `list_ai_models`, `check_ai_visibility`. Setup: [mcp/README.md](mcp/README.md).

## How it works
- `src/llm.js`: OpenAI-compatible chat completions and Anthropic Messages clients; citation extraction from Perplexity `citations`/`search_results` and OpenRouter/OpenAI `url_citation` annotations.
- `src/analyze.js`: brand matching on word boundaries (aliases and domains), first-mention rank, list position, snippet, cited domains, change classification.
- `src/main.js`: prompts × models × samples, concurrency, state per prompt+model, summary (mention rate, average rank, first-place rate, citation rate, share of voice).

## Development
```bash
npm install
npm test
mkdir -p storage/key_value_stores/default
echo '{"brand":"HubSpot","competitors":["Salesforce","Pipedrive"],"prompts":["Best CRM for a small team?"]}' > storage/key_value_stores/default/INPUT.json
OPENROUTER_API_KEY=... npm start
```

Also by me: [podcast-transcript-api](https://github.com/minhlucvan/podcast-transcript-api), [store-price-monitor](https://github.com/minhlucvan/store-price-monitor), [ats-job-feed](https://github.com/minhlucvan/ats-job-feed).

## Need a custom setup?
Prompt sets for your category, sentiment scoring, dashboards or agency reports: open an issue. [github.com/minhlucvan](https://github.com/minhlucvan)

## License
Apache-2.0

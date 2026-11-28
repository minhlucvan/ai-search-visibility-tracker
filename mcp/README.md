# AI Search Visibility: brand rank in ChatGPT, Claude, Gemini, Perplexity (MCP server)

Does ChatGPT, Claude, Gemini or Perplexity mention your brand? Rank, competitors, citations, share of voice. An [MCP](https://modelcontextprotocol.io) server for Claude, Cursor, VS Code, Windsurf and any MCP client. Runs locally with `npx`.

![AI Search Visibility: brand rank in ChatGPT, Claude, Gemini, Perplexity](https://raw.githubusercontent.com/minhlucvan/ai-search-visibility-tracker/main/assets/out/hero-ai-search-visibility-tracker.png)

## Install
**Claude Desktop / Cursor / Windsurf** (`claude_desktop_config.json`, `.cursor/mcp.json`, ...):
```json
{
  "mcpServers": {
    "ai-visibility": {
      "command": "npx",
      "args": ["-y", "@minhlucvan/ai-visibility-mcp"],
      "env": { "OPENROUTER_API_KEY": "..." }
    }
  }
}
```
**Claude Code:**
```bash
claude mcp add ai-visibility -- npx -y @minhlucvan/ai-visibility-mcp
```

## Tools
| Tool | What it does |
|---|---|
| `list_ai_models` | Which providers and models are configured from your keys. |
| `check_ai_visibility` | Ask the models your buyer questions; brand mention, rank, list position, snippet, competitors, citations, share of voice, and changes vs the last check. |

## Environment variables
| Variable | Purpose |
|---|---|
| `OPENROUTER_API_KEY` | Recommended. One key for GPT, Claude, Gemini, Grok and Perplexity (with live web search). |
| `PERPLEXITY_API_KEY` | Optional, direct Perplexity Sonar. |
| `OPENAI_API_KEY` | Optional; set OPENAI_MODELS too. |
| `ANTHROPIC_API_KEY` | Optional; set ANTHROPIC_MODELS too. |

## Try asking
- "How visible is HubSpot vs Salesforce, Pipedrive and Zoho in AI answers to 5 CRM buying questions?"
- "Re-run my "crm-weekly" check and tell me where we gained or lost a spot."

Watches (change feeds) keep a small state file in `~/.cache/ai-visibility-mcp/` on your machine.

## Also available as an Apify actor
Scheduled runs, datasets, integrations and no local setup: see the [main README](../README.md).

## License
Apache-2.0. Built by [minhlucvan](https://github.com/minhlucvan): AI agents, MCP servers and data pipelines.

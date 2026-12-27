# Apify AI Agent (Simple)

**What it does:** you click Execute, and an AI Agent running on ChatGPT runs Apify's Google Maps Scraper to find AI agencies in Macomb, Michigan, then returns a table with name, address, phone, website and rating.

## Workflows

| File | n8n workflow id | n8n project / folder | Trigger |
|---|---|---|---|
| `workflows/apify-ai-agent.json` | `dOSv29OArdtsxlrd` | Personal project | Manual Trigger |

## Flow

1. **Manual Trigger** starts the run.
2. **AI Agent** holds the task (Prompt) and the rules (System Message).
   - **ChatGPT Model**: OpenAI Chat Model, `gpt-6-luna`.
   - **Apify**: n8n's built-in Apify MCP node. No community node has to be installed. Only the four tools needed to run an Actor and read its results are enabled.

The search input is in the agent's prompt: the search terms, the location and at most 10 places per term (20 in total).

## Credentials needed (names only, never values)

- `OpenAI account` (OpenAI API).
- `Apify account` (Apify, OAuth sign-in). Open the **Apify** node, create a new credential and sign in to Apify.

## How to test

1. Connect the Apify credential.
2. Click **Execute workflow**. The answer is in the **AI Agent** node's `output` field.
3. To search for something else, change `searchStringsArray`, `locationQuery` or `maxCrawledPlacesPerSearch` in **Prompt (User Message)** in the AI Agent node.

Test run on 2026-12-27 (execution 55): success in 78 seconds, 11 places found across Macomb County.

## Notes

- Every run uses Apify credit (the Actor's page lists prices from $1.50 per 1,000 places). The place limit is in the prompt, so it is an instruction to the agent, not a hard limit.

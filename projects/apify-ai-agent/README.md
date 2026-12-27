# Apify AI Agent (Simple)

**What it does:** you click Execute, and an AI Agent running on ChatGPT uses Apify to search and read the web, then returns a short summary with source links.

## Workflows

| File | n8n workflow id | n8n project / folder | Trigger |
|---|---|---|---|
| `workflows/apify-ai-agent.json` | `dOSv29OArdtsxlrd` | Personal project | Manual Trigger |

## Flow

1. **Manual Trigger** starts the run.
2. **AI Agent** holds the task (Prompt) and the rules (System Message).
   - **ChatGPT Model**: OpenAI Chat Model, `gpt-6-luna`.
   - **Apify**: n8n's built-in Apify MCP node. It gives the agent Apify's tools, so no community node has to be installed.

## Credentials needed (names only, never values)

- `OpenAI account` (OpenAI API).
- Apify (OAuth sign-in). Open the **Apify** node, create a new credential and sign in to Apify.

## How to test

1. Connect the Apify credential.
2. Click **Execute workflow**. The answer is in the **AI Agent** node's `output` field.
3. To try another task, change **Prompt (User Message)** in the AI Agent node.

Not run end to end yet: that needs the Apify sign-in.

## Notes

- Actor runs use Apify credit. The system message asks for small runs and no paid Actors, but that is an instruction, not a hard limit. Set a spending limit in Apify if you need one.

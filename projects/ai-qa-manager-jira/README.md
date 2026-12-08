# AI QA Manager: Jira Defect Intelligence

**What it does:** every day at 9 AM (America/New_York) it fetches open Jira bugs, has Claude rate the overall risk and pick an action, and emails the right people: an urgent alert, a manager summary, a daily report, or an all-clear. If there are no open bugs it sends a short "no open bugs" email.

## Workflows

| File | n8n workflow id | n8n project / folder | Trigger |
|---|---|---|---|
| `workflows/ai-qa-manager-jira-defect-intelligence.json` | `srMh7HR3FfpkfYNl` | Personal / (root) | Schedule, daily 9 AM ET |

Status: draft, not published.

## Flow

1. **Fetch Jira Bugs**: Workflow Settings (Jira key, site URL, recipient emails) → Jira `getAll` with JQL for open bugs → Code node builds a compact bug list → IF any bugs.
2. **AI Risk Decision**: Basic LLM Chain with Claude Sonnet and a Structured Output Parser (`overallRisk`, `recommendedAction`, `summary`, `topRisks`, `reasoning`, `htmlReport`) → Switch on `recommendedAction` (unrecognized falls back to the daily report).
3. **Send Report**: a Set node per action sets subject and recipients → Code node builds the HTML email → Gmail send.

## Credentials needed (names only, never values)

- **Jira Software Cloud API**: used by *Get Open Jira Bugs*
- **Anthropic**: used by *Claude Sonnet*
- **Gmail OAuth2**: used by *Send Report Email* and *Send No Open Bugs Email*

## Setup

1. In n8n, open **Workflow Settings** and replace `YOUR_PROJECT_KEY`, the Jira site URL and the two email addresses.
2. Create the three credentials above in n8n and pick them in the Jira, Claude and Gmail nodes.
3. Run once manually, check the email, then publish.

## How to test

- Without real services: in n8n use test runs with pinned data for the Jira and Claude nodes.
- With real services: run it manually against a Jira project that has a few open bugs and confirm the email that arrives matches the risk rules.

## Notes

- Jira, Claude and both Gmail nodes retry 3 times, 5 seconds apart, on failure.
- `alwaysOutputData` on the Jira node is intentional: it lets the "no open bugs" path run when the query returns nothing.
- No error workflow is set yet. Consider one so a failed daily run alerts someone.

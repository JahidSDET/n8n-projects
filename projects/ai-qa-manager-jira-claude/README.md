# AI QA Manager (Jira + Claude)

**What it does:** Every morning it pulls open Jira bugs, asks Claude to rate the overall risk and pick
the next action (`urgent_alert`, `manager_email`, `daily_report`, `all_clear`), routes on that decision
with a Switch, and emails an HTML report with Gmail. If Jira has no open bugs it sends a short
"No open bugs" email instead.

Built from the Way2Automation guide "AI QA Manager: n8n + Jira + Google Gemini", with Claude in place
of Gemini. Learning project.

## Workflows

| File | n8n workflow id | n8n project / folder | Trigger |
|---|---|---|---|
| `workflows/ai-qa-manager.json` | `srMh7HR3FfpkfYNl` | Personal | Schedule, daily 9:00 America/New_York |
| `workflows/ai-qa-manager.sdk.ts` | same | | n8n Workflow SDK source used to build it |

## Flow

```
Daily 9 AM Trigger
 → Workflow Settings (Jira project key, Jira site URL, team + manager emails)
 → Get Open Jira Bugs   (JQL: project = KEY AND issuetype = Bug AND status NOT IN (Done, Closed, Resolved))
 → Build Bug List       (all bugs → one item: { bugCount, bugs[] })
 → Any Bugs Found?
     ├─ false → Send No Open Bugs Email
     └─ true  → Claude - Analyze and Decide (Basic LLM Chain + Anthropic Chat Model + Structured Output Parser)
                → Route by AI Decision (Switch)
                    ├─ urgent_alert  → Urgent Alert Email    (team + manager)
                    ├─ manager_email → Manager Summary Email (manager)
                    ├─ daily_report  → Daily Report Email    (team)
                    ├─ all_clear     → All Clear Email       (team)
                    └─ fallback      → Daily Report Email
                → Build HTML Email → Send Report Email (Gmail)
```

### Changes from the original guide

- **Claude instead of Gemini**, through a Basic LLM Chain with a Structured Output Parser, so the
  reply is always valid JSON. No fence-stripping or `JSON.parse` Code node needed.
- **One AI call per run.** The guide feeds every bug as its own item into the AI node, which runs it
  once per bug (N calls, N emails). Here *Build Bug List* folds all bugs into one item first.
- **The "no bugs" branch actually runs.** n8n stops after a node that returns 0 items, so the guide's
  IF false branch never fires. *Get Open Jira Bugs* has "Always Output Data" on, and the IF checks
  `bugCount > 0`.
- **The Switch does real work:** each route sets its own subject and recipients, plus a fallback
  output for unexpected values.

## Before the first run (all done in n8n, nothing goes in this repo)

1. **Workflow Settings** node: replace `YOUR_PROJECT_KEY`, `https://YOUR_DOMAIN.atlassian.net`,
   `team@example.com`, `manager@example.com`.
2. Create these credentials in n8n (**Credentials → Add**) and pick them in the nodes:
   - `Jira Software Cloud API`: Jira site URL, your Atlassian email, an API token from
     https://id.atlassian.com/manage-profile/security/api-tokens (node: *Get Open Jira Bugs*)
   - `Anthropic`: API key from https://console.anthropic.com (node: *Claude Sonnet*)
   - `Gmail OAuth2`: needs a Google Cloud OAuth client on self-hosted n8n
     (nodes: *Send Report Email*, *Send No Open Bugs Email*)
3. The workflow time zone is America/New_York; change it in **Workflow settings** if needed.
4. Run once with **Execute workflow**, check the email, then **Publish/Activate**.

## How to test

- Without credentials: pin sample data on *Get Open Jira Bugs*, *Claude - Analyze and Decide* and the
  two Gmail nodes, then execute. Tested both paths this way (urgent route, and empty Jira result →
  "No open bugs" email).
- With credentials: create a test Bug in your Jira project (e.g. "Login fails for valid users") and run
  manually. It should route to `urgent_alert`.

## Notes

- Jira, Claude and both Gmail nodes retry 3 times, 5 s apart, on failure.

- Why Code (*Build Bug List*): Aggregate was considered, but it can't drop the empty item from
  "Always Output Data", reshape Jira's nested fields and count bugs in one step.
- Why Code (*Build HTML Email*): an HTML template with conditional sections and a list loop is
  clearer in one short Code node than in Set expressions.

- Model: `claude-sonnet-5-5` (change in the *Claude Sonnet* node; `claude-haiku-5-5` is cheaper).
- The Jira node returns all matching bugs (`returnAll`). For big backlogs, add a `updated >= -1d`
  clause to the JQL or a limit.

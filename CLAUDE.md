# CLAUDE.md

This repository is the home for **all of jahid's n8n projects**. Read this file before touching anything here.

## Repository rules (non-negotiable)

1. **One folder per project.** Every new n8n project goes in its own folder under `projects/`,
   named in kebab-case (e.g. `projects/lead-enrichment/`). Start by copying `projects/_template/`.
   Never put project files at the repo root, and never mix two projects in one folder.
2. **Never commit secrets.** No API keys, tokens, passwords, OAuth client secrets, webhook
   signing secrets, database URLs with passwords, or `.env` files. Ever. This applies to code,
   workflow JSON, docs, examples and commit messages.
   - Secrets live in **n8n credentials** (inside the n8n instance), never in the repo.
   - Document the variables a project needs in `.env.example` with **empty or placeholder values**.
   - If a secret is ever committed, stop: tell the user, have them **rotate the key** first
     (deleting the commit is not enough once it is pushed), then remove it from history.
3. **Scrub workflow exports before committing.** n8n's exported JSON references credentials by
   id and name only, which is fine. But check for and remove:
   - `pinData` (it can hold real customer data or tokens from test runs);
   - hardcoded keys in HTTP Request headers/query params, Set nodes, Code nodes or expressions;
   - personal data in sticky notes or sample outputs.
4. **Secret scanning must pass.** Gitleaks runs in CI on every push and pull request
   (`.github/workflows/secret-scan.yml`) and as a local pre-commit hook
   (`.pre-commit-config.yaml`). Never bypass it (`--no-verify`, disabling the workflow, or
   allowlisting a real secret). A false positive gets a narrow allowlist entry in
   `.gitleaks.toml` with a comment explaining why.
5. **Work on branches, merge through PRs.** Don't push straight to `main`.

## Project folder layout

```
projects/<project-name>/
  README.md        # what it does, trigger, credentials needed (names only), how to test
  workflows/       # exported workflow JSON, one file per workflow, scrubbed (rule 3)
  .env.example     # variable NAMES only, no values
```

Keep each project's README current: the n8n workflow ids, which n8n project/folder they live
in, and which credentials (by name) they use.

---

# Working with n8n through the official n8n MCP

This file tells Claude how to work on n8n through the **official n8n MCP server**
(tools named `mcp__<server>__search_nodes`, `get_node_types`, `create_workflow_from_code`, …).
It distills the guidance in `czlonkowski/n8n-mcp` and `czlonkowski/n8n-skills` and maps it
onto the official tool names. Those projects target the *community* `n8n-mcp` server, whose
tools (`get_node`, `n8n_create_workflow`, `n8n_update_partial_workflow`, …) do **not** exist here.

> If an n8n-skills skill names a community tool, use the equivalent from the mapping table
> below. If a live tool contradicts this file or a skill, trust the live tool and say so.


## 1. Non-negotiables

1. **Read before you write.** At the start of a session call `get_instance_context`. Before
   creating or changing anything (workflow, Agent, data table, folder) call
   `get_user_preferences` and apply it to every change for the rest of the task.
2. **Never configure a node from memory.** `search_nodes` → `get_node_types` (with the
   resource/operation/mode discriminators it returned) before setting any parameter.
   Remembered parameter names often validate as plain strings and silently do nothing.
3. **Validate, then verify, then test, then publish.** A clean validation only means the code is
   well-formed. It does not mean the workflow is right. (See §4.)
4. **Secrets never go in text fields.** Use `newCredential('Name')` in SDK code or an existing
   credential id from `list_credentials`. No API keys in Set nodes, headers, Code nodes or
   `{{ }}`. If no service node exists, use HTTP Request with the proper credential type.
5. **Ask before side effects.** `execute_workflow` and `call_agent` run real nodes (emails,
   DB writes, API calls). `publish_workflow` / `publish_agent` only when the user asked for it
   or confirms. Prefer `test_workflow` with pin data for checking logic.

## 2. Pick the artifact first

- User asks for an **"agent" / "assistant"** → a first-class **n8n Agent** (`create_agent`,
  `mutate_agent`, `validate_agent`). Read `get_agent_builder_reference` first. Agents are
  JSON config, not SDK code. Never substitute a Chat Trigger + AI Agent node for it.
- User asks for a **workflow** or an **AI Agent node**, or the flow is a fixed trigger followed
  by fixed steps → a **workflow** built with the Workflow SDK.
- Genuinely ambiguous → ask once before building. Never silently switch artifacts.

## 3. Community → official tool mapping

| Job | Community n8n-mcp (in the skills) | Official n8n MCP (use this) |
|---|---|---|
| Find a node | `search_nodes` | `search_nodes` (`usage: "agentTool"` for Agent tools) |
| Node schema | `get_node` (SHORT form `nodes-base.x`) | `get_node_types` (LONG form `n8n-nodes-base.x`, with discriminators) |
| Check one node's config | `validate_node` | `validate_node_config` (`isToolNode: true` for ai_tool sub-nodes) |
| Live dropdown / resource values | `n8n_explore_node_resources` | `explore_node_resources` |
| SDK / syntax rules | — | `get_workflow_sdk_reference` (sections: rules, guidelines, expressions, patterns…) |
| Design guidance | `search_templates`, pattern skill | `get_workflow_best_practices` (one call per technique; `"list"` to see them) |
| Validate a draft | `validate_workflow` (JSON) | `validate_workflow` (**SDK code**) |
| Create | `n8n_create_workflow` (JSON) | `create_workflow_from_code` (validated SDK code) |
| Edit | `n8n_update_partial_workflow` | `update_workflow` (atomic ops: addNode, setNodeParameter, addConnection, setNodeSettings, setWorkflowSettings…) |
| Read a workflow | `n8n_get_workflow` | `get_workflow_details` |
| List / find workflows | `n8n_list_workflows` | `search_workflows` |
| Test safely | `n8n_test_workflow` (`prepare`/`pinned`) | `prepare_workflow_pin_data` → `test_workflow` |
| Run for real | `n8n_test_workflow` (`trigger`/`direct`) | `execute_workflow` (`executionMode: "manual"` to test, `"production"` only on purpose) |
| Executions | `n8n_executions` | `search_workflow_executions`, `get_workflow_execution` |
| Activate | `activateWorkflow` op | `publish_workflow` (poll `get_workflow_details` if `in_progress`) |
| Versions / rollback | `n8n_workflow_versions` | `get_workflow_history`, `get_workflow_version`, `get_workflow_versions_diff`, `restore_workflow_version` |
| Delete | `n8n_delete_workflow` | `archive_workflow` |
| Credentials | `n8n_manage_credentials` | `list_credentials` (create in the n8n UI) |
| Data tables | `n8n_manage_datatable` | `search_data_tables`, `create_data_table`, `get/add_data_table_rows`, column tools |
| Folders / projects | `n8n_manage_folders`, `n8n_list_catalog` | `search_folders`, `create_folder`, `move_workflows_to_folder`, `search_projects` |
| Error workflow setting | UI only (community MCP can't) | `update_workflow` → `setWorkflowSettings.errorWorkflow` |
| Persisted Agents | `n8n_manage_agents` | `create_agent`, `mutate_agent`, `validate_agent`, `call_agent`, `publish_agent` |
| Not available here | `n8n_autofix_workflow`, `n8n_deploy_template`, `n8n_audit_instance`, `n8n_manage_variables` | Fix by hand; check `$vars` usage in the UI |

## 4. The build protocol (workflows)

1. `get_instance_context`, `get_user_preferences`. `search_workflows` first: **search before
   you build**. Reuse or extend an existing workflow or sub-workflow when one fits.
2. `get_workflow_best_practices` for each technique involved (scheduling, chatbot, triage,
   notification, data_transformation, human_in_the_loop, …).
3. `get_workflow_sdk_reference` (full, once per session). Do not guess SDK syntax.
4. `search_nodes` → `get_node_types` for every node you will use.
   `explore_node_resources` for channel / sheet / folder ids instead of guessing them.
5. Write SDK code. Check tricky nodes with `validate_node_config` as you go.
6. `validate_workflow` → fix every error → re-validate.
7. `create_workflow_from_code` with `versionName` + `versionDescription`. Resolve a named
   project/folder with `search_projects` / `search_folders` first. Tell the user where it landed.
8. **Verify:** `get_workflow_details` and read the connections. Check every branch is wired,
   Merge inputs are 0-based and complete, and error outputs actually go somewhere.
9. **Test:** `prepare_workflow_pin_data` → `test_workflow`. Inspect the output *values*, not
   just green status. Errors inside `{{ }}` resolve to `null` silently, so a Filter with a broken
   condition drops every item and still "succeeds".
10. **Publish** only when asked or confirmed.

For edits to an existing workflow: `get_workflow_details` → `update_workflow` with small,
atomic operations and a `versionName`. Re-verify connections afterwards.

## 5. SDK rules that bite (from the official reference)

- Credentials: `credentials: { slackApi: newCredential('Slack Bot') }`. Never invent ids.
- Expressions: `expr('Hello {{ $json.name }}')`, single or double quotes, never backticks.
  Everything dynamic goes *inside* `{{ }}`; `$json`/`$now`/`$()` outside it is plain JS and breaks.
- Every node needs an `output` sample; descriptive node names ("Fetch Weather Data", not "HTTP Request").
- Indices are 0-based: Merge inputs are `.input(0)`, `.input(1)`…; IF false branch is output 1.
- Trust empty item lists. No `alwaysOutputData: true` "to keep the chain alive"; no IF "has items?" before a loop.
- `executeOnce: true` on nodes that should run once for N items (summary message, report).
- XML/SOAP/plain text: `contentType: 'raw'` + `body` + `rawContentType`. Never XML in `jsonBody`.
- Inserting a node between A→B changes what B receives. Write nodes output the API response,
  not their input. Branch in parallel or reference `$('Data Node').item.json.x`.
- Polling triggers that create records need a mark-as-handled step *after* the create
  (mark read, move, or record ids in a Data Table).
- Use `sticky(...)` for notes to the user; code comments are discarded.

## 6. Design defaults (from n8n-skills)

**Native node first, Code last.** Order: the service's own node → a native node for the job →
a short expression in that node → Code.

| Job | Use |
|---|---|
| Route / drop items | IF, Switch, Filter |
| Constant, error or return item | Edit Fields (Set) |
| Group and sum | Summarize |
| Items ↔ array | Aggregate / Split Out |
| Join two lists | Merge (combine by fields) |
| Diff / sync lists | Compare Datasets |
| Dedupe (also across runs) | Remove Duplicates |
| Top-N | Sort + Limit |
| Dates | Date & Time, or a Luxon one-liner |
| CSV / XLSX / XML / HTML / Markdown | Extract From File / Convert To File, XML, HTML, Markdown |
| Paging an API | HTTP Request pagination option |
| Throttling | HTTP Request batching, or Loop + Wait |
| Hash / HMAC / UUID | Crypto (+ Webhook raw body) |

Code only for: loops/recursion no node expresses, state across runs, parsing no node handles,
libraries, heavy all-items work, or one short (~15 line) Code node replacing 4+ glue nodes.
Every kept Code or HTTP Request node gets a note: `Why Code: <native node considered> — <reason>`
(or `Why HTTP:`).

- A Set node that only re-maps fields for the next node is an antipattern: put the expressions in the next node.
- Per-item execution is automatic. Don't add Loop Over Items just "to loop".
- Prefer `$('Node Name').item.json.x` over `$json.x` in branchy workflows.
- Workflows over ~10 nodes, or logic used twice → extract a sub-workflow (Execute Workflow
  Trigger with "Define Below" typed inputs, not passthrough).

## 7. Gotchas by area

**Expressions**
- Webhook payload lives under `$json.body` (also `.headers`, `.query`), not `$json`.
- No nested `{{ }}`; quote node names with spaces: `$('Get User').item.json.id`.
- No expressions in webhook paths or credential fields.

**Code node (JavaScript)**
- Default to "Run Once for All Items"; read with `$input.all()` / `$input.first()`.
- Return `[{ json: {...} }]`. Every branch returns; never return a primitive or `null`.
- Don't write `{{ }}` in JS. Use optional chaining for nulls.
- `this.helpers.httpRequest()` works; bare `$helpers` is undefined in the task runner.
  `$env` and auth helpers are blocked: send authenticated calls through HTTP Request + credentials.
- Python only when the user explicitly asks: native runtime uses `_items` / `_item`; imports are blocked unless allowlisted.

**Code Tool** (`@n8n/n8n-nodes-langchain.toolCode`, the one an AI Agent calls)
- Different contract from the Code node: input is `query` (JS) / `_query` (Python),
  **return a string** (`JSON.stringify` structured data), no `$fromAI()`, no `$input`/`$json`.

**Error handling**
- Per-node error output is two steps: set `onError: "continueErrorOutput"` *and* wire output
  index 1 (`addConnection` with `sourceIndex: 1`; index 2 on an IF). Either alone does nothing.
- Use `retryOnFail` (+ `maxTries`, `waitBetweenTries`) on flaky network calls before error paths.
- Webhook APIs: validate input with IF upstream and answer 4xx; route crashes to one Respond node
  with a 5xx. `Respond to Webhook` defaults to 200 even on error branches, so set `responseCode`.
- Unattended workflows: set a workflow-level error workflow (`setWorkflowSettings.errorWorkflow`,
  the handler needs an Error Trigger). Ask the user whether they want a shared handler or an
  in-workflow Error Trigger. It fires on production runs only.

**AI Agent nodes**
- Tool names and descriptions *are* the prompt: specific names, precise descriptions.
- Structured output: Structured Output Parser with a real JSON Schema (`schemaType: 'manual'`)
  and `autoFix: true` with a capable fixer model.
- Gate destructive tools behind human review. Rule out a plain DB/Data Table lookup before RAG;
  wire a vector store as a retrieval *tool*.

**Binary / files**
- File bytes live in `$binary.<key>`, not `$json`. Binary can't cross the agent-tool boundary
  (JSON only). Chat apps render images by URL, so upload somewhere public first.

**Merge / nodes**
- Merge has 2 inputs by default; a 3rd wire is dropped silently unless `numberInputs` is raised.
- Database write operations can return 0 items, which stops the chain.

## 8. When things go wrong

- **Can't find a workflow the user built in the UI?** It is probably not exposed to MCP.
  Ask them to turn on "Available in MCP" in that workflow's settings (or in Settings → Instance-level MCP).
- **User says it's broken?** Believe them. `search_workflow_executions` → `get_workflow_execution`,
  re-check parameters against `get_node_types`, trace each data reference.
- **Validation error you don't understand?** Re-read the matching section of
  `get_workflow_sdk_reference`, fix, re-validate. Don't loop on guesses: after two failed attempts, show the user the error.
- **Drift:** a tool or parameter named here doesn't exist → use the live tool and tell the user.

## Sources

- https://github.com/czlonkowski/n8n-mcp (CLAUDE.md, docs/OFFICIAL_MCP_SETUP.md)
- https://github.com/czlonkowski/n8n-skills (`using-n8n-mcp-skills` router and the 14 specialist skills)
- The official n8n MCP's own `get_workflow_sdk_reference` (rules, guidelines) and tool descriptions

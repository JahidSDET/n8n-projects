# n8n-projects

A collection of n8n projects, one folder per project under [`projects/`](projects/).

## Start a new project

1. Copy `projects/_template/` to `projects/<project-name>/` (kebab-case).
2. Fill in its `README.md` and list the variables it needs in `.env.example` (names only).
3. Export workflows into `workflows/`, after removing `pinData` and any hardcoded keys.

## Never commit secrets

API keys, tokens and passwords live in n8n credentials, never in this repo. Gitleaks checks every
push and pull request in CI, and you can run the same check locally before each commit:

```bash
pip install pre-commit
pre-commit install
```

If a secret ever gets pushed, rotate it first, then clean the history.

See [CLAUDE.md](CLAUDE.md) for the full rules and the n8n build guide.

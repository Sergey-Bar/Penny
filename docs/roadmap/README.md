# Roadmap docs

This folder holds the working documents behind [ROADMAP.md](../../ROADMAP.md) (English, canonical) and [ROADMAP.he.md](../../ROADMAP.he.md) (Hebrew translation).

**Current work register:** [PLAN-2027.md](PLAN-2027.md) plus the generated [issues-2027.json](issues-2027.json) register and [ISSUES-2027.md](ISSUES-2027.md). `ROADMAP.md` is the public summary. `roadmap.json`, `BOARD.md` and `board.html` are the historical v1.x board; they are not a second status source.

| File | Use it for |
|---|---|
| [PLAN-2027.md](PLAN-2027.md) | The current plan and gap register: phases, dimensions, exit gates and issue schema |
| [issues-2027.json](issues-2027.json) | Generated issue register: the local work source of truth; GitHub is the public mirror |
| [ISSUES-2027.md](ISSUES-2027.md) | Human-readable render of the 2027 register |
| [roadmap.json](roadmap.json) | Historical v1.x board data, kept for history. Not the current register |
| [board.html](board.html) | Historical offline board. Open it locally, no server and no account |
| [BOARD.md](BOARD.md) | Historical Markdown board generated from `roadmap.json` |
| [tools/build-board.mjs](tools/build-board.mjs) | Regenerate `BOARD.md` and `board.html` |
| [LIFE-STAGES.md](LIFE-STAGES.md) | 14 life stages (L1-L14), 100 gaps, market parity and 14 life-stage epics |
| [ENGINEERING.md](ENGINEERING.md) | Backend, frontend, data, security, performance, testing, release and 16 engineering epics |
| [FEATURES.he.md](FEATURES.he.md) | The 29 foundational epics in Hebrew, with steps and tests |
| [FEATURES.en.md](FEATURES.en.md) | The 29 foundational epics in English |
| [ISSUE-PROJECTS.md](ISSUE-PROJECTS.md) | Labels, fields, views, automation and cadence |
| [CONTRIBUTOR-PLAYBOOK.md](CONTRIBUTOR-PLAYBOOK.md) | From fork to merged PR, in Hebrew and English |
| [GOOD-FIRST-ISSUES.md](GOOD-FIRST-ISSUES.md) | 24 concrete starter tasks |
| [FEATURE-SPEC-TEMPLATE.md](FEATURE-SPEC-TEMPLATE.md) | Copy this for a large epic |

## The one-minute version

1. **`PLAN-2027.md` plus `issues-2027.json`** is the work source of truth.
2. **`ROADMAP.md`** is the public summary. It does not carry daily status.
3. **GitHub Issues** are the public mirror of the register.
4. **`roadmap.json` and `board.html`** are the historical v1.x board.
5. **One epic** is a parent issue with 2-4 child issues.
6. **One child issue** is one PR. **One PR** is one concern.

## First time here

- Want the local board? Open [board.html](board.html) in a browser.
- Want to help in 15 minutes? Open [GOOD-FIRST-ISSUES.md](GOOD-FIRST-ISSUES.md).
- Want to understand the system? Open [ISSUE-PROJECTS.md](ISSUE-PROJECTS.md).
- Want the full life-stage map? Open [LIFE-STAGES.md](LIFE-STAGES.md).
- Want the engineering and quality gaps? Open [ENGINEERING.md](ENGINEERING.md).
- Want to build a foundational feature? Open [FEATURES.he.md](FEATURES.he.md) or [FEATURES.en.md](FEATURES.en.md).
- Want to set up your machine? Open [CONTRIBUTOR-PLAYBOOK.md](CONTRIBUTOR-PLAYBOOK.md).

## Maintenance rule

Current work: edit `PLAN-2027.md`, then rebuild the register:

```bash
node scripts/roadmap/issues.mjs --build --render
npm run check:roadmap-sync
npm run check:issues
```

The generated register, `ISSUES-2027.md` and the issue bodies are committed in the same change.
The historical v1.x board is rebuilt only when its archive data changes:

```bash
node docs/roadmap/tools/build-board.mjs
```

`npm run check:roadmap-sync` is the guard against a second ledger; it fails on a missing milestone,
duplicate id or count drift.

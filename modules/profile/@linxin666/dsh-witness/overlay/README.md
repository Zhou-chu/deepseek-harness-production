# dsh-witness — Read-only side-channel observer for the DSH Web GUI

A pluggable DeepSeek Harness (DSH) plugin that adds a **Witness** entry to the web sidebar (same level as Files/SSH, toggleable). Opening it reveals an independent chat panel where a **permanently read-only** agent answers questions about the ongoing work: before every answer it incrementally syncs the latest session log and reads project files — never interrupting, influencing, or writing anything.

> Full documentation is Chinese-first: see [README.zh.md](README.zh.md) and the [docs/](docs/) tree
> ([architecture](docs/ARCHITECTURE.md) · [context pipeline](docs/CONTEXT-PIPELINE.md) · [protocol](docs/PROTOCOL.md)).

## Highlights

- **Sidebar integration** — self-healing injected entry row; panel is an isolated overlay view.
- **Read-only agent** — exactly six read-only tools, path-guard double checks (inside-root + realpath symlink verification), zero write/exec capability by construction.
- **Always-fresh answers** — cursor-based differential ingestion of the authoritative `sessions.history` RPC (tail page + gap backfill) on every ask.
- **Unbounded logs, bounded context** — layered System Context: verbatim recent window + structured rolling digest + spill-to-disk placeholders (`⟪spill-…⟫`) with an on-demand expand tool. See [CONTEXT-PIPELINE.md](docs/CONTEXT-PIPELINE.md).
- **Scoped slash commands** — `/help` `/status` `/compact` `/clear` affect only the witness's own context; the main agent's session/files/tasks are untouchable.

## Install

```powershell
cd D:\code\dsh_witness
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1   # mounts into the "web" profile by default
# then restart DSH
```

## Develop

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\link-dev-deps.ps1   # junction host packages for tests
npm test                          # 60+ unit cases, no external services
```

License: Apache-2.0

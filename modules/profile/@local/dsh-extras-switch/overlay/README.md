# @local/dsh-extras-switch

Per-session, **mid-session** pluggable switches for Superpowers and OmO on
DeepSeek Harness.

## What it provides

One model tool, `switch_extras`:

```
switch_extras { superpowers?: boolean, omo?: boolean }
```

Every live session independently holds two flags. Either can be flipped at any
step boundary by simply asking the model ("关掉这个会话的 superpowers",
"turn OmO off here"), and all four combinations work: both on, both off,
either one alone. Flags are session-local by design — other sessions and
future sessions are unaffected, and nothing persists across a harness restart.

Defaults per new session:

| Session joined preset | Superpowers | OmO |
| --- | --- | --- |
| `superpowers` | **on** | on |
| anything else (`standard`, `code`, ...) | off | on |

The adapter's own global `omo.enabled` setting stays the master switch above
this layer; when it is off globally, this plugin never re-enables it.

## Mechanism (zero vendor modifications)

1. **Superpowers skills** — a global-layer `ctx.skills` provider serves the
   configured `skillsDir` (~/.dsh/superpowers/skills) but returns candidates
   only when the *calling scope* has Superpowers on. Flag flips call the
   provider's `invalidate()`, so affected sessions receive a replacement skill
   catalog on their next step.
2. **Superpowers bootstrap** — a global `superpowers:bootstrap` prompt section;
   a `system-prompt/assemble` waterfall listener strips it per caller when the
   flag is off (same standing-mount pattern as liangshen's phase filter).
3. **OmO tools** — the same assemble listener drops every `omo_*` schema from
   the caller's assembly when OmO is off, and a `tools/pre-execute` gate
   hard-denies any `omo_*` dispatch that slips through anyway.

## Install / uninstall

```powershell
# install (idempotent): wires file-dep into the web profile, adds the patch
# row, runs pnpm install
pwsh -File install.ps1

# uninstall: removes patch row + dependency, leaves skills data alone
pwsh -File uninstall.ps1
```

Both scripts require the DSH host process to be restarted once afterwards
(profile composition rows load at boot).

## Config

The patch row carries one option:

```yaml
- id: extras-switch
  name: '@local/dsh-extras-switch'
  config:
    skillsDir: 'C:/Users/zhouc/.dsh/superpowers/skills'
```

Without `skillsDir`, OmO gating still works but there is no Superpowers area
to serve.

/**
 * @local/dsh-extras-switch — per-session, mid-session pluggable switches for
 * Superpowers and OmO on DeepSeek Harness.
 *
 * Every session independently holds two flags; either can be flipped at any
 * step boundary (mid-conversation) via the `switch_extras` model tool, and the
 * four combinations (both on / both off / either alone) are all valid. Flags
 * default from the session's joined agent preset: sessions on the
 * `superpowers` preset start with Superpowers ON; every session starts with
 * OmO ON (the adapter's global omo.enabled setting remains the master switch
 * above this layer — when it is off globally, nothing re-enables it here).
 *
 * Mechanism (no vendor packages modified):
 * 1. Skills      — a global-layer `ctx.skills` provider serving
 *                  config.skillsDir, filtered per calling scope; flips call
 *                  control.invalidate() so affected sessions receive a
 *                  replacement skill catalog.
 * 2. Bootstrap   — a global `superpowers:bootstrap` prompt section; a
 *                  `system-prompt/assemble` waterfall listener strips it per
 *                  caller when Superpowers is off (same pattern as the
 *                  liangshen phase-1 section filter).
 * 3. OmO tools   — the same assemble listener drops every `omo_*` schema from
 *                  the caller's assembly when OmO is off, and a
 *                  `tools/pre-execute` gate hard-denies any `omo_*` dispatch
 *                  that slips through anyway.
 *
 * State is keyed by live session id and kept in-process only: toggles are
 * intentionally not durable across harness restarts or new sessions.
 */

import { defineTool } from '@deepseek-ai/dsh-tools'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const name = 'extras-switch'
const inject = ['tools', 'systemPrompt', 'skills']

const SP_SECTION_NAME = 'superpowers:bootstrap'
const OMO_TOOL_PREFIX = 'omo_'
const SKILL_RANK = 150

// ── tiny YAML frontmatter subset parser ─────────────────────────────────────
// Superpowers skills use single-line `key: value` scalars; anything this
// parser cannot confidently read makes the file skipped rather than guessed.

function parseFrontmatter(raw) {
	const lines = raw.split(/\r?\n/)
	if (lines[0]?.trim() !== '---') return undefined
	let close = -1
	for (let i = 1; i < lines.length; i++) {
		if (lines[i].trim() === '---') {
			close = i
			break
		}
	}
	if (close === -1) return undefined
	const data = {}
	for (const line of lines.slice(1, close)) {
		const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line)
		if (m === null) continue
		let value = m[2].trim()
		if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
			value = value.slice(1, -1)
		}
		data[m[1]] = value
	}
	return { data, body: lines.slice(close + 1).join('\n') }
}

function isSkillName(candidate) {
	return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidate)
}

// ── per-session flag state ───────────────────────────────────────────────────

function createFlags(agent) {
	const overrides = new Map() // sessionId -> { sp?: boolean, omo?: boolean }
	return {
		get(sessionId) {
			return overrides.get(sessionId)
		},
		set(sessionId, patch) {
			const current = overrides.get(sessionId) ?? {}
			const nextFlags = { ...current }
			// Unspecified fields KEEP their current override: toggling one extra
			// must never silently reset the other back to its default.
			if (typeof patch.sp === 'boolean') nextFlags.sp = patch.sp
			if (typeof patch.omo === 'boolean') nextFlags.omo = patch.omo
			if (nextFlags.sp === undefined && nextFlags.omo === undefined) overrides.delete(sessionId)
			else overrides.set(sessionId, nextFlags)
			return nextFlags
		}
	}
}

function effectiveFlags(flags, agent) {
	const id = String(agent?.session?.id ?? '')
	const override = flags.get(id)
	const spDefault = agent?.session?.header?.agentPreset === 'superpowers'
	return {
		sp: override?.sp ?? spDefault,
		omo: override?.omo ?? true,
		spOverridden: override?.sp !== undefined,
		omoOverridden: override?.omo !== undefined
	}
}

// ── superpowers skills provider ──────────────────────────────────────────────

async function readSkillCandidate(skillDir, entry) {
	const dir = join(skillDir, entry.name)
	const file = join(dir, 'SKILL.md')
	let raw
	try {
		raw = await readFile(file, 'utf8')
	} catch {
		return undefined
	}
	const parsed = parseFrontmatter(raw)
	if (parsed === undefined) return undefined
	const skillName = typeof parsed.data.name === 'string' ? parsed.data.name : ''
	const description = typeof parsed.data.description === 'string' ? parsed.data.description.trim() : ''
	if (!isSkillName(skillName) || description.length === 0) return undefined
	return {
		dir,
		file,
		raw,
		parsed,
		skillName,
		description,
		whenToUse: typeof parsed.data.whenToUse === 'string' && parsed.data.whenToUse.trim().length > 0
			? parsed.data.whenToUse.trim()
			: undefined
	}
}

function registerSkillsProvider(ctx, skillsDir, flags) {
	// The registry hands the provider factory the REAL control (invalidate +
	// abort signal); capture it so flag flips can invalidate catalogs.
	let registryControl
	ctx.skills.registerProvider((control) => {
		registryControl = control
		return {
		name,
		async list(options) {
			try {
				// dsh-tool-skill passes the calling Agent itself as `scope`; accept
				// a wrapped shape too, but without any resolvable session there is
				// no default to apply — serve nothing rather than leaking.
				const agent = options?.scope?.session !== undefined ? options.scope : options?.scope?.agent
				if (agent === undefined) return []
				const spOn = effectiveFlags(flags, agent).sp
				if (!spOn) return []
				const entries = await readdir(skillsDir, { withFileTypes: true })
				const candidates = []
				for (const entry of entries) {
					if (!entry.isDirectory()) continue
					const candidate = await readSkillCandidate(skillsDir, entry)
					if (candidate === undefined) continue
					candidates.push({
						name: candidate.skillName,
						description: candidate.description,
						...(candidate.whenToUse !== undefined ? { whenToUse: candidate.whenToUse } : {}),
						invocation: { modelInvocable: true, userInvocable: true },
						source: 'custom',
						provider: name,
						resourceBase: { kind: 'directory', path: candidate.dir },
						rank: SKILL_RANK,
						locator: { path: candidate.file },
						path: candidate.file
					})
				}
				return candidates
			} catch (error) {
				// A provider rejection is omitted from lookups by the registry, but
				// never let transient fs trouble turn into catalog churn.
				ctx.logger?.warn(`extras-switch: skills list failed: ${String(error)}`)
				return []
			}
		},
		async get(candidate) {
			let raw
			try {
				raw = await readFile(candidate.locator?.path ?? candidate.path, 'utf8')
			} catch {
				return undefined
			}
			const parsed = parseFrontmatter(raw)
			if (parsed === undefined) return undefined
			return {
				name: candidate.name,
				description: candidate.description,
				...(candidate.whenToUse !== undefined ? { whenToUse: candidate.whenToUse } : {}),
				invocation: { modelInvocable: true, userInvocable: true },
				source: candidate.source ?? 'custom',
				provider: name,
				...(candidate.resourceBase !== undefined ? { resourceBase: candidate.resourceBase } : {}),
				path: candidate.path,
				content: parsed.body.trim()
			}
		}
	}
	})
	return () => registryControl?.invalidate()
}

// ── bootstrap section ────────────────────────────────────────────────────────

async function bootstrapText(skillsDir) {
	let raw
	try {
		raw = await readFile(join(skillsDir, 'using-superpowers', 'SKILL.md'), 'utf8')
	} catch {
		return undefined
	}
	const parsed = parseFrontmatter(raw)
	if (parsed === undefined) return undefined
	return [
		'<EXTREMELY_IMPORTANT>',
		'You have superpowers.',
		'',
		"**Below is the full content of your 'using-superpowers' skill - your introduction to using skills. For all other skills, use the `skill` tool with their plain names (prose like `superpowers:brainstorming` means the skill named `brainstorming`):**",
		'',
		parsed.body.trim(),
		'',
		'(On this harness, read `references/dsh-tools.md` inside the using-superpowers skill for the tool mapping.)',
		'</EXTREMELY_IMPORTANT>'
	].join('\n')
}

// ── plugin entry (synchronous: late-arriving pieces register when ready) ────

function apply(ctx, config = {}) {
	const flags = createFlags()
	let invalidateSkills = () => {}

	// 1. Superpowers skills + bootstrap section (only with a configured area).
	const skillsDir = typeof config.skillsDir === 'string' && config.skillsDir.length > 0 ? config.skillsDir : undefined
	if (skillsDir !== undefined) {
		invalidateSkills = registerSkillsProvider(ctx, skillsDir, flags)
		// The skill body is read from disk; the prompt section registers the
		// moment the read settles (assemblies are per request, so a few ms of
		// lateness at mount only affects a cold first request).
		void bootstrapText(skillsDir)
			.then((text) => {
				if (text === undefined) {
					ctx.logger?.warn(`extras-switch: cannot read using-superpowers under ${skillsDir}; bootstrap unavailable`)
					return
				}
				ctx.systemPrompt.section({ name: SP_SECTION_NAME, order: 10, text })
			})
			.catch((error) => {
				ctx.logger?.warn(`extras-switch: bootstrap registration failed: ${String(error)}`)
			})
	} else {
		ctx.logger?.warn('extras-switch: no skillsDir configured; Superpowers gating runs without skills/bootstrap')
	}

	// 2. Per-caller assembly filter: strip the bootstrap section and omo_*
	//    schemas when the calling session has them switched off.
	let warnedEmptyCatalog = false
	ctx.on('system-prompt/assemble', async (_assembly, context, next) => {
		const assembled = await next()
		try {
			const agent = context.agent
			if (agent === undefined) return assembled
			const current = effectiveFlags(flags, agent)
			const sections = Array.isArray(assembled.sections) ? assembled.sections : undefined
			const tools = Array.isArray(assembled.tools) ? assembled.tools : undefined
			const dropSp = !current.sp && sections !== undefined
				&& sections.some((section) => section?.name === SP_SECTION_NAME)
			let filteredTools
			if (!current.omo && tools !== undefined) {
				const kept = tools.filter((tool) => !String(tool?.name ?? '').startsWith(OMO_TOOL_PREFIX))
				if (kept.length === 0 && tools.length > 0) {
					// Never hand a session an empty catalog: leaving omo_* visible
					// is ugly; an empty tool list can fail the whole request.
					if (!warnedEmptyCatalog) {
						warnedEmptyCatalog = true
						ctx.logger?.warn('extras-switch: OmO off would empty the tool catalog; leaving schemas visible (execution still denied)')
					}
				} else {
					filteredTools = kept
				}
			}
			if (!dropSp && filteredTools === undefined) return assembled
			return {
				...assembled,
				...(dropSp ? { sections: sections.filter((section) => section?.name !== SP_SECTION_NAME) } : {}),
				...(filteredTools !== undefined ? { tools: filteredTools } : {})
			}
		} catch (error) {
			ctx.logger?.warn(`extras-switch: assemble filter degraded: ${String(error)}`)
			return assembled
		}
	}, { prepend: true })

	// 3. Hard execution gate for omo_* when the session turned OmO off. The
	//    reason forbids retries so the model does not denial-loop.
	ctx.on('tools/pre-execute', async (exec, next) => {
		const agent = exec.agent
		if (agent === undefined) return next()
		if (!String(exec.name ?? '').startsWith(OMO_TOOL_PREFIX)) return next()
		const current = effectiveFlags(flags, agent)
		if (current.omo) return next()
		return {
			kind: 'deny',
			reason: `OmO is switched OFF for this session (${String(exec.name)} was not executed). Do NOT retry omo_* tools; re-enable first with switch_extras {"omo": true}.`
		}
	})

	// 4. The model-facing toggle itself. Registered through defineTool so the
	//    author-side schema shorthand ({type:'json'}) is compiled into the raw
	//    JSON Schema the registry actually enforces — a hand-rolled definition
	//    leaks the shorthand and poisons result normalization.
	ctx.tools.register(defineTool({
		name: 'switch_extras',
		description: [
			'Turn the Superpowers skill pack (brainstorming/TDD/debugging workflow plus its session bootstrap) and/or the OmO specialist tools (omo_*) on or off for THIS session only.',
			'Changes take effect immediately: the next request sees the new catalog, and later steps keep it.',
			'Omitting a field leaves that extra unchanged. Session-local: other sessions and future sessions are unaffected.'
		].join(' '),
		parameters: {
			superpowers: { type: 'boolean', description: 'Superpowers skills + bootstrap for this session.' },
			omo: { type: 'boolean', description: 'OmO specialist tools for this session.' }
		},
		output: {
			schema: { type: 'json' },
			// The render contract wants an ARRAY of content blocks, not a string.
			render: (_args, value) => [{
				type: 'text',
				text: `\`switch_extras\` → superpowers=${value.superpowers === 'on' ? 'on' : 'off'}, omO=${value.omO === 'on' ? 'on' : 'off'} (this session)`
			}]
		},
		execute: async (args, exec) => {
			const agent = exec.agent
			if (agent === undefined || agent.session?.id === undefined) {
				throw new Error('switch_extras requires a calling agent/session')
			}
			const before = effectiveFlags(flags, agent)
			flags.set(String(agent.session.id), {
				...(typeof args.superpowers === 'boolean' ? { sp: args.superpowers } : {}),
				...(typeof args.omo === 'boolean' ? { omo: args.omo } : {})
			})
			const after = effectiveFlags(flags, agent)
			if (before.sp !== after.sp) invalidateSkills()
			return {
				superpowers: after.sp ? 'on' : 'off',
				omO: after.omo ? 'on' : 'off',
				note: 'Applied to THIS session immediately; takes effect on the next request.'
			}
		}
	}))

	ctx.logger?.info('extras-switch: ready (per-session Superpowers/OmO switches)')
}

export { name, inject, apply }

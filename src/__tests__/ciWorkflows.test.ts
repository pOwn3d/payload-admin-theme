import { describe, expect, it } from 'vitest'
import manifest from '../../package.json?raw'
import ci from '../../.github/workflows/ci.yml?raw'
import publish from '../../.github/workflows/publish.yml?raw'
import security from '../../.github/workflows/security.yml?raw'

/** A step that runs a script the package does not have must not pass as a check. */

const { scripts } = JSON.parse(manifest) as { scripts: Record<string, string> }
/** pnpm's own commands, as opposed to scripts of this package. */
const BUILTIN = new Set(['install', 'audit', 'publish'])

describe.each([
  ['ci.yml', ci],
  ['publish.yml', publish],
  ['security.yml', security],
])('%s', (_name, workflow) => {
  const commands = [...workflow.matchAll(/^\s*(?:- )?run: pnpm (.+)$/gm)].map((m) => m[1]!)

  it('only runs scripts that exist', () => {
    const called = commands
      .map((command) => command.replace(/^run /, '').split(' '))
      .map((words) => words.find((word) => !word.startsWith('-'))!)
      .filter((word) => !BUILTIN.has(word))

    expect(commands.length).toBeGreaterThan(0)
    expect(called.filter((script) => !(script in scripts))).toEqual([])
  })

  it('never lets a missing script go green', () => {
    expect(workflow).not.toContain('--if-present')
  })
})

describe('the published artifacts are still checked', () => {
  it('by the build both workflows run', () => {
    expect(scripts.build).toContain('check-build-artifacts.mjs')
    expect(scripts.build).toContain('verify-dist-imports.mjs')
    expect(ci).toMatch(/run: pnpm build/)
    expect(publish).toMatch(/run: pnpm build/)
  })
})

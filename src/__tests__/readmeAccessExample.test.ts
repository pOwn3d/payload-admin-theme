import { describe, expect, it } from 'vitest'
import type { GlobalConfig } from 'payload'
import readme from '../../README.md?raw'
import { createAdminThemeGlobal } from '../globals/AdminTheme.js'
import type { AdminThemePluginConfig } from '../types.js'

/**
 * L exemple `access.update` du README est copie tel quel chez les hotes : il
 * est ici compile et execute, seul puis branche sur le global.
 */

type AccessArgs = Parameters<NonNullable<NonNullable<GlobalConfig['access']>['update']>>[0]

function documentedConfig(title: string): AdminThemePluginConfig {
  const start = readme.indexOf(`\n## ${title}\n`)
  const section = readme.slice(start, readme.indexOf('\n## ', start + 1))
  const block = section
    .split('```ts')
    .slice(1)
    .map((part) => part.split('```')[0]!)
    .find((code) => code.trim().startsWith('adminThemePlugin('))!
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const factory = new Function('adminThemePlugin', `return ${block.trim()}`) as (
    plugin: (config: AdminThemePluginConfig) => AdminThemePluginConfig,
  ) => AdminThemePluginConfig
  return factory((config) => config)
}

const reqFor = (user: unknown) => ({
  user,
  payload: { config: { admin: { user: 'users' } } },
})

const owner = { collection: 'users', email: 'owner@example.com' }
const namesake = { collection: 'customers', email: 'owner@example.com' }

describe.each(
  ['Quick Start', 'Custom CSS'].flatMap((title) => [
    [title, 'la regle seule', () => documentedConfig(title).access!.update!] as const,
    [
      title,
      'la regle branchee sur le global',
      () => createAdminThemeGlobal(documentedConfig(title)).access!.update!,
    ] as const,
  ]),
)('README — exemple access.update de « %s », %s', (_titre, _cas, rule) => {
  const decide = async (user: unknown) => rule()({ req: reqFor(user) } as unknown as AccessArgs)

  it('refuse le compte d une autre collection portant la meme adresse', async () => {
    expect(await decide(namesake)).toBe(false)
  })

  it('laisse passer le proprietaire dans la collection du panneau admin', async () => {
    expect(await decide(owner)).toBe(true)
  })

  it('refuse un autre compte et un anonyme', async () => {
    expect(await decide({ ...owner, email: 'autre@example.com' })).toBe(false)
    expect(await decide(null)).toBe(false)
  })
})

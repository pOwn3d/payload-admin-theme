import { describe, expect, it } from 'vitest'
import readme from '../../README.md?raw'
import types from '../types.ts?raw'
import branding from '../components/AdminBranding.tsx?raw'
import * as rsc from '../rsc.js'

/** Statements of the README (and of one type comment) that readers act on. */

function section(title: string): string {
  const start = readme.indexOf(`\n## ${title}\n`)
  if (start === -1) throw new Error(`no "${title}" section`)
  const end = readme.indexOf('\n## ', start + 1)
  return readme.slice(start + 1, end === -1 ? undefined : end)
}

/** Prose on one line, so that a sentence can be matched across a wrap. */
const flat = (text: string) => text.replace(/\s+/g, ' ')

describe('Quick Start', () => {
  const quickStart = flat(section('Quick Start'))

  it('warns that without a role field nobody can save the global', () => {
    expect(quickStart).toMatch(/`role`.{0,40}`roles`/)
    expect(quickStart).toMatch(/nobody (can|will be able to) save/i)
  })

  it('has the import map regenerated, as does a first install', () => {
    expect(section('Quick Start')).toContain('generate:importmap')
  })

  it('does not promise that every setting changes live for everyone', () => {
    expect(quickStart).not.toMatch(/changed\s+live/i)
    expect(quickStart).toMatch(/other tabs and other users.{0,40}next page load/i)
  })
})

describe('what the theme reaches', () => {
  it.each(['About', 'Custom CSS', 'What Gets Repainted'])(
    '"%s" does not claim the login page is repainted',
    (title) => {
      const text = flat(section(title))

      expect(text).not.toMatch(/every admin page/i)
      expect(text).toMatch(/not (on )?the login page/i)
    },
  )

  it('does not say AdminBranding reads the global on the server', () => {
    // It fetches it from the browser.
    expect(branding).toContain("'use client'")
    expect(flat(readme)).not.toMatch(/AdminBranding`? \(both read the global server-side/)
    expect(flat(section('Server-Side CSS Endpoint'))).toMatch(
      /`AdminBranding`[^.]*from the browser/,
    )
  })
})

describe('where the targeted classes come from', () => {
  it('does not place the logo and icon classes in a stylesheet', () => {
    // payloadStyles.test.ts looks them up: they are in Payload's markup only.
    expect(flat(section('What Gets Repainted'))).toMatch(/`\.graphic-\*` [^.]*markup/i)
  })
})

describe('Uninstall — removing the data', () => {
  const uninstall = section('Uninstall')

  it('goes through a generated migration before any manual statement', () => {
    expect(uninstall).toContain('payload migrate:create')
    expect(uninstall.indexOf('payload migrate:create')).toBeLessThan(
      uninstall.indexOf('DROP TABLE'),
    )
  })

  it('says what a manual drop does to a project using migrations', () => {
    expect(flat(uninstall)).toMatch(/only (if|for) .{0,60}without migrations/i)
    expect(flat(uninstall)).toMatch(/would then fail/i)
  })
})

describe('type comments', () => {
  it('names the subpath ThemeInjector is exported from', () => {
    expect(rsc.ThemeInjector).toBeTypeOf('function')
    const comment = types.slice(
      types.indexOf('Override the ThemeInjector component path'),
      types.indexOf('themeInjectorPath?:'),
    )

    expect(comment).toContain("re-exports from '@consilioweb/payload-admin-theme/rsc'")
  })
})

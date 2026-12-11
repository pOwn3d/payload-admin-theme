// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import type { AdminThemeData } from '../types.js'

vi.mock('@payloadcms/ui', () => ({
  useConfig: () => ({ config: { routes: { api: '/api' } } }),
  useDocumentEvents: () => ({ mostRecentUpdate: null }),
}))

const { ThemeInjectorClient } = await import('../components/ThemeProvider.js')
const { ThemeNavLink } = await import('../components/ThemeNavLink.js')
const { LoginBranding } = await import('../components/LoginBranding.js')
const { invalidateThemeCache } = await import('../utils/themeCache.js')

/**
 * The plugin styles Payload from the outside: a class or property Payload renames
 * leaves the theme silently inert. Everything the plugin writes is therefore
 * looked up in what the installed Payload actually ships.
 */
const require = createRequire(import.meta.url)
/** The stylesheet the admin panel loads (`@payloadcms/next/css`). */
const payloadCss = readFileSync(require.resolve('@payloadcms/next/css'), 'utf8')
/** The logo and icon are named in their markup only, not in the stylesheet. */
const uiDist = dirname(require.resolve('@payloadcms/ui/css'))
const graphicsMarkup = ['Logo', 'Icon']
  .map((name) => readFileSync(join(uiDist, 'graphics', name, 'index.js'), 'utf8'))
  .join('\n')

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const shipsClass = (name: string) =>
  new RegExp(`\\.${escape(name)}(?![\\w-])`).test(payloadCss) ||
  new RegExp(`className: ?["']${escape(name)}["']`).test(graphicsMarkup)

/** `var(--x)` or `var(--x, fallback)`: writing a property nothing reads does nothing. */
const readsProperty = (name: string) => new RegExp(`var\\(${escape(name)}\\s*[,)]`).test(payloadCss)

const declaresProperty = (name: string) => new RegExp(`${escape(name)}\\s*:`).test(payloadCss)

const everySetting: AdminThemeData = {
  preset: 'custom',
  primaryColor: '#2563eb',
  accentColor: '#0ea5e9',
  sidebarColor: '#1e293b',
  borderRadius: 6,
  hidePayloadBranding: true,
  darkMode: { primaryColor: '#93c5fd', accentColor: '#7dd3fc', sidebarColor: '#0f172a' },
}

async function injectedStylesheet(): Promise<string> {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  invalidateThemeCache()
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, json: async () => everySetting }))
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(React.createElement(ThemeInjectorClient, {})))
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
  const css = document.getElementById('admin-theme-variables')!.textContent!
  act(() => root.unmount())
  return css
}

async function loginStylesheet(doc: AdminThemeData): Promise<string> {
  const payload = { findGlobal: async () => doc } as unknown as Payload
  const output = (await LoginBranding({ payload })) as React.ReactElement
  return /<style>([\s\S]*?)<\/style>/.exec(renderToStaticMarkup(output))![1]!
}

const selectors: string[] = []
const written = new Set<string>()

beforeAll(async () => {
  const sheets = [
    await injectedStylesheet(),
    await loginStylesheet({ loginLogoUrl: '/l.svg' }),
    await loginStylesheet({ hidePayloadBranding: true }),
  ]
  const css = sheets.join('\n').replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    selectors.push(...selector!.split(',').map((part) => part.trim()))
    for (const [, name] of body!.matchAll(/(--[\w-]+)\s*:/g)) written.add(name!)
  }
})

afterAll(() => vi.unstubAllGlobals())

const inSelectors = (pattern: RegExp) => [
  ...new Set(selectors.flatMap((selector) => [...selector.matchAll(pattern)].map((m) => m[1]!))),
]

describe('what the plugin writes exists in the installed Payload', () => {
  it('every class of every selector', () => {
    const classes = inSelectors(/\.(-?[a-zA-Z_][\w-]*)/g)

    expect(classes.length).toBeGreaterThan(8)
    expect(classes.filter((name) => !shipsClass(name))).toEqual([])
  })

  it('every attribute selector', () => {
    const attributes = inSelectors(/(\[[^\]]+\])/g).map((text) => text.replace(/["']/g, ''))

    expect(attributes.length).toBeGreaterThan(0)
    expect(attributes.filter((attribute) => !payloadCss.includes(attribute))).toEqual([])
  })

  it('every custom property is one Payload reads', () => {
    expect(written.size).toBeGreaterThan(5)
    expect([...written].filter((name) => !readsProperty(name))).toEqual([])
  })

  it('every property the sidebar link borrows is one Payload declares', () => {
    const link = renderToStaticMarkup(React.createElement(ThemeNavLink, {}))
    const borrowed = [...link.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]!)

    expect(borrowed.length).toBeGreaterThan(0)
    expect(borrowed.filter((name) => !declaresProperty(name))).toEqual([])
  })

  it('and the lookups do tell an absent name from a present one', () => {
    expect(shipsClass('nav__link-indicator')).toBe(true)
    // A prefix of a real class is not that class.
    expect(shipsClass('nav__link-indicato')).toBe(false)
    expect(readsProperty('--theme-text-link')).toBe(false)
  })
})

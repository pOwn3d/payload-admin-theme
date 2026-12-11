// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminThemeData } from '../types.js'

const ui = vi.hoisted(() => ({ update: null as null | { entitySlug: string; updatedAt: string } }))

vi.mock('@payloadcms/ui', () => ({
  useConfig: () => ({ config: { routes: { api: '/api' } } }),
  useDocumentEvents: () => ({ mostRecentUpdate: ui.update }),
}))

const { ThemeInjectorClient } = await import('../components/ThemeProvider.js')
const { AdminBranding } = await import('../components/AdminBranding.js')
const { fetchTheme, invalidateThemeCache } = await import('../utils/themeCache.js')
const { applyHeadBranding } = await import('../utils/headBranding.js')

let stored: AdminThemeData
async function readStored() {
  const snapshot = { ...stored }
  return { ok: true, status: 200, json: async () => snapshot }
}
const fetchSpy = vi.fn(readStored)

let root: Root
let host: HTMLDivElement

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

/** Mount the injector the way a page template does, and let its fetch settle. */
async function mount() {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await rerender()
}

async function rerender() {
  await act(async () => root.render(React.createElement(ThemeInjectorClient, { globalSlug: 'admin-theme' })))
  await flush()
}

function unmount() {
  act(() => root.unmount())
  host.remove()
}

/** What Payload's metadata puts in <head>: one icon per color scheme. */
function payloadIcon(href: string, media?: string) {
  const link = document.createElement('link')
  link.rel = 'icon'
  link.setAttribute('href', href)
  if (media) link.media = media
  document.head.appendChild(link)
  return link
}

const icons = () =>
  [...document.querySelectorAll('link[rel~="icon"]')].map((link) => link.getAttribute('href'))
const css = () => document.getElementById('admin-theme-variables')?.textContent ?? null

async function save(next: AdminThemeData, entitySlug = 'admin-theme') {
  stored = next
  ui.update = { entitySlug, updatedAt: String(Math.random()) }
  await rerender()
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('fetch', fetchSpy)
  invalidateThemeCache()
  ui.update = null
  // The favicon and title state outlives the component on purpose: reset it.
  applyHeadBranding({})
  stored = { preset: 'custom', primaryColor: '#b91c1c', faviconUrl: '/acme.ico', brandName: 'Acme' }
  document.head.innerHTML = ''
  document.title = 'Dashboard - Payload'
})

afterEach(() => {
  unmount()
  fetchSpy.mockClear()
  vi.unstubAllGlobals()
})

describe('internal navigation', () => {
  it('keeps the stylesheet while the injector is unmounted and remounted', async () => {
    await mount()
    const style = document.getElementById('admin-theme-variables')
    expect(css()).toContain('#b91c1c')

    unmount()
    expect(document.getElementById('admin-theme-variables')).toBe(style)
    expect(css()).toContain('#b91c1c')

    await mount()
    expect(document.querySelectorAll('#admin-theme-variables')).toHaveLength(1)
  })
})

describe('what the stylesheet carries', () => {
  it('applies the radius to the three sizes Payload uses', async () => {
    stored = { preset: 'custom', borderRadius: 12 }
    await mount()

    expect(css()).toContain('--style-radius-s: 12px')
    expect(css()).toContain('--style-radius-m: 14px')
    expect(css()).toContain('--style-radius-l: 16px')
  })

  it('lets a preset win over the color fields', async () => {
    stored = { preset: 'blue-professional', primaryColor: '#b91c1c', sidebarColor: '#ffffff' }
    await mount()

    expect(css()).toContain('--bg-color: #2563EB')
    expect(css()).toContain('background-color: #1E293B')
    expect(css()).not.toContain('#b91c1c')
  })

  it('appends the custom CSS after its own rules, so that it can override them', async () => {
    const custom = '.nav { letter-spacing: 1px; }'
    stored = { preset: 'custom', primaryColor: '#b91c1c', customCSS: custom }
    await mount()

    expect(css()!.indexOf(custom)).toBeGreaterThan(css()!.indexOf('--bg-color'))
  })
})

describe('favicon', () => {
  it('replaces every icon link, not only the first', async () => {
    payloadIcon('/payload-light.png')
    payloadIcon('/payload-dark.png', '(prefers-color-scheme: dark)')

    await mount()

    expect(icons()).toEqual(['/acme.ico', '/acme.ico'])
  })

  it('adds one when the page has none', async () => {
    await mount()

    expect(icons()).toEqual(['/acme.ico'])
  })

  it('removes the link it had added once the field is emptied', async () => {
    await mount()

    await save({ ...stored, faviconUrl: '' })

    expect(icons()).toEqual([])
  })

  it('replaces the links Next writes back after a navigation', async () => {
    payloadIcon('/payload-light.png')
    await mount()
    unmount()

    payloadIcon('/payload-again.png')
    await flush()
    expect(icons()).toEqual(['/acme.ico', '/acme.ico'])
    await mount()
  })

  it('gives the original icons back once the field is emptied', async () => {
    payloadIcon('/payload-light.png')
    payloadIcon('/payload-dark.png', '(prefers-color-scheme: dark)')
    await mount()

    await save({ ...stored, faviconUrl: '' })

    expect(icons()).toEqual(['/payload-light.png', '/payload-dark.png'])
  })
})

describe('document title', () => {
  it('keeps the brand name when Next writes a new title', async () => {
    await mount()
    expect(document.title).toBe('Acme — Dashboard - Payload')

    document.title = 'Users - Payload'
    await flush()

    expect(document.title).toBe('Acme — Users - Payload')
  })

  it('adds nothing to a title that already names the brand', async () => {
    document.title = 'Dashboard - Acme'

    await mount()

    expect(document.title).toBe('Dashboard - Acme')
  })

  it('swaps the prefix instead of stacking a second one', async () => {
    await mount()

    await save({ ...stored, brandName: 'Globex' })
    expect(document.title).toBe('Globex — Dashboard - Payload')

    await save({ ...stored, brandName: '' })
    expect(document.title).toBe('Dashboard - Payload')
  })
})

describe('after the global is saved', () => {
  it('applies the new theme without a reload', async () => {
    await mount()

    await save({ ...stored, primaryColor: '#15803d' })

    expect(css()).toContain('#15803d')
    expect(css()).not.toContain('#b91c1c')
  })

  it('does not read the global again when another document is saved', async () => {
    await mount()
    fetchSpy.mockClear()

    await save(stored, 'pages')

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reads it once per save, however many components listen', async () => {
    await mount()
    const logo = createRoot(document.createElement('div'))
    await act(async () => logo.render(React.createElement(AdminBranding, { globalSlug: 'admin-theme' })))
    await flush()
    fetchSpy.mockClear()

    stored = { ...stored, primaryColor: '#15803d' }
    ui.update = { entitySlug: 'admin-theme', updatedAt: 'now' }
    await act(async () => {
      root.render(React.createElement(ThemeInjectorClient, { globalSlug: 'admin-theme' }))
      logo.render(React.createElement(AdminBranding, { globalSlug: 'admin-theme' }))
    })
    await flush()

    // One read per scope: 'full' for the injector, 'branding' for the logo.
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    act(() => logo.unmount())
  })

  it('keeps what is on screen when the re-read fails', async () => {
    stored = { ...stored, logoUrl: '/acme.svg' }
    await mount()
    const shown = document.createElement('div')
    const logo = createRoot(shown)
    await act(async () => logo.render(React.createElement(AdminBranding, { globalSlug: 'admin-theme' })))
    await flush()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    fetchSpy.mockImplementation(async () => ({ ok: false, status: 500, json: async () => ({}) }) as never)

    ui.update = { entitySlug: 'admin-theme', updatedAt: 'later' }
    await act(async () => logo.render(React.createElement(AdminBranding, { globalSlug: 'admin-theme' })))
    await flush()

    expect(shown.querySelector('img')?.getAttribute('src')).toBe('/acme.svg')
    act(() => logo.unmount())
    fetchSpy.mockImplementation(readStored)
  })

  it('keeps the cached theme when a navigation remounts after a save', async () => {
    await mount()
    await save({ ...stored, primaryColor: '#15803d' })
    fetchSpy.mockClear()

    unmount()
    await mount()

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('ignores a slow answer that arrives after the one read since the save', async () => {
    let release = () => {}
    const old = { ...stored }
    fetchSpy.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ ok: true, status: 200, json: async () => old })
        }),
    )
    await mount()
    await save({ ...stored, primaryColor: '#15803d' })

    release()
    await flush()

    expect(css()).toContain('#15803d')
  })

  it('never memoises an answer that was requested before the invalidation', async () => {
    await mount()
    invalidateThemeCache()

    const stale = fetchTheme('admin-theme', 'full')
    invalidateThemeCache('admin-theme')
    await stale
    stored = { ...stored, primaryColor: '#15803d' }

    expect((await fetchTheme('admin-theme', 'full'))?.primaryColor).toBe('#15803d')
  })
})

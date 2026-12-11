// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * A host can move the API (`routes.api`), the panel (`routes.admin`) and the
 * whole Next app (`basePath`, exposed to bundles as NEXT_BASE_PATH by
 * `withPayload`). Every URL the plugin builds has to follow.
 */
const config = vi.hoisted(() => ({ routes: { admin: '/admin', api: '/api' }, provided: true }))

// `useConfig` answers `undefined` when no ConfigProvider is above the component.
vi.mock('@payloadcms/ui', () => ({
  useConfig: () => (config.provided ? { config } : undefined),
  useDocumentEvents: () => ({ mostRecentUpdate: null }),
}))

const { AdminBranding, AdminIcon } = await import('../components/AdminBranding.js')
const { ThemeInjectorClient } = await import('../components/ThemeProvider.js')
const { ThemeNavLink } = await import('../components/ThemeNavLink.js')
const { invalidateThemeCache } = await import('../utils/themeCache.js')

const fetchSpy = vi.fn(async (_url: string) => ({ ok: true, status: 200, json: async () => ({}) }))
let root: Root
let host: HTMLDivElement

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('fetch', fetchSpy)
  invalidateThemeCache()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  fetchSpy.mockClear()
  config.routes = { admin: '/admin', api: '/api' }
  config.provided = true
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const CASES = [
  { name: 'default routes', routes: { admin: '/admin', api: '/api' }, basePath: '', api: '/api', admin: '/admin' },
  { name: 'custom routes.api and routes.admin', routes: { admin: '/backoffice', api: '/cms-api' }, basePath: '', api: '/cms-api', admin: '/backoffice' },
  { name: 'a Next basePath', routes: { admin: '/admin', api: '/api' }, basePath: '/site', api: '/site/api', admin: '/site/admin' },
  { name: 'all three', routes: { admin: '/backoffice', api: '/cms-api' }, basePath: '/site', api: '/site/cms-api', admin: '/site/backoffice' },
  { name: 'the panel mounted at the root', routes: { admin: '/', api: '/api' }, basePath: '', api: '/api', admin: '' },
]

describe.each(CASES)('URLs with $name', ({ routes, basePath, api, admin }) => {
  beforeEach(() => {
    config.routes = routes
    vi.stubEnv('NEXT_BASE_PATH', basePath)
  })

  it.each([
    ['ThemeInjectorClient', ThemeInjectorClient],
    ['AdminBranding', AdminBranding],
    ['AdminIcon', AdminIcon],
  ])('%s reads the global from the configured API route', async (_name, Component) => {
    await act(async () => root.render(React.createElement(Component, { globalSlug: 'charte' })))

    expect(fetchSpy.mock.calls.map((call) => call[0])).toEqual([`${api}/globals/charte`])
  })

  it('the nav link points into the configured panel', () => {
    const link = ThemeNavLink({
      globalSlug: 'charte',
      payload: { config: { routes } },
    } as never) as React.ReactElement<{ href: string }>

    expect(link.props.href).toBe(`${admin}/globals/charte`)
  })
})

describe('mounted outside the Payload config provider', () => {
  it('falls back to the default API route', async () => {
    config.provided = false
    await act(async () => root.render(React.createElement(ThemeInjectorClient, { globalSlug: 'charte' })))

    expect(fetchSpy.mock.calls.map((call) => call[0])).toEqual(['/api/globals/charte'])
  })
})

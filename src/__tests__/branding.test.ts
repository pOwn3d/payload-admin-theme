// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Payload } from 'payload'
import type { AdminThemeData, AdminThemePluginConfig, ThemePreset } from '../types.js'

vi.mock('@payloadcms/ui', () => ({
  useConfig: () => ({ config: { routes: { api: '/api' } } }),
  useDocumentEvents: () => ({ mostRecentUpdate: null }),
}))

const { AdminBranding, AdminIcon } = await import('../components/AdminBranding.js')
const { ThemeInjectorClient } = await import('../components/ThemeProvider.js')
const { ThemeNavLink } = await import('../components/ThemeNavLink.js')
const { LoginBranding } = await import('../components/LoginBranding.js')
const { adminThemePlugin } = await import('../plugin.js')
const { invalidateThemeCache } = await import('../utils/themeCache.js')
const { generateThemeCSS } = await import('../utils/cssVariables.js')
const { getPresetColors } = await import('../utils/presets.js')
const { contrastRatio, readableTextColor, relativeLuminance } = await import(
  '../utils/colorUtils.js'
)

const flush = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

async function render(Component: React.FC<{ globalSlug?: string }>, theme: AdminThemeData | 'fail') {
  vi.stubGlobal('fetch', async () =>
    theme === 'fail'
      ? { ok: false, status: 403, json: async () => ({}) }
      : { ok: true, status: 200, json: async () => theme },
  )
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  await act(async () => root.render(React.createElement(Component, { globalSlug: 'admin-theme' })))
  await flush()
  return host
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  invalidateThemeCache()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe.each([
  ['AdminBranding', AdminBranding],
  ['AdminIcon', AdminIcon],
])('%s without a logo', (_name, Component) => {
  it.each([
    ['neither logo nor brand name', { brandName: '', logoUrl: '' }],
    ['a blank brand name', { brandName: '   ' }],
    ['a read that fails', 'fail' as const],
  ])('shows a visible mark with %s', async (_case, theme) => {
    const host = await render(Component, theme)
    const mark = host.querySelector('svg')

    expect(mark).not.toBeNull()
    expect(Number(mark!.getAttribute('width'))).toBeGreaterThan(0)
    expect(mark!.getAttribute('aria-label')).toBeTruthy()
  })
})

describe('while the global is being read', () => {
  it('shows no stand-in that the real logo would replace a moment later', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const host = document.createElement('div')
    await act(async () => createRoot(host).render(React.createElement(AdminBranding, {})))

    expect(host.innerHTML).toBe('')
  })
})

describe.each([
  ['AdminBranding', AdminBranding],
  ['AdminIcon', AdminIcon],
])('%s with a logo', (_name, Component) => {
  it('draws that image, named after the brand', async () => {
    const host = await render(Component, { brandName: 'Acme', logoUrl: '/acme.svg' })
    const image = host.querySelector('img')

    expect(image?.getAttribute('src')).toBe('/acme.svg')
    expect(image?.getAttribute('alt')).toBe('Acme')
    expect(host.querySelector('svg')).toBeNull()
  })
})

describe('with a brand name and no logo', () => {
  it('writes the name as the logo and its initial as the icon', async () => {
    expect((await render(AdminBranding, { brandName: 'acme' })).textContent).toBe('acme')
    invalidateThemeCache()
    const icon = await render(AdminIcon, { brandName: 'acme' })

    expect(icon.textContent).toBe('A')
    expect(icon.querySelector('[aria-label="acme"]')).not.toBeNull()
  })
})

describe('"Hide Payload Branding" in the panel', () => {
  it('leaves something visible in the home link of the header', async () => {
    document.body.innerHTML =
      '<a class="step-nav__home"><svg class="graphic-icon"><path /></svg></a>'
    await render(ThemeInjectorClient, { preset: 'custom', hidePayloadBranding: true })

    const icon = document.querySelector<SVGElement>('.graphic-icon')!
    expect(getComputedStyle(icon).display).not.toBe('none')
    // Payload's drawing goes, a plain dot in the text color takes its place.
    expect(getComputedStyle(icon.querySelector('path')!).display).toBe('none')
    expect(document.getElementById('admin-theme-variables')!.textContent).toMatch(
      /\.graphic-icon \{[^}]*background-color: currentColor/,
    )
  })
})

describe('the login page', () => {
  async function loginPage(doc: AdminThemeData) {
    const payload = { findGlobal: async () => doc, logger: { warn: vi.fn() } } as unknown as Payload
    const output = await LoginBranding({ payload })
    // What Payload renders around `beforeLogin`.
    document.body.innerHTML =
      '<div class="login__brand"><svg class="graphic-logo"><path /></svg></div>' +
      (output ? renderToStaticMarkup(output as React.ReactElement) : '')
    const display = (selector: string) =>
      getComputedStyle(document.querySelector(selector)!).display
    return { output, display }
  }

  it('hides the Payload logo when the box is ticked', async () => {
    const { display } = await loginPage({ hidePayloadBranding: true })

    expect(display('.graphic-logo')).toBe('none')
  })

  it('shows the login logo instead of the admin one, not under it', async () => {
    const { display } = await loginPage({ loginLogoUrl: '/login.svg' })

    expect(display('.login__brand')).toBe('none')
    expect(document.querySelector('img')?.getAttribute('src')).toBe('/login.svg')
  })

  it('keeps the admin logo when there is only a title', async () => {
    const { display } = await loginPage({ loginTitle: 'Welcome' })

    expect(display('.login__brand')).not.toBe('none')
    expect(document.querySelector('style')).toBeNull()
  })

  it('adds nothing when no setting concerns it', async () => {
    expect((await loginPage({})).output).toBeNull()
  })
})

describe('field descriptions say what the field does', () => {
  function describeField(name: string, options: AdminThemePluginConfig, graphics?: object) {
    const config = adminThemePlugin(options)({
      admin: { components: { graphics } },
    } as never) as { globals: { fields: unknown[] }[] }
    const find = (fields: unknown[]): { admin: { description: { en: string; fr: string } } } | undefined => {
      for (const field of fields as { name?: string; fields?: unknown[] }[]) {
        if (field.name === name) return field as never
        const nested = field.fields && find(field.fields)
        if (nested) return nested
      }
      return undefined
    }
    return find(config.globals[0]!.fields)!.admin.description
  }

  it('says the logo URL is not displayed when the plugin does not replace the logo', () => {
    expect(describeField('logoUrl', {}).en).toMatch(/not displayed.*replaceBranding/i)
    expect(describeField('logoUrl', {}).fr).toMatch(/pas affiché.*replaceBranding/i)
  })

  it('says where it shows when the plugin replaces logo and icon', () => {
    expect(describeField('logoUrl', { replaceBranding: true }).en).toMatch(/logo.*and icon/i)
    expect(describeField('logoUrl', { replaceBranding: true }).en).not.toMatch(/not displayed/i)
  })

  it('names the part the project kept for itself', () => {
    const description = describeField('logoUrl', { replaceBranding: true }, { Logo: '@/Logo' })

    expect(description.en).toMatch(/icon.*your project declares its own logo/i)
  })

  it('promises nothing it cannot know under manual registration', () => {
    expect(describeField('logoUrl', { skipComponentInjection: true }).en).toMatch(
      /only where .* registered/i,
    )
  })

  it('mentions the brand name as a logo only when the plugin draws the logo', () => {
    expect(describeField('brandName', {}).en).not.toMatch(/logo/i)
    expect(describeField('brandName', { replaceBranding: true }).en).toMatch(/logo/i)
  })

  it('says the login logo replaces the admin logo', () => {
    expect(describeField('loginLogoUrl', {}).en).toMatch(/in place of the admin logo/i)
  })
})

// ─── Contrast ───────────────────────────────────────────────────────────────

const PRESETS: Exclude<ThemePreset, 'custom'>[] = [
  'blue-professional',
  'dark-minimal',
  'green-nature',
  'purple-creative',
]

/** The surfaces buttons and focused controls sit on, read from Payload's own stylesheet. */
const payloadCSS = readFileSync(
  join(dirname(createRequire(import.meta.url).resolve('@payloadcms/next/css')), 'styles.css'),
  'utf-8',
)
function surface(step: number): string {
  const [, r, g, b] = new RegExp(`--color-base-${step}: rgb\\((\\d+), (\\d+), (\\d+)\\)`).exec(
    payloadCSS,
  )!
  return `#${[r, g, b].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`
}
// elevation-0 and -50: base-0 / base-50 in light mode, base-900 / base-850 in dark.
const SURFACES = { light: [surface(0), surface(50)], dark: [surface(900), surface(850)] }

const ratio = (a: string, b: string) => contrastRatio(relativeLuminance(a)!, relativeLuminance(b)!)

function value(css: string, selector: string, property: string): string {
  const start = css.split('\n\n').find((block) => block.startsWith(`${selector} {`))
  const match = start && new RegExp(`\\s${property}: ([^;\\n]+)`).exec(start)
  if (!match) throw new Error(`no ${property} for ${selector}`)
  return match[1]!.replace(/^1px solid /, '')
}

const SECONDARY = '.btn--style-secondary:not(.btn--disabled):not(:where(.api-key__revoke-button))'
const DARK = '[data-theme="dark"] '

describe.each(PRESETS)('preset %s', (preset) => {
  const colors = getPresetColors(preset)!
  const css = generateThemeCSS(colors)

  it('keeps the sidebar "Thème" link readable (4.5:1)', () => {
    const link = ThemeNavLink({}) as React.ReactElement<{ style: React.CSSProperties }>
    // It takes the color of the sidebar around it.
    expect(link.props.style.color).toBe('inherit')

    const text = value(css, '.nav,\n.nav .nav__scroll', 'color')
    expect(ratio(text, colors.sidebarColor)).toBeGreaterThanOrEqual(4.5)
  })

  it.each([
    ['light', ''],
    ['dark', DARK],
  ] as const)('keeps secondary buttons readable in %s mode (4.5:1)', (mode, prefix) => {
    for (const property of ['--color', '--hover-color', '--btn-border', '--hover-btn-border']) {
      for (const background of SURFACES[mode]) {
        const color = value(css, `${prefix}${SECONDARY}`, property)
        expect(ratio(color, background)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it.each([
    ['light', ''],
    ['dark', DARK],
  ] as const)('keeps the focus outline visible in %s mode (3:1)', (mode, prefix) => {
    const color = value(css, `${prefix}:focus-visible`, 'outline-color')
    for (const background of SURFACES[mode]) {
      expect(ratio(color, background)).toBeGreaterThanOrEqual(3)
    }
  })

  it('keeps the focus outline visible inside the sidebar (3:1)', () => {
    const color = value(css, '.nav :focus-visible', 'outline-color')

    expect(ratio(color, colors.sidebarColor)).toBeGreaterThanOrEqual(3)
    // Declared after the dark-mode outline, which has the same specificity.
    expect(css.indexOf('.nav :focus-visible')).toBeGreaterThan(css.indexOf(`${DARK}:focus-visible`))
  })
})

describe('a color that already contrasts is left as chosen', () => {
  it('does not shift it', () => {
    const css = generateThemeCSS({ primaryColor: '#1D4ED8', accentColor: '#1D4ED8' })

    expect(value(css, SECONDARY, '--color')).toBe('#1D4ED8')
    expect(value(css, ':focus-visible', 'outline-color')).toBe('#1D4ED8')
    expect(readableTextColor('#1D4ED8')).toBe('#FFFFFF')
  })
})

describe('dark mode with only a sidebar color of its own', () => {
  it('computes the sidebar focus outline against that color', async () => {
    await render(ThemeInjectorClient, {
      preset: 'custom',
      accentColor: '#1D4ED8',
      sidebarColor: '#FFFFFF',
      darkMode: { sidebarColor: '#111111' },
    })
    const css = document.getElementById('admin-theme-variables')!.textContent!
    const color = value(css, `${DARK}.nav :focus-visible`, 'outline-color')

    expect(ratio(color, '#111111')).toBeGreaterThanOrEqual(3)
  })
})

describe('colors written for dark mode only', () => {
  it('are shaded against the dark surfaces', () => {
    const css = generateThemeCSS({ primaryColor: '#1D4ED8', accentColor: '#1D4ED8' }, { scope: '[data-theme="dark"]' })

    for (const background of SURFACES.dark) {
      expect(ratio(value(css, `${DARK}${SECONDARY}`, '--color'), background)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(value(css, `${DARK}:focus-visible`, 'outline-color'), background)).toBeGreaterThanOrEqual(3)
    }
  })

  // `generateThemeCSS` is public: a caller may hand it a named color.
  it.each(['tomato', 'blue'])('pass "%s", which is not hex, through untouched', (color) => {
    const css = generateThemeCSS({ accentColor: color })

    expect(value(css, ':focus-visible', 'outline-color')).toBe(color)
    expect(value(css, `${DARK}:focus-visible`, 'outline-color')).toBe(color)
  })
})

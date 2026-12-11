# @consilioweb/payload-admin-theme

> Payload CMS 3 plugin that restyles the admin panel — colors, branding, logo, login page and custom CSS — from a global edited in the admin UI.

[![npm](https://img.shields.io/npm/v/@consilioweb/payload-admin-theme.svg)](https://www.npmjs.com/package/@consilioweb/payload-admin-theme)
[![license](https://img.shields.io/npm/l/@consilioweb/payload-admin-theme.svg)](./LICENSE)
[![Payload](https://img.shields.io/badge/Payload-3.x-000000.svg)](https://payloadcms.com)

> [!IMPORTANT]
> **Use Next.js 16.** The `@payloadcms/next` and `@payloadcms/ui` releases this plugin accepts do not
> support Next.js 15.5, and Next.js 15 stops receiving security releases on 31 January 2027
> ([support policy](https://nextjs.org/support-policy)).
>
> **Turbopack:** `next build` succeeded with Next.js 16.5.1 and Payload 3.90.0 and 3.95.0, with no
> workaround. A [Payload issue](https://github.com/payloadcms/payload/issues/15429) about production
> builds under Next.js 16 + Turbopack is still open upstream; if you hit it
> (`createContext is not a function`), add `export const dynamic = 'force-dynamic'` to
> `src/app/(payload)/admin/[[...segments]]/page.tsx` and list
> `@consilioweb/payload-admin-theme` in `transpilePackages` in `next.config.ts`.

## About

Payload 3 offers no supported way to recolor the admin panel short of writing SCSS and rebuilding.
This plugin adds an `admin-theme` global whose fields — colors, border radius, logo, favicon, login
copy, custom CSS — are applied with no rebuild: colors, radius and custom CSS are compiled into a
single `<style>` element injected on the pages of the panel once you are logged in, not on the login
page, which gets its own title, subtitle and logo. The generated rules target selectors that `@payloadcms/ui` / `@payloadcms/next` 3.90 to 3.95 actually
ship, and writing the global is admin-only by default, because custom CSS is a developer-level
capability rather than a sandbox.

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Configuration](#configuration)
- [Theme Presets](#theme-presets)
- [The `admin-theme` Global](#the-admin-theme-global)
- [Custom CSS](#custom-css)
- [What Gets Repainted](#what-gets-repainted)
- [Package Exports](#package-exports)
- [Manual Registration](#manual-registration)
- [Server-Side CSS Endpoint](#server-side-css-endpoint)
- [Database and updates](#database-and-updates)
- [Requirements](#requirements)
- [Upgrading from 0.6.x](#upgrading-from-06x)
- [Upgrading from 0.3.x](#upgrading-from-03x)
- [Upgrading from 0.2.x](#upgrading-from-02x)
- [Uninstall](#uninstall)
- [Support](#support)
- [License](#license)

## Features

- **Colors** — primary, accent and sidebar colors, with a built-in color picker field
- **Dark mode** — three optional colors emitted under `[data-theme="dark"]`
- **4 presets** — Blue Professional, Dark Minimal, Green Nature, Purple Creative
- **Readable colors** — primary button labels and sidebar text are the better of black/white by WCAG relative luminance; secondary buttons and focus outlines take a shade of your color that reaches 4.5:1 and 3:1, in light and dark mode
- **Branding** — brand name, logo and favicon; optionally hides Payload's own logo and the `- Payload` title suffix
- **Login page** — title, subtitle and logo rendered above the login form
- **Custom CSS** — extra rules written from the admin panel, filtered by a blocklist
- **Nav link** — a sidebar link to the theme global (label hardcoded as `Thème`)
- **Single fetch** — one request per global slug and per read scope, shared by every component through a module-level cache (Turbopack-safe), made again when the global is saved
- **Validation** — hex format on every color field, URL scheme on the logo/favicon/login-logo fields, blocklist on custom CSS

## Installation

```bash
pnpm add @consilioweb/payload-admin-theme
# or
npm install @consilioweb/payload-admin-theme
```

All four peer dependencies are required (none is optional since 0.3.0); a Payload 3 project already
has them:

```bash
pnpm add payload@^3.90.0 @payloadcms/ui@^3.90.0 react@^19.0.1 react-dom@^19.0.1
```

3.90.0 is a hard floor, not a preference: earlier Payload 3 releases are covered by published
security advisories, several of them critical. A floor does not replace updates — keep Payload on its
latest release and watch `pnpm audit`. See [Requirements](#requirements).

## Quick Start

```ts
import { buildConfig } from 'payload'
import { adminThemePlugin } from '@consilioweb/payload-admin-theme'

export default buildConfig({
  plugins: [
    adminThemePlugin({
      brandName: 'My Company',
      primaryColor: '#3B82F6',
      accentColor: '#10B981',
    }),
  ],
})
```

Then regenerate the import map, so that Payload knows the plugin's components — a production build
made with an outdated one lacks them:

```bash
pnpm payload generate:importmap
```

The plugin adds an **Admin Theme** global (group **Settings**) where every setting can then be edited.
Saving applies the theme in that tab at once; other tabs and other users get it on their next page
load. The colors passed above are the *default values* of that global's fields — once the global has
been saved, the stored values are what gets applied.

### Who can save the theme

By default only a user whose `role` is `'admin'`, or whose `roles` contains it, may save the global.
**A users collection with neither a `role` nor a `roles` field — the case of a blank Payload project —
means nobody can save it.** Either add such a field (and restrict who may write it, or users could
promote themselves), or name who may:

```ts
adminThemePlugin({
  access: {
    // 'users' is your `config.admin.user` collection; use the address of an account that exists.
    update: ({ req }) =>
      req.user?.collection === 'users' && req.user.email === 'owner@example.com',
  },
})
```

The plugin builds its own URLs from your config: `routes.api`, `routes.admin` and the Next.js
`basePath` (which `withPayload` passes on) need no extra option. If you mount `ThemeNavLink` yourself,
register it as a component entry, as in [Manual Registration](#manual-registration): it reads
`routes.admin` from the `payload` prop Payload hands to server components.

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | `boolean` | `true` | `false` registers no component and changes nothing else in the admin. The global stays declared, so its table and content are not proposed for deletion by your next migration |
| `globalSlug` | `string` | `'admin-theme'` | Slug of the global the plugin creates and every component reads |
| `brandName` | `string` | `''` | Default value of the global's Brand Name field; also used for the title suffix when `hidePayloadBranding` is set |
| `primaryColor` | `string` | `'#3B82F6'` | Default value of the Primary Color field |
| `accentColor` | `string` | `'#10B981'` | Default value of the Accent Color field |
| `sidebarColor` | `string` | `''` | Default value of the Sidebar Color field |
| `borderRadius` | `number` | `8` | Default value of the Border Radius field (0–50) |
| `faviconUrl` | `string` | `''` | Default value of the Favicon URL field; also the legacy trigger for `replaceBranding` |
| `customCSS` | `string` | `''` | Default value of the Custom CSS field |
| `hidePayloadBranding` | `boolean` | `false` | Default value of the checkbox; as a plugin option it also sets `admin.meta.titleSuffix` (to `- <brandName>`, or `''`), never overwriting one the host already set |
| `addNavLink` | `boolean` | `true` | Append the nav link to `afterNavLinks`. Its label is hardcoded in French (`Thème`); override `navLinkPath` to change it |
| `replaceBranding` | `boolean` | `true` when `faviconUrl` is set | Assign `admin.components.graphics.Logo` / `.Icon` to the components that read `logoUrl` from the global. Graphics already declared by the host are never overwritten |
| `skipComponentInjection` | `boolean` | `false` | Create the global only — no `afterNavLinks`, no nav link, no `beforeLogin`, no `graphics`. See [Manual Registration](#manual-registration) |
| `colorPickerComponent` | `string \| false` | `'@consilioweb/payload-admin-theme/client#ColorPickerField'` | Custom Field component for the color fields; `false` leaves them as plain text inputs |
| `access` | `{ read?, update? }` | read: everyone, update: admin-only | Document-level access control for the global. Each is `(args: { req }) => boolean \| Promise<boolean>`. `update` replaces the `admin` role check only: it is never called for someone who cannot open the admin panel. The field-level `read` guard described in [The `admin-theme` Global](#the-admin-theme-global) applies on top of `read` and is not overridable |
| `themeInjectorPath` | `string` | `'@consilioweb/payload-admin-theme/rsc#ThemeInjector'` | Override the RSC marker component path (needed with `link:` packages) |
| `themeInjectorClientPath` | `string` | `'@consilioweb/payload-admin-theme/client#ThemeInjectorClient'` | Override the client injector path (needed with `link:` packages) |
| `loginBrandingPath` | `string` | `'@consilioweb/payload-admin-theme/rsc#LoginBranding'` | Override the login branding component path (needed with `link:` packages) |
| `navLinkPath` | `string` | `'@consilioweb/payload-admin-theme/rsc#ThemeNavLink'` | Override the nav link component path (needed with `link:` packages) |

There is no `presets` option: the four presets are always available and are picked from the **Theme
Preset** select in the admin UI.

### Dark mode

The global carries a **Dark Mode Overrides** group with its own primary, accent and sidebar colors.
When at least one of them is filled in, the same rules are emitted a second time prefixed with
`[data-theme="dark"]`. Border radius is not part of that block — it is written once on `:root` and
applies to both themes. Dark mode colors are edited in the admin UI only; there is no plugin option
for them.

## Theme Presets

Four built-in presets, applied with one click from the **Theme Preset** select:

| Preset | Primary | Accent | Sidebar |
|--------|---------|--------|---------|
| Blue Professional | `#2563EB` | `#0EA5E9` | `#1E293B` |
| Dark Minimal | `#A855F7` | `#EC4899` | `#0F0F0F` |
| Green Nature | `#16A34A` | `#84CC16` | `#1A2E1A` |
| Purple Creative | `#8B5CF6` | `#F59E0B` | `#1E1B3A` |

Selecting anything other than **Custom** makes the preset colors win over the three individual color
fields. That resolution lives in the client injector and covers the light-mode trio only: the **Dark
Mode Overrides** are always read from their own fields, and `generateThemeCSS()` performs none of it
— it expects colors that are already resolved (see
[Server-Side CSS Endpoint](#server-side-css-endpoint)). `getPresetColors(preset)` is exported from the
package root and returns a copy of those values, or `null` for `'custom'` and unknown presets.

## The `admin-theme` Global

| Slug | Role | Read | Update |
|------|------|------|--------|
| `admin-theme` (`globalSlug`) | Holds every theme value; label **Admin Theme**, group **Settings** | Everyone, by default — but most **fields** are restricted, see below | Logged-in users of the admin panel's own collection holding an `admin` role — exact rule below |

The default `update` rule accepts a logged-in user whose `role` is exactly `'admin'`, or whose
`roles` is exactly `'admin'` (string field) or contains `'admin'` (array field) — and, when the config
exposes `admin.user`, who belongs to that collection. A user collection carrying neither a `role` nor
a `roles` field never satisfies it: pass your own `access.update` there, or nobody will be able to
save the global.

Both rules can be changed through the `access` option, within one limit for `update`: whatever you
pass, the user must first be able to open the admin panel — belong to `config.admin.user` and, when
that collection declares `access.admin`, be let in by it. Your function replaces the role check, not
that gate: anonymous requests and accounts of other auth collections cannot write the global.

**Scope: one Payload instance, one look.** `admin-theme` is a Payload *global* — a single row, read
by every admin session of the instance. There is no per-tenant, per-site or per-user variant, and
the plugin is **not compatible with `@payloadcms/plugin-multi-tenant`**: tenants sharing one Payload
instance share one theme, and the last administrator to save the global repaints the panel for all
of them. Run one Payload instance per brand if they need different branding.

### Which fields an anonymous request gets back

The document is readable without a session because `AdminBranding` / `AdminIcon`
(`admin.components.graphics`) fetch `/api/globals/<slug>` from the browser **while the login page is
displayed**. Only what that unauthenticated render needs is left in the anonymous response:

| Readable by anyone | Readable by admin-panel users only |
|---|---|
| `brandName`, `logoUrl` — the login-page logo | `preset`, `primaryColor`, `accentColor`, `sidebarColor`, `borderRadius`, `faviconUrl`, `darkMode`, `hidePayloadBranding`, **`customCSS`** |
| `loginTitle`, `loginSubtitle`, `loginLogoUrl` — already printed above the login form | |

The restricted column carries a field-level `access.read` that accepts a logged-in user **belonging
to the collection Payload uses for the admin panel** (`config.admin.user`) — not merely any
authenticated user, since a host may run other auth collections (front-office customers, support
agents) that have no business reading the admin's stylesheet. No role is required: an editor still
gets their admin themed, and anyone who can `update` the global can read every field it writes back.
When the config declares no `admin.user`, any authenticated user passes.

`customCSS` is the reason this matters: it is a developer-written stylesheet, and it routinely names
internal collection slugs, unreleased `data-*` hooks or staging URLs in its comments.

The field guard is not removed by passing your own `access.read`: that option widens or narrows the
**document** rule, the per-field rule always applies on top of it. Server-side readers are
unaffected — `payload.findGlobal()` from the local API runs with `overrideAccess: true` and still
sees the whole document, which is how `LoginBranding` renders.

That last point is the one to keep in mind if you build your own route on top of the global: the
field guard protects `/api/globals/<slug>`, not a route of yours that re-publishes what the local
API handed it. See [Server-Side CSS Endpoint](#server-side-css-endpoint), whose example gates the
route on a session for exactly that reason.

The guard accepts a user who could actually open the panel, not merely one stored in the right
collection: when the admin collection declares an `access.admin` function — the usual way to run one
`users` collection for both the public site and the admin — that function is evaluated too, so a
front-office account it turns away is turned away here as well. The default `update` rule applies the
same two layers on top of its role check.

| Field | Type | Effect |
|-------|------|--------|
| `preset` | select | `custom` (default) or one of the four presets; a preset overrides the three color fields |
| `brandName` | text | Prepended to `document.title`; rendered as text when `logoUrl` is empty and the plugin owns the admin graphics |
| `primaryColor` | text (hex) | Primary and secondary buttons (secondary ones in a readable shade of it) |
| `accentColor` | text (hex) | Active nav marker and focus outlines (outlines in a visible shade of it) |
| `sidebarColor` | text (hex) | Sidebar background, text and hover state |
| `borderRadius` | number (0–50) | `--style-radius-s/m/l` |
| `logoUrl` | text (URL) | Admin logo and icon, when the plugin owns `admin.components.graphics` (see `replaceBranding`; the field's description says whether it does). Left empty, the logo falls back to `brandName` as text and the icon to its initial; with no name either, both show a neutral mark |
| `faviconUrl` | text (URL) | `href` of every `link[rel="icon"]` |
| `loginTitle`, `loginSubtitle`, `loginLogoUrl` | text (collapsible **Login Page**) | Rendered above the login form; `loginLogoUrl` takes the place of the admin logo. Nothing is added when all three are empty |
| `darkMode.primaryColor`, `.accentColor`, `.sidebarColor` | group **Dark Mode Overrides** | Same rules, scoped to `[data-theme="dark"]` |
| `hidePayloadBranding` | checkbox | Removes Payload's logo from the login page and turns its header icon (the home link) into a plain dot |
| `customCSS` | textarea | Appended verbatim to the injected stylesheet |

URL fields only accept a value starting with `/`, `https://` or `data:image/`. Color fields only
accept `#RGB` or `#RRGGBB`.

The theme is fetched once per full page load and kept in a module-level cache, so navigating inside
the admin reuses it and keeps the stylesheet in place. Saving the global from the admin reads it again
and applies it at once in that tab; other tabs and other users get it on their next page load. When that request fails — network error, or a `read` rule that denies the logged-in user —
nothing is applied and the browser console carries `[admin-theme] Failed to fetch theme data:`; the
failed request is dropped from the cache, so the next component mount retries it.
The stylesheet is not removed on logout: it stays until the page is next loaded.

That cache is keyed by slug **and by read scope**, because the login page and the themed admin do
not get the same document back from the same URL. `AdminBranding` / `AdminIcon` ask for the
`branding` scope and are answered without a session — the field guard above strips the rest.
`ThemeInjectorClient` asks for the `full` scope from inside the admin. Payload's login is a
client-side navigation, so nothing reloads the JS module graph: with a single slot, the stripped
anonymous document read on the login page would have been handed straight to the injector and the
admin would have stayed unthemed until a manual refresh. A `full` payload that comes back stripped
anyway is returned to its caller but never memoised, so the next mount re-reads it.

## Custom CSS

The **Custom CSS** textarea is injected verbatim into the `<style>` element the plugin adds to the
pages of the panel once logged in — not the login page. Treat it as a developer-level capability, not as a sandbox:

- writing it requires the `update` access of the global, which is **admin-only by default** — see
  [The `admin-theme` Global](#the-admin-theme-global) for exactly what that rule accepts;
- a blocklist rejects the constructs that fetch remote resources or execute code — `@import`,
  `url()`, `image-set()`, `expression()`, `javascript:`, `-moz-binding`, the `behavior` property
  (`scroll-behavior` and `overscroll-behavior` are fine), `</style`, `<script`;
- that list is matched after `\`-escape sequences have been resolved (`@\69 mport` and `u\72 l(…)`
  are caught too), on the value both as written and with comments removed: a listed construct is
  refused even inside a comment or a string, so word your comments accordingly;
- it does **not** stop everything CSS can do. A full-page `position: fixed` overlay is valid CSS and
  is accepted. Only give the `admin` role to people you would give a deploy key to.

Replace the role check with your own rule through the `access` option if that is not the trade-off
you want. Name the collection along with the identity: another auth collection can hold an account
with the same email address.

```ts
adminThemePlugin({
  access: {
    // 'users' stands for your `config.admin.user` collection.
    update: ({ req }) =>
      req.user?.collection === 'users' && req.user.email === 'owner@example.com',
  },
})
```

## What Gets Repainted

The plugin writes a single `<style id="admin-theme-variables">` element into `<head>` on the pages of
the panel once logged in. It is not on the login page when that page is loaded: only the login
settings, the logo and "Hide Payload Branding" act there. Every selector below exists in what
`@payloadcms/ui` / `@payloadcms/next` 3.90 to 3.95 ship: in the admin stylesheet, except the two
`.graphic-*` classes, which are only set in the markup of Payload's logo and icon.

| Setting | Target | Declarations |
|---------|--------|--------------|
| `primaryColor` | `.btn--style-primary:not(.btn--disabled)` * | `--bg-color`, `--hover-bg` (12% darker), `--color`, `--hover-color` |
| `primaryColor` | `.btn--style-secondary:not(.btn--disabled)` * | `--color`, `--btn-border`, `--hover-color`, `--hover-btn-border` |
| `accentColor` | `.nav__link-indicator` | `background-color` |
| `accentColor` | `:focus-visible`, `.nav :focus-visible` | `outline-color`, shaded to 3:1 against each background |
| `sidebarColor` | `.nav`, `.nav .nav__scroll` | `background-color` plus a contrast-picked `color` |
| `sidebarColor` | `.nav .nav-group__toggle` | `color: inherit`, `opacity: 0.65` |
| `sidebarColor` | `.nav .nav__link:hover`, `.nav .nav-group__toggle:hover` | `background-color` 10% lighter, `opacity: 1` |
| `borderRadius` | `:root` | `--style-radius-s`, `-m` (+2px), `-l` (+4px) |
| `hidePayloadBranding` | `.graphic-logo`, `.graphic-icon` | logo hidden (login page included); icon drawn as a dot |
| `customCSS` | — | appended verbatim to the same stylesheet |
| `faviconUrl` | — | sets `href` on every `link[rel~="icon"]`, again after each navigation |
| `brandName` | — | prepends `<brandName> — ` to `document.title`, again after each navigation |

\* Both also skip `.api-key__revoke-button`, which Payload paints red.

The button rules are scoped with `:not(.btn--disabled)` on purpose. Payload encodes the disabled state
through the same local custom properties, inside `@layer payload-default`; this stylesheet is
unlayered, and an unlayered declaration wins over a layered one regardless of specificity. Without the
`:not()`, disabled Save/Create/Publish buttons would keep the brand color and an active-looking hover.

The primary color drives the button's own local custom properties rather than `--theme-elevation-800`:
Payload aliases that variable to `--theme-text`, so writing it would recolor every piece of body text
in the admin.

## Package Exports

| Subpath | Exposes | Environment |
|---------|---------|-------------|
| `@consilioweb/payload-admin-theme` | `adminThemePlugin`, `createAdminThemeGlobal`, `generateThemeCSS`, `generateCSSVariables`, `getPresetColors`, and the `AdminThemePluginConfig` / `AdminThemeData` / `ThemePreset` / `DarkModeColors` / `ThemeValues` / `ThemeCSSOptions` types | Server, ESM + CJS |
| `@consilioweb/payload-admin-theme/client` | `ThemeInjectorClient`, `AdminBranding`, `AdminIcon`, `ColorPickerField` | Client components (`"use client"`), ESM only |
| `@consilioweb/payload-admin-theme/rsc` | `ThemeInjector`, `ThemeNavLink`, `LoginBranding` | React Server Components, ESM only |

## Manual Registration

`skipComponentInjection: true` creates the global and nothing else — useful when webpack RSC module
resolution fails on symlinked (`link:`) packages. Register what you need yourself, passing the slug
through `clientProps`:

```ts
admin: {
  components: {
    afterNavLinks: [
      {
        path: '@consilioweb/payload-admin-theme/client#ThemeInjectorClient',
        clientProps: { globalSlug: 'admin-theme' },
      },
      {
        path: '@consilioweb/payload-admin-theme/rsc#ThemeNavLink',
        clientProps: { globalSlug: 'admin-theme' },
      },
    ],
    beforeLogin: [
      {
        path: '@consilioweb/payload-admin-theme/rsc#LoginBranding',
        clientProps: { globalSlug: 'admin-theme' },
      },
    ],
    graphics: {
      Logo: {
        path: '@consilioweb/payload-admin-theme/client#AdminBranding',
        clientProps: { globalSlug: 'admin-theme' },
      },
      Icon: {
        path: '@consilioweb/payload-admin-theme/client#AdminIcon',
        clientProps: { globalSlug: 'admin-theme' },
      },
    },
  },
}
```

`ThemeInjectorClient` is the component that writes the stylesheet; the RSC `ThemeInjector` only renders
a hidden `[data-admin-theme-slug]` marker, which the client component reads as a fallback when it is
mounted without `clientProps`. With a `link:` install, point the `*Path` options at local re-exports
instead of using `skipComponentInjection`.

## Server-Side CSS Endpoint

The plugin registers no endpoint of its own. When client-side injection is not an option, rebuild the
stylesheet from your own route. `generateThemeCSS()` only emits the color and radius rules for the
values it is handed: it resolves no preset, and the `customCSS` and `hidePayloadBranding` parts of the
injected stylesheet are yours to append.

**Gate the route on an admin-panel session — not merely on a session.** It reads the global through
the *local* API, and `payload.findGlobal()` runs with `overrideAccess: true`: the field-level guard
described in [Which fields an anonymous request gets back](#which-fields-an-anonymous-request-gets-back)
does **not** apply there. An ungated route republishes `customCSS` and every restricted value to
`curl /api/admin-theme-css`, which undoes that guard on your install.

An `if (!user)` gate is not enough, and that is the whole point of the check below. Payload issues one
`payload-token` cookie for *every* auth collection and resolves it without filtering on one, so a
front-office `customers` account — or a `users` account your `access.admin` turns away — reaches the
handler with a perfectly valid, non-null `user`. Match the plugin's own guard instead:
`permissions.canAccessAdmin`, which `payload.auth()` already computed.

```ts
// src/app/api/admin-theme-css/route.ts
import { headers as nextHeaders } from 'next/headers'
import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { generateThemeCSS, getPresetColors } from '@consilioweb/payload-admin-theme'

const CSS_HEADERS = { 'Content-Type': 'text/css; charset=utf-8' }

export async function GET() {
  const payload = await getPayload({ config })

  // The local API below bypasses access control (`overrideAccess: true`), so this
  // route — and nothing else — decides who gets the stylesheet. Without the check,
  // customCSS is public.
  //
  // `!user` is NOT the check to make. One `payload-token` cookie is shared by every
  // auth collection, so a front-office `customers` account is a non-null `user` here
  // and would walk straight through. `canAccessAdmin` is the rule the plugin's own
  // field guard applies: the caller belongs to `config.admin.user` AND that
  // collection's `access.admin`, when declared, lets them in. Payload deletes the
  // key when it is false, so test it for truthiness — never `=== false`.
  const { permissions } = await payload.auth({ headers: await nextHeaders() })
  if (!permissions?.canAccessAdmin) {
    return new NextResponse('/* unauthorized */', { status: 401, headers: CSS_HEADERS })
  }

  // Written out because Payload 4 turns the default off.
  const theme = await payload.findGlobal({ slug: 'admin-theme', overrideAccess: true })

  // The client injector resolves the preset before generating anything — do the same,
  // or a saved preset is ignored and the individual color fields win.
  const preset = getPresetColors(theme.preset)
  const light = preset ? { ...preset, borderRadius: theme.borderRadius } : theme

  const css = [
    generateThemeCSS(light),
    generateThemeCSS(theme.darkMode ?? {}, { scope: '[data-theme="dark"]' }),
    theme.customCSS,
    theme.hidePayloadBranding
      ? '.graphic-logo { display: none !important; }\n' +
        '.graphic-icon { background-color: currentColor; border-radius: 50%; }\n' +
        '.graphic-icon path { display: none !important; }'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  return new NextResponse(css || '/* no theme */', { headers: CSS_HEADERS })
}
```

Then import it from your `custom.scss`:

```scss
@import url('/api/admin-theme-css');
```

That `@import` is a same-origin request from an admin page, so the `payload-token` cookie travels with
it and a logged-in admin still receives the sheet; anonymous callers, users of another auth collection
and accounts refused by `access.admin` all get the same 401. The login page keeps its own branding, which
does not go through this route: `LoginBranding` reads the global on the server, and `AdminBranding`
fetches the two public fields it needs from the browser.

If you would rather keep the route public, do not drop the check: also destructure `user` from
`payload.auth()` and replace the read with
`payload.findGlobal({ slug: 'admin-theme', overrideAccess: false, user })`. The field guard then
applies to the endpoint too, and a response for anyone outside the admin panel — anonymous or not —
simply comes back without `customCSS`, the colors, the radius and the dark-mode overrides.

`generateThemeCSS(values, options?)` returns a full stylesheet — custom properties *and* element
rules — for the values it is handed. `generateCSSVariables(values)` is its light-mode-only alias, kept
for compatibility. The favicon and the `document.title` prefix stay out of reach: they are DOM writes
performed by the client injector, not CSS a stylesheet can carry.

## Database and updates

- This plugin adds a global to your Payload config. It does not own the schema — your app does. It
  adds nothing to your own collections: `admin-theme` is the only table it is responsible for.
- **Payload does not let a plugin ship migrations.** `payload migrate` reads a single directory, and
  it resolves it in the host app, never in a dependency (`payload/dist/database/migrations/readMigrationFiles.js`,
  `findMigrationDir.js`). A migration file published inside an npm package is dead code.
- **In development**, `push` syncs the schema for you — there is nothing to run.
- **In production**, run `payload migrate:create` then `payload migrate`. Never `push`: it is skipped
  as soon as `NODE_ENV=production`, and mixing it with migrations raises a data-loss warning
  (`@payloadcms/drizzle/dist/migrate.js`).
- Every release of this plugin states in its own `Upgrading` section whether it changes the schema.
  None has since 0.3.0 — and that is checkable rather than asserted: `pnpm schema:diff` extracts the
  schema-bearing literals (`name`, `slug`, `type`, `relationTo`, `unique`, `index`, `required`,
  `hasMany`, `virtual`) declared under `src/globals` at each tag and set-diffs consecutive ones. It
  exits non-zero the day one of them moves. `access`, `hooks` and `validate` are excluded on
  purpose: Payload stores none of them, so changing them owes you no migration.

## Requirements

| Package | Range | Notes |
|---------|-------|-------|
| `payload` | `^3.90.0` | Required peer. Earlier releases are covered by published security advisories. Type-checked and tested against 3.90.0 and 3.95.0 |
| `@payloadcms/ui` | `^3.90.0` | Required peer — the color picker field imports `useField` from it. Kept in lockstep with `payload`, which is how Payload ships them |
| `react`, `react-dom` | `^19.0.1` | Required peers; React 18 is not supported. Recent `@payloadcms/ui` releases ask for a later patch (3.95: `~19.0.9`, `~19.1.10`, `~19.2.9` or `^19.3.1`) |
| Node | `>=22` | The CI runs 22 and 24. Payload may ask for more: 3.94 and later need `^22.23.5`, `^24.22.3` or `>=26.13.1` |
| Next.js | not a peer | The plugin never imports `next`; use 16, in a version your `@payloadcms/next` accepts |

## Upgrading from 0.6.x

**No schema change** for an install running the plugin: checked with `payload migrate:create` on a
migrated SQLite database, which finds nothing to do.

**If you run with `enabled: false`**, the global is now declared anyway. A database that already has
its table needs nothing (and the table is no longer proposed for deletion). If it never had one, your
next `payload migrate:create` adds it: apply that migration before opening the admin. A global of your
own using the same slug would now clash — pass another `globalSlug`.

**Breaking:** a custom `access.update` is now called only for users who can open the admin panel. If
yours let anyone else write the global — a service account in another auth collection, for instance —
that request is now refused: give the caller an account in `config.admin.user`. Server code using the
local API with `overrideAccess: true` is unaffected.

**Breaking:** `payload` and `@payloadcms/ui` must be 3.90.0 or later, and Node 22 or later. Update
them before this plugin.

Custom CSS validation also changed: see [Custom CSS](#custom-css) before your next save.

## Upgrading from 0.3.x

**No schema change.** The set of `name` / `type` / `slug` literals declared in
`src/globals/AdminTheme.ts` is identical between `v0.3.0` and this release: no field added, removed
or retyped. Re-check it yourself with `pnpm schema:diff v0.3.0 HEAD` — see
[Database and updates](#database-and-updates).

What did change is who may **read** what. 0.4.0 put a field-level `access.read` on everything except
`brandName`, `logoUrl` and the three login-page fields, so `GET /api/globals/admin-theme` without a
session now comes back without `customCSS`, the colors, the border radius, the favicon URL, the
preset, the dark-mode overrides and `hidePayloadBranding`. See
[Which fields an anonymous request gets back](#which-fields-an-anonymous-request-gets-back).

The one observable consequence: **any external consumer of `/api/globals/<slug>` must now
authenticate** as a user of the admin panel's own collection. A public page or a build script that
read the theme colors anonymously will silently get a document with those keys missing — check for
`undefined`, and give the request a session (or read the global server-side through
`payload.findGlobal()`, which runs with `overrideAccess: true` and is unaffected).

## Upgrading from 0.2.x

0.3.0 is a behavioural break — see [CHANGELOG.md](./CHANGELOG.md) for the full list. The short version:

- **The theme now applies.** `ThemeInjectorClient` — the component that writes the stylesheet, the
  favicon and the document title — was registered by no code path up to 0.2.2, so those parts of the
  global were inert. One exception: with `faviconUrl` set, 0.2.x already registered the branding
  graphics, so `logoUrl` (or `brandName` as text) was showing in the nav. Review the global before
  deploying.
- **Colors hit different targets.** `primaryColor` no longer writes `--theme-success-*` or
  `--theme-text-link`, `accentColor` no longer writes `--theme-warning-*`, `sidebarColor` no longer
  writes `--nav-color`. The last two never existed in Payload 3; the success/warning ones did, which
  is why "Primary Color" used to recolor success banners.
- **`generateCSSVariables()` returns a full stylesheet**, not a single `:root { … }` block.
- **Peers and engines narrowed** — React 19 only, `@payloadcms/next` / `@payloadcms/translations` /
  `next` dropped from the peers, Node `^18.20.2 || >=20.9.0`.
- **`update` access is stricter** — an exact `'admin'` on the string form of `role` / `roles`,
  membership for the array form, and the user must belong to the admin panel's collection. The
  previous substring match accepted `admin-readonly` or `non-admin`.
- **`skipComponentInjection: true` now also skips the nav link**, and a `graphics.Logo` / `.Icon`
  declared by the host is no longer overwritten.

## Uninstall

1. Remove the plugin from your `payload.config.ts`
2. Uninstall the package:

```bash
pnpm remove @consilioweb/payload-admin-theme
```

3. Regenerate the importmap:

```bash
pnpm generate:importmap
```

Step 3 is not optional: the import map still lists `@consilioweb/payload-admin-theme/client#…` and
`/rsc#…` entries, and Payload fails to build an admin panel whose import map points at a package
that is no longer installed.

### Data cleanup (optional)

The `admin-theme` global stays in your database after uninstall. It is one row and it harms nothing.

**SQLite and PostgreSQL, with migrations** (the usual case): once the plugin is out of your config,
let Payload write the removal and apply it, so that your migration history and your database agree:

```bash
pnpm payload migrate:create remove-admin-theme   # check that it only drops admin_theme
pnpm payload migrate
```

**Do not drop the table by hand in such a project**: the next generated migration would still drop it,
and would then fail on a table that no longer exists.

The statements below are only for a database kept up to date without migrations (`push`), and for
MongoDB, which has no table to migrate.

**SQLite:**
```sql
DROP TABLE IF EXISTS admin_theme;
```

**PostgreSQL:**
```sql
DROP TABLE IF EXISTS "admin_theme" CASCADE;
```

**MongoDB:**
```js
db.globals.deleteOne({ globalType: 'admin-theme' })
```

If you passed a custom `globalSlug`, substitute it — SQL adapters name the table after the
snake_cased slug (`@payloadcms/drizzle`, `createTableName` → `toSnakeCase`), so `globalSlug: 'my-theme'`
gives `my_theme`, while MongoDB keeps the slug as written in `globalType`.

## Support

If this plugin saves you time, consider buying me a coffee.

<a href="https://buymeacoffee.com/pown3d">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" width="217" />
</a>

Bugs and feature requests: [github.com/pOwn3d/payload-admin-theme/issues](https://github.com/pOwn3d/payload-admin-theme/issues)

## License

MIT — [ConsilioWEB](https://consilioweb.fr/services/developpement-web/payload-cms)

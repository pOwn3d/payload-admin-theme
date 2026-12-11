import type { Payload } from 'payload'
import React from 'react'
import type { AdminThemeData } from '../types.js'

/**
 * LoginBranding — RSC rendered in `admin.components.beforeLogin`.
 *
 * The `loginTitle` / `loginSubtitle` / `loginLogoUrl` fields of the AdminTheme
 * global had no reader at all: they were saved and never displayed. This
 * component is that reader.
 *
 * Payload passes `payload` to server components registered in
 * `beforeLogin` (serverProps) and spreads the `clientProps` declared on the
 * component entry, which is where `globalSlug` comes from.
 *
 * It is also what applies `loginLogoUrl` and `hidePayloadBranding` to the logo
 * Payload draws above (`.login__brand`): the client injector only runs inside
 * the panel, and this server read sees the admin-only checkbox.
 *
 * Renders nothing when none of those settings is in use, so hosts that leave
 * them empty see the stock login page.
 *
 * RESILIENCE — try/catch, not an ErrorBoundary. No `'use client'` here: this
 * is a server component mounted from Payload's import map, so the plugin can
 * never place a client boundary above it (see ErrorBoundary.tsx). And this is
 * the worst possible slot to throw in — `beforeLogin` renders on the
 * UNAUTHENTICATED login page, so an error escaping here locks every user out
 * of the admin with no screen left to fix it from. Hence two layers: the inner
 * catch that reports a global that cannot be read, and the outer one that
 * swallows anything the render itself might throw on a malformed document.
 */
export const LoginBranding: React.FC<{
  globalSlug?: string
  payload?: Payload
}> = async ({ globalSlug = 'admin-theme', payload }) => {
  if (!payload) return null

  let theme: AdminThemeData | null = null

  try {
    theme = (await payload.findGlobal({
      slug: globalSlug,
      depth: 0,
      // Explicit: Payload 4 turns this default off, and this read has no user.
      overrideAccess: true,
    })) as AdminThemeData
  } catch (err) {
    // The global may not exist yet (first boot, or a host that renamed it).
    // The login page must render regardless.
    payload.logger?.warn?.(
      `[admin-theme] Could not read the "${globalSlug}" global on the login page: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return null
  }

  try {
    const { loginTitle, loginSubtitle, loginLogoUrl, hidePayloadBranding } = theme ?? {}

    // A login logo takes the place of the admin logo; the checkbox alone only
    // removes Payload's own drawing, never a logo the project provides.
    const rule = loginLogoUrl
      ? '.login__brand { display: none !important; }'
      : hidePayloadBranding
        ? '.login__brand .graphic-logo { display: none !important; }'
        : null
    const hasContent = Boolean(loginTitle || loginSubtitle || loginLogoUrl)

    if (!rule && !hasContent) return null

    const content = hasContent ? (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '24px',
          textAlign: 'center',
        }}
      >
        {loginLogoUrl ? (
          <img
            alt={loginTitle || 'Logo'}
            src={loginLogoUrl}
            style={{ maxHeight: '64px', width: 'auto', objectFit: 'contain' }}
          />
        ) : null}
        {loginTitle ? (
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>{loginTitle}</h1>
        ) : null}
        {loginSubtitle ? (
          <p style={{ margin: 0, opacity: 0.7 }}>{loginSubtitle}</p>
        ) : null}
      </div>
    ) : null

    return (
      <>
        {rule ? <style>{rule}</style> : null}
        {content}
      </>
    )
  } catch (err) {
    // Rendering the login page matters more than rendering the branding on it.
    payload.logger?.warn?.(
      `[admin-theme] Could not render the login branding: ${
        err instanceof Error ? err.message : String(err)
      }`,
    )
    return null
  }
}

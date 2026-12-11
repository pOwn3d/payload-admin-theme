'use client'

import React, { useEffect } from 'react'
import { AdminThemeErrorBoundary } from './ErrorBoundary.js'
import { generateThemeCSS } from '../utils/cssVariables.js'
import { getPresetColors } from '../utils/presets.js'
import { applyHeadBranding } from '../utils/headBranding.js'
import { useThemeData } from '../utils/useThemeData.js'
import type { AdminThemeData } from '../types.js'

/**
 * Resolve effective colors: preset overrides individual fields when not 'custom'.
 */
function resolveColors(theme: AdminThemeData) {
  const presetColors = getPresetColors(theme.preset)
  if (presetColors) {
    return {
      primaryColor: presetColors.primaryColor,
      accentColor: presetColors.accentColor,
      sidebarColor: presetColors.sidebarColor,
    }
  }
  return {
    primaryColor: theme.primaryColor,
    accentColor: theme.accentColor,
    sidebarColor: theme.sidebarColor,
  }
}

/**
 * ThemeInjectorClient — self-contained client component.
 * Fetches theme data via module-level cache (no React Context / createContext)
 * and injects CSS into the Payload admin panel.
 *
 * Supports:
 * - Theme presets (override individual color fields)
 * - Dark mode color overrides via [data-theme="dark"] selector
 * - Custom CSS injection
 * - Favicon and brand name customization
 *
 * The exported symbol is the boundary-wrapped wrapper below, not this
 * component: Payload mounts it from the import map into `afterNavLinks`, which
 * renders on EVERY admin page, so the plugin cannot place an ancestor around
 * it. See ErrorBoundary.tsx.
 */
const ThemeInjectorClientInner: React.FC<{ globalSlug?: string }> = ({
  globalSlug,
}) => {
  // 'full' scope: this component only ever mounts inside an authenticated
  // admin session (afterNavLinks), and it needs the fields the anonymous
  // read is stripped of — customCSS, colors, borderRadius, faviconUrl.
  const theme = useThemeData(globalSlug, 'full')

  useEffect(() => {
    if (!theme) return

    const styleId = 'admin-theme-variables'
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null

    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = styleId
      document.head.appendChild(styleEl)
    }

    // Resolve colors (preset takes priority over individual fields)
    const { primaryColor, accentColor, sidebarColor } = resolveColors(theme)

    const blocks: string[] = []

    const lightCSS = generateThemeCSS({
      primaryColor,
      accentColor,
      sidebarColor,
      borderRadius: theme.borderRadius,
    })
    if (lightCSS) blocks.push(lightCSS)

    // Dark mode overrides, only when at least one dark color is set
    const dark = theme.darkMode
    if (dark && (dark.primaryColor || dark.accentColor || dark.sidebarColor)) {
      const darkCSS = generateThemeCSS(
        {
          primaryColor: dark.primaryColor,
          // The sidebar focus outline depends on both: complete the pair with
          // the light value when only one of them is overridden.
          accentColor: dark.accentColor || (dark.sidebarColor ? accentColor : undefined),
          sidebarColor: dark.sidebarColor || (dark.accentColor ? sidebarColor : undefined),
        },
        { scope: '[data-theme="dark"]' },
      )
      if (darkCSS) blocks.push(darkCSS)
    }

    // Inject custom CSS from the global
    if (theme.customCSS) {
      blocks.push(`/* Custom CSS */\n${theme.customCSS}`)
    }

    // Hide Payload branding if configured.
    // `.graphic-logo` and `.graphic-icon` are the classes carried by Payload's
    // own PayloadLogo / PayloadIcon SVGs. The icon is the only content of the
    // header's home link, so it is turned into a plain dot rather than removed.
    if (theme.hidePayloadBranding) {
      blocks.push(
        '/* Hide Payload branding */\n' +
          '.graphic-logo {\n  display: none !important;\n}\n' +
          '.graphic-icon {\n  background-color: currentColor;\n  border-radius: 50%;\n}\n' +
          '.graphic-icon path {\n  display: none !important;\n}',
      )
    }

    applyHeadBranding({ faviconUrl: theme.faviconUrl, brandName: theme.brandName })

    // The stylesheet stays when this component unmounts: navigating inside the
    // admin remounts it, and removing the sheet left each new page unthemed
    // until the next effect ran.
    styleEl.textContent = blocks.join('\n\n')
  }, [theme])

  return null
}

export const ThemeInjectorClient: React.FC<{ globalSlug?: string }> = (props) => (
  // `fallback={null}`: this component renders nothing anyway, and an error
  // panel wedged into the sidebar of every admin page would be worse than an
  // unthemed admin.
  <AdminThemeErrorBoundary
    fallback={null}
    slotName="afterNavLinks (ThemeInjectorClient)"
  >
    <ThemeInjectorClientInner {...props} />
  </AdminThemeErrorBoundary>
)

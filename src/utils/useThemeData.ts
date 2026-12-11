import { useEffect, useState } from 'react'
import { useConfig, useDocumentEvents } from '@payloadcms/ui'
import { fetchTheme, invalidateThemeCache, type ThemeScope } from './themeCache.js'
import type { AdminThemeData } from '../types.js'

/** Saves already acted on: every listener receives the same event object. */
const handledSaves = new WeakSet<object>()

/**
 * The slug comes from `clientProps` when the plugin registers a component. The
 * `[data-admin-theme-slug]` marker rendered by the RSC wrapper is the fallback
 * for hosts that mount a component themselves.
 */
function resolveSlug(globalSlug: string | undefined): string {
  return (
    globalSlug ??
    document.querySelector('[data-admin-theme-slug]')?.getAttribute('data-admin-theme-slug') ??
    'admin-theme'
  )
}

/**
 * The theme global, read again each time it is saved from this panel.
 * `undefined` while the first read is in flight, `null` when it failed.
 */
export function useThemeData(
  globalSlug: string | undefined,
  scope: ThemeScope,
): AdminThemeData | null | undefined {
  const apiRoute = useConfig()?.config?.routes?.api
  const lastSave = useDocumentEvents()?.mostRecentUpdate
  const [theme, setTheme] = useState<AdminThemeData | null | undefined>(undefined)

  useEffect(() => {
    let current = true
    const slug = resolveSlug(globalSlug)

    if (lastSave && lastSave.entitySlug === slug && !handledSaves.has(lastSave)) {
      handledSaves.add(lastSave)
      invalidateThemeCache(slug)
    }

    fetchTheme(slug, scope, apiRoute).then((data) => {
      // A failed re-read keeps the theme already shown.
      if (current) setTheme((previous) => data ?? previous ?? null)
    })

    return () => {
      current = false
    }
  }, [globalSlug, scope, apiRoute, lastSave])

  return theme
}

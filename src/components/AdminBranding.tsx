'use client'

import React from 'react'
import { AdminThemeErrorBoundary } from './ErrorBoundary.js'
import { useThemeData } from '../utils/useThemeData.js'

/**
 * AdminBranding — replaces the default Payload logo/icon
 * with the configured custom branding.
 *
 * Reads the theme through the module-level cache (see utils/themeCache.ts).
 *
 * The exported symbol is the boundary-wrapped wrapper, not this component:
 * Payload mounts `graphics.Logo` from the import map, on the login page
 * included, so the plugin has no chance to place an ancestor around it. See
 * ErrorBoundary.tsx.
 */
/**
 * What stands in when there is neither a logo nor a brand name: these two slots
 * are on the login page and in the header's home link, where nothing at all
 * reads as a broken page.
 */
const NeutralMark: React.FC<{ size: number }> = ({ size }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    role="img"
    aria-label="Admin"
  >
    <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />
  </svg>
)

const AdminBrandingInner: React.FC<{ globalSlug?: string }> = ({
  globalSlug = 'admin-theme',
}) => {
  // 'branding' scope: these two render on the LOGIN page, without a session,
  // and only need the publicly readable brandName / logoUrl. Their own cache
  // slot, so this anonymous read never lands in the one the themed admin
  // session reads afterwards.
  const theme = useThemeData(globalSlug, 'branding')

  // Still reading: showing the stand-in now would only make it flash.
  if (theme === undefined) return null

  const brandName = theme?.brandName?.trim()

  if (!theme?.logoUrl) {
    // Render brand name as text fallback
    if (brandName) {
      return (
        <span
          style={{
            fontSize: '1.2rem',
            fontWeight: 700,
            whiteSpace: 'nowrap',
          }}
        >
          {brandName}
        </span>
      )
    }
    return <NeutralMark size={40} />
  }

  return (
    <img
      src={theme.logoUrl}
      alt={brandName || 'Admin Logo'}
      style={{
        maxHeight: '28px',
        width: 'auto',
        objectFit: 'contain',
      }}
    />
  )
}

export const AdminBranding: React.FC<{ globalSlug?: string }> = (props) => (
  // `fallback={null}`: no logo is a cosmetic loss, a thrown error on the login
  // page is a lockout.
  <AdminThemeErrorBoundary fallback={null} slotName="graphics.Logo (AdminBranding)">
    <AdminBrandingInner {...props} />
  </AdminThemeErrorBoundary>
)

/**
 * AdminIcon — smaller version for nav/tab icon usage.
 */
const AdminIconInner: React.FC<{ globalSlug?: string }> = ({
  globalSlug = 'admin-theme',
}) => {
  const theme = useThemeData(globalSlug, 'branding')

  if (theme === undefined) return null

  const brandName = theme?.brandName?.trim()

  if (!theme?.logoUrl) {
    if (!brandName) return <NeutralMark size={18} />
    return (
      <span
        role="img"
        aria-label={brandName}
        style={{ fontSize: '15px', fontWeight: 700, lineHeight: '18px' }}
      >
        {Array.from(brandName)[0]!.toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={theme.logoUrl}
      alt={brandName || 'Icon'}
      style={{
        maxHeight: '20px',
        width: 'auto',
        objectFit: 'contain',
      }}
    />
  )
}

export const AdminIcon: React.FC<{ globalSlug?: string }> = (props) => (
  <AdminThemeErrorBoundary fallback={null} slotName="graphics.Icon (AdminIcon)">
    <AdminIconInner {...props} />
  </AdminThemeErrorBoundary>
)

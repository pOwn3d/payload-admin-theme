/**
 * Favicon and title prefix.
 *
 * Next rewrites both on every client-side navigation, sometimes after the page
 * has mounted, so writing them once is not enough: `<head>` is watched and they
 * are put back. The state lives here, not in a component, because the injector
 * is unmounted and remounted by those same navigations.
 */

/** Holds the href a link had before the plugin changed it; empty if we created the link. */
const ORIGINAL_HREF = 'data-admin-theme-original-href'

let faviconUrl = ''
let brandName = ''
/** The prefix this module wrote into the title, so it can be replaced. */
let titlePrefix = ''
let observer: MutationObserver | null = null

function paintFavicon(): void {
  if (!faviconUrl) {
    document.querySelectorAll<HTMLLinkElement>(`link[${ORIGINAL_HREF}]`).forEach((link) => {
      const original = link.getAttribute(ORIGINAL_HREF)
      if (!original) return link.remove()
      link.setAttribute('href', original)
      link.removeAttribute(ORIGINAL_HREF)
    })
    return
  }

  // Every icon: Payload declares one per color scheme and the browser picks.
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
  if (links.length === 0) {
    const link = document.createElement('link')
    link.rel = 'icon'
    link.setAttribute(ORIGINAL_HREF, '')
    link.setAttribute('href', faviconUrl)
    document.head.appendChild(link)
    return
  }

  links.forEach((link) => {
    const href = link.getAttribute('href') ?? ''
    if (href === faviconUrl) return
    if (!link.hasAttribute(ORIGINAL_HREF)) link.setAttribute(ORIGINAL_HREF, href)
    link.setAttribute('href', faviconUrl)
  })
}

function paintTitle(): void {
  const title = document.title
  const bare =
    titlePrefix && title.startsWith(titlePrefix) ? title.slice(titlePrefix.length) : title
  // Left alone when the brand is already there, through the title suffix for instance.
  titlePrefix = brandName && !bare.includes(brandName) ? `${brandName} — ` : ''
  const wanted = titlePrefix + bare
  if (wanted !== title) document.title = wanted
}

function paint(): void {
  paintFavicon()
  paintTitle()
}

export function applyHeadBranding(branding: {
  faviconUrl?: string | null
  brandName?: string | null
}): void {
  faviconUrl = branding.faviconUrl ?? ''
  brandName = branding.brandName ?? ''
  paint()

  // `paint` only writes what differs, so its own writes settle at once.
  if (observer) return
  observer = new MutationObserver(paint)
  observer.observe(document.head, {
    attributeFilter: ['href'],
    characterData: true,
    childList: true,
    subtree: true,
  })
}

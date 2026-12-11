/**
 * Favicon and title prefix.
 *
 * Next rewrites both on every client-side navigation, sometimes after the page
 * has mounted, so writing them once is not enough: `<head>` is watched and they
 * are put back. The state lives here, not in a component, because the injector
 * is unmounted and remounted by those same navigations.
 */

/** Marks the links the plugin has changed or created. */
const MARKER = 'data-admin-theme-icon'

/**
 * The href each marked link had before; empty if we created the link. Kept out
 * of the DOM so that nothing read from the page is ever written back into it.
 */
const originalHrefs = new WeakMap<HTMLLinkElement, string>()

let faviconUrl = ''
let brandName = ''
/** The prefix this module wrote into the title, so it can be replaced. */
let titlePrefix = ''
let observer: MutationObserver | null = null

function paintFavicon(): void {
  if (!faviconUrl) {
    document.querySelectorAll<HTMLLinkElement>(`link[${MARKER}]`).forEach((link) => {
      const original = originalHrefs.get(link)
      if (original === '') return link.remove()
      if (original !== undefined) link.setAttribute('href', original)
      link.removeAttribute(MARKER)
    })
    return
  }

  // Every icon: Payload declares one per color scheme and the browser picks.
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
  if (links.length === 0) {
    const link = document.createElement('link')
    link.rel = 'icon'
    link.setAttribute(MARKER, '')
    originalHrefs.set(link, '')
    link.setAttribute('href', faviconUrl)
    document.head.appendChild(link)
    return
  }

  links.forEach((link) => {
    const href = link.getAttribute('href') ?? ''
    if (href === faviconUrl) return
    if (!link.hasAttribute(MARKER)) {
      originalHrefs.set(link, href)
      link.setAttribute(MARKER, '')
    }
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

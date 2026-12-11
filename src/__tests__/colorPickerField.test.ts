import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'

/**
 * ColorPickerField est le seul composant de champ du plugin (monte sur les six
 * champs couleur du global, globals/AdminTheme.ts) et sa seule dette
 * d accessibilite. Deux defauts corriges ici :
 *
 *  - le `<label className="field-label">` n avait pas de `htmlFor` et l input
 *    texte pas d `id` : le champ n avait donc aucun nom accessible, et cliquer
 *    le libelle ne donnait pas le focus ;
 *  - l `<input type="color">`, superpose en absolu, n avait strictement aucun
 *    nom. Les deux controles pilotent la meme valeur mais sont deux noeuds
 *    distincts de l arbre d accessibilite.
 *
 * Le paquet n a ni jsdom ni testing-library : le composant est appele comme
 * une fonction et l arbre React retourne est parcouru. `useId` / `useCallback`
 * sont neutralises, un hook hors rendu levant.
 */

const DEFAULTS = {
  language: 'fr',
  field: { value: '#3B82F6', showError: false, errorMessage: '', disabled: false },
}
const ui = vi.hoisted(() => ({ language: '', field: {} as Record<string, unknown> }))

vi.mock('@payloadcms/ui', () => ({
  useField: () => ({ setValue: () => {}, ...ui.field }),
  useTranslation: () => ({ i18n: { language: ui.language, fallbackLanguage: 'en' } }),
}))

beforeEach(() => {
  ui.language = DEFAULTS.language
  ui.field = { ...DEFAULTS.field }
})

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    default: actual,
    useId: () => 'field-generated-id',
    useCallback: <T,>(fn: T) => fn,
  }
})

const { ColorPickerField } = await import('../components/ColorPickerField.js')

type Element = React.ReactElement<Record<string, unknown>>

/** Aplatit l arbre retourne, enfants compris. */
function flatten(node: unknown, out: Element[] = []): Element[] {
  if (Array.isArray(node)) {
    for (const child of node) flatten(child, out)
    return out
  }
  if (!React.isValidElement(node)) return out
  const element = node as Element
  out.push(element)
  return flatten(element.props.children, out)
}

function render(field: unknown, props: Record<string, unknown> = {}): Element[] {
  const output = (ColorPickerField as unknown as (p: unknown) => Element)({
    path: 'primaryColor',
    field,
    ...props,
  })
  return flatten(output)
}

const byType = (nodes: Element[], type: string) => nodes.filter((n) => n.type === type)

const FIELD = {
  name: 'primaryColor',
  type: 'text',
  label: { en: 'Primary Color', fr: 'Couleur principale' },
  admin: { description: { en: 'Hex color code', fr: 'Code couleur hexadecimal' } },
}

describe('ColorPickerField — nom accessible du champ texte', () => {
  it('associe le label a l input par htmlFor / id', () => {
    const nodes = render(FIELD)
    const label = byType(nodes, 'label')[0]!
    const text = byType(nodes, 'input').find((n) => n.props.type === 'text')!

    expect(label.props.htmlFor).toBe('field-generated-id')
    expect(text.props.id).toBe('field-generated-id')
    expect(label.props.htmlFor).toBe(text.props.id)
  })

  it('rattache la description au champ via aria-describedby', () => {
    const nodes = render(FIELD)
    const text = byType(nodes, 'input').find((n) => n.props.type === 'text')!
    const description = byType(nodes, 'div').find(
      (n) => n.props.className === 'field-description',
    )!

    expect(text.props['aria-describedby']).toBe(description.props.id)
    expect(description.props.id).toBeTruthy()
  })

  it('n emet pas d aria-describedby quand il n y a pas de description', () => {
    const nodes = render({ ...FIELD, admin: {} })
    const text = byType(nodes, 'input').find((n) => n.props.type === 'text')!

    // Un aria-describedby pointant dans le vide est une non-conformite a lui
    // seul : le lecteur d ecran annonce une description absente.
    expect(text.props['aria-describedby']).toBeUndefined()
  })
})

describe('ColorPickerField — nom accessible de la pastille', () => {
  it('donne a l input color un nom, distinct de celui du champ texte', () => {
    const nodes = render(FIELD)
    const color = byType(nodes, 'input').find((n) => n.props.type === 'color')!
    const label = byType(nodes, 'label')[0]!

    expect(color.props['aria-label']).toBe('Couleur principale — selecteur de couleur')
    expect(color.props['aria-label']).not.toBe(label.props.children)
  })

  it('ne vole pas l association du label : un <label> ne nomme qu un controle', () => {
    const nodes = render(FIELD)
    const color = byType(nodes, 'input').find((n) => n.props.type === 'color')!

    expect(color.props.id).toBeUndefined()
  })

  it('reste nomme quand le champ ne declare aucun label', () => {
    ui.language = 'en'
    const nodes = render({ name: 'primaryColor', type: 'text' })
    const color = byType(nodes, 'input').find((n) => n.props.type === 'color')!

    expect(byType(nodes, 'label')).toHaveLength(0)
    expect(color.props['aria-label']).toBe('Color picker')
  })
})

const input = (nodes: Element[], type: string) =>
  byType(nodes, 'input').find((n) => n.props.type === type)!

const textOf = (nodes: Element[], className: string) =>
  nodes.find((n) => n.props.className === className)?.props.children

describe('ColorPickerField — langue de l utilisateur', () => {
  it.each([
    ['en', 'Primary Color', 'Hex color code', 'Primary Color — color picker'],
    ['fr', 'Couleur principale', 'Code couleur hexadecimal', 'Couleur principale — selecteur de couleur'],
    // A language the plugin has no wording for gets the panel's fallback.
    ['de', 'Primary Color', 'Hex color code', 'Primary Color — color picker'],
  ])('admin en « %s »', (language, label, description, swatch) => {
    ui.language = language
    const nodes = render(FIELD)

    expect(byType(nodes, 'label')[0]!.props.children).toBe(label)
    expect(textOf(nodes, 'field-description')).toBe(description)
    expect(input(nodes, 'color').props['aria-label']).toBe(swatch)
  })
})

describe('ColorPickerField — erreur de validation', () => {
  it('affiche le message sous le champ et le rattache a l input', () => {
    ui.field = { ...DEFAULTS.field, value: 'blue', showError: true, errorMessage: 'Not a color' }
    const nodes = render(FIELD)
    const message = nodes.find((n) => n.props.role === 'alert')!
    const text = input(nodes, 'text')

    expect(message.props.children).toBe('Not a color')
    expect(text.props['aria-invalid']).toBe(true)
    expect(String(text.props['aria-describedby']).split(' ')).toContain(message.props.id)
    expect(nodes.indexOf(message)).toBeGreaterThan(nodes.indexOf(text))
    expect(String(nodes[0]!.props.className).split(' ')).toContain('error')
  })

  it('ne dit rien tant que le formulaire n a pas signale d erreur', () => {
    ui.field = { ...DEFAULTS.field, showError: false, errorMessage: 'Not a color' }
    const nodes = render(FIELD)

    expect(nodes.some((n) => n.props.role === 'alert')).toBe(false)
    expect(input(nodes, 'text').props['aria-invalid']).toBe(false)
  })
})

describe('ColorPickerField — lecture seule', () => {
  it.each([
    ['le champ est en lecture seule', { readOnly: true }, {}],
    ['le formulaire est indisponible', {}, { disabled: true }],
  ])('desactive les deux controles quand %s', (_case, props, state) => {
    ui.field = { ...DEFAULTS.field, ...state }
    const nodes = render(FIELD, props)

    expect(input(nodes, 'text').props.disabled).toBe(true)
    expect(input(nodes, 'color').props.disabled).toBe(true)
  })

  it('se voit : le champ verrouille n est pas peint comme un champ modifiable', () => {
    const background = (nodes: Element[]) =>
      (input(nodes, 'text').props.style as React.CSSProperties).backgroundColor

    expect(background(render(FIELD, { readOnly: true }))).not.toBe(background(render(FIELD)))
  })

  it('reste modifiable sinon', () => {
    const nodes = render(FIELD)

    expect(input(nodes, 'text').props.disabled).toBe(false)
    expect(input(nodes, 'color').props.disabled).toBe(false)
  })
})

describe('ColorPickerField — pastille', () => {
  // `<input type="color">` only understands `#rrggbb`, and paints anything else black.
  it.each([
    ['#FFF', '#ffffff'],
    ['#a1c', '#aa11cc'],
    ['#3B82F6', '#3b82f6'],
    ['', '#000000'],
    ['blue', '#000000'],
    ['#12345', '#000000'],
  ])('« %s » est peint %s', (value, painted) => {
    ui.field = { ...DEFAULTS.field, value }
    const nodes = render(FIELD)

    expect(input(nodes, 'color').props.value).toBe(painted)
    // The text input keeps what was typed.
    expect(input(nodes, 'text').props.value).toBe(value)
  })
})

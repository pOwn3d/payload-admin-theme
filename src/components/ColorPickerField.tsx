'use client'

import React, { useCallback, useId } from 'react'
import { useField, useTranslation } from '@payloadcms/ui'
import type { TextFieldClientProps } from 'payload'
import { toPickerValue } from '../utils/colorUtils.js'
import { colorPickerLabel, resolveLabel } from '../utils/labels.js'

const ColorPickerField: React.FC<TextFieldClientProps> = ({ path, field, readOnly }) => {
  const { value, setValue, showError, errorMessage, disabled } = useField<string>({ path })
  const { i18n } = useTranslation()
  const locked = Boolean(readOnly || disabled)

  // `useId` and not a literal: the theme global renders this component six
  // times on the same screen (three colors, plus the three dark-mode
  // overrides), and duplicate ids would break the very association below.
  const id = useId()

  const fallback = typeof i18n.fallbackLanguage === 'string' ? i18n.fallbackLanguage : 'en'
  const { text: label, locale } = resolveLabel(field?.label, i18n.language, fallback)
  const { text: description } = resolveLabel(
    field && 'admin' in field ? field.admin?.description : undefined,
    i18n.language,
    fallback,
  )

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setValue(e.target.value)
    },
    [setValue],
  )

  const descriptionId = description ? `${id}-description` : undefined
  const error = showError ? errorMessage : undefined
  const errorId = error ? `${id}-error` : undefined

  return (
    <div className={`field-type text${error ? ' error' : ''}`} style={{ width: '100%' }}>
      {label && (
        <label
          className="field-label"
          htmlFor={id}
          style={{ display: 'block', marginBottom: 4 }}
        >
          {label}
        </label>
      )}
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          type="text"
          value={value || ''}
          onChange={handleChange}
          placeholder="#000000"
          disabled={locked}
          aria-invalid={Boolean(error)}
          aria-describedby={[errorId, descriptionId].filter(Boolean).join(' ') || undefined}
          style={{
            width: '100%',
            padding: '10px 48px 10px 12px',
            border: `1px solid var(${error ? '--theme-error-500' : '--theme-elevation-150'})`,
            borderRadius: 'var(--style-radius-s)',
            // Same greys as Payload's own read-only inputs.
            backgroundColor: `var(${locked ? '--theme-elevation-100' : '--theme-input-bg'})`,
            color: `var(${locked ? '--theme-elevation-400' : '--theme-text'})`,
            fontSize: '14px',
            lineHeight: '20px',
          }}
        />
        <input
          type="color"
          // Never `htmlFor`-associated with the label above: a <label> names
          // exactly one control, and it already names the text input.
          aria-label={colorPickerLabel(label, locale ?? i18n.language)}
          value={toPickerValue(value)}
          onChange={handleChange}
          disabled={locked}
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            width: 30,
            height: 30,
            padding: 0,
            border: '2px solid var(--theme-elevation-200)',
            borderRadius: 'var(--style-radius-s)',
            cursor: locked ? 'default' : 'pointer',
            backgroundColor: 'transparent',
          }}
        />
      </div>
      {error && (
        <div
          id={errorId}
          role="alert"
          style={{ marginTop: 4, fontSize: 12, color: 'var(--theme-error-500)' }}
        >
          {error}
        </div>
      )}
      {description && (
        <div
          id={descriptionId}
          className="field-description"
          style={{ marginTop: 4, fontSize: 12, color: 'var(--theme-elevation-400)' }}
        >
          {description}
        </div>
      )}
    </div>
  )
}

export { ColorPickerField }

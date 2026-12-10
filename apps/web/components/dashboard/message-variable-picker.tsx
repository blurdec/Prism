'use client'

import { useState } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { appendTemplateVariable } from '@/lib/message-variables'

type VariableField<Key> = { key: Key; label: string; value: string; limit: number }
type Variable = { token: string; label: string; example: string }

export function MessageVariablePicker<Key extends string>({ fields, variables, initialField, onInsert }: {
  fields: readonly VariableField<Key>[]
  variables: readonly Variable[]
  initialField: Key
  onInsert: (field: Key, value: string) => void
}) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const [target, setTarget] = useState<Key>(initialField)
  const [token, setToken] = useState('')
  const [result, setResult] = useState('')
  const field = fields.find(item => item.key === target) ?? fields[0]
  const variable = variables.find(item => item.token === token) ?? variables[0]
  if (!field || !variable) return null
  const next = appendTemplateVariable(field.value, variable.token, field.limit)

  return (
    <fieldset className="min-w-0 space-y-2 rounded-lg border border-white/10 px-3 pb-3">
      <legend className="px-1 text-sm font-semibold">{t('ใส่ตัวแปร', 'Add a variable')}</legend>
      <p className="muted text-xs">{t('Prism จะแทนข้อความในวงเล็บปีกกาด้วยค่าจริงเมื่อใช้งาน', 'Prism fills in the text in braces with the actual value when it’s used.')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {variables.length > 1 ? <label className="grid min-w-0 gap-1 text-sm">
          {t('ตัวแปร', 'Variable')}
          <select className="field" value={variable.token} onChange={event => { setToken(event.target.value); setResult('') }}>
            {variables.map(item => <option key={item.token} value={item.token}>{item.label}</option>)}
          </select>
        </label> : <p className="self-end text-sm">{variable.label}</p>}
        {fields.length > 1 && <label className="grid min-w-0 gap-1 text-sm">
          {t('แทรกในช่อง', 'Insert into')}
          <select className="field" value={field.key} onChange={event => {
            const choice = fields.find(item => item.key === event.target.value)
            if (choice) setTarget(choice.key)
            setResult('')
          }}>
            {fields.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>}
      </div>
      <p className="muted text-xs wrap-anywhere">
        <code>{`{${variable.token}}`}</code> → {variable.example}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button className="button" type="button" disabled={next === null} onClick={() => {
          if (next === null) return
          onInsert(field.key, next)
          setResult(t(`แทรก {${variable.token}} ในช่อง ${field.label} แล้ว`, `Added {${variable.token}} to ${field.label}.`))
        }}>{t('แทรกตัวแปรท้ายข้อความ', 'Append variable')}</button>
        {next === null && <span className="muted text-xs">{t('ช่องนี้มีพื้นที่ไม่พอ', 'There’s no room in this field.')}</span>}
      </div>
      <p role="status" className="sr-only">{result}</p>
    </fieldset>
  )
}

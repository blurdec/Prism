const requestTypes = { payment: 'Payment request', order: 'Order request', support: 'Support request' } as const

export type RequestDraft = {
  kind: keyof typeof requestTypes
  reference: string
  amount: string
  details: string
}

export const requestKinds = Object.entries(requestTypes) as [RequestDraft['kind'], string][]

const safeText = (value: string) => value.replaceAll('@', '@\u200b').replace(/[<>]/g, match => match === '<' ? '‹' : '›')

export function composeRequest(draft: RequestDraft) {
  const reference = draft.reference.trim()
  const amount = draft.amount.trim()
  const details = draft.details.trim()
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(reference) || !details || details.length > 1000) return null
  if (draft.kind === 'payment' && (!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0)) return null

  const formatted = draft.kind === 'payment' ? new Intl.NumberFormat('en', {
    style: 'currency', currency: 'THB', currencyDisplay: 'code',
  }).format(Number(amount)) : null
  return [
    requestTypes[draft.kind],
    'Reference: ' + reference,
    ...(formatted ? ['Amount: ' + formatted, 'Status: awaiting manual confirmation'] : []),
    '',
    safeText(details),
  ].join('\n')
}

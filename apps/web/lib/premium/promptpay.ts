// PromptPay QR payloads (Thai QR Payment / EMVCo merchant-presented). Pure and tested; no network.

/** The PromptPay ID from PRISM_PROMPTPAY_ID: a Thai mobile number (10 digits) or a citizen/tax ID (13 digits). */
export function promptPayId(value: string | undefined) {
  const digits = (value ?? '').replace(/[\s-]/g, '')
  if (/^0[689]\d{8}$/.test(digits)) return { kind: 'phone' as const, digits }
  if (/^\d{13}$/.test(digits)) return { kind: 'tax' as const, digits }
  return null
}

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

/** CRC-16/CCITT-FALSE, as the QR standard requires for tag 63. */
export function crc16(text: string) {
  let crc = 0xffff
  for (const byte of Buffer.from(text, 'utf8')) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function promptPayPayload(id: NonNullable<ReturnType<typeof promptPayId>>, amountSatang: number) {
  if (!Number.isSafeInteger(amountSatang) || amountSatang < 1) throw new Error('Invalid amount')
  const account = id.kind === 'phone' ? field('01', '0066' + id.digits.slice(1)) : field('02', id.digits)
  const body = field('00', '01') + field('01', '12') + field('29', field('00', 'A000000677010111') + account)
    + field('53', '764') + field('54', (amountSatang / 100).toFixed(2)) + field('58', 'TH') + '6304'
  return body + crc16(body)
}

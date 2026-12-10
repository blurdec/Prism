export function chamberName(template: string, memberName: string) {
  const cleaned = memberName.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/gu, ' ').trim()
  const name = template.replaceAll('{name}', () => [...cleaned].slice(0, 24).join('') || 'Member').trim()
  return [...name].slice(0, 100).join('') || 'Chamber'
}

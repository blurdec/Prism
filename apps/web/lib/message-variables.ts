export function appendTemplateVariable(text: string, token: string, limit: number) {
  if (!/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*$/i.test(token)) return null
  const next = text + (text && !/\s$/.test(text) ? ' ' : '') + `{${token}}`
  return next.length <= limit ? next : null
}

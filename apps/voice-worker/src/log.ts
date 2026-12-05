// One logger for both workers. Messages are written as fixed text, but anything that reaches here
// is scrubbed of Discord tokens, bearer credentials and long hex secrets before it is printed.
const patterns = [
  /[\w-]{23,28}\.[\w-]{6,7}\.[\w-]{27,40}/g, // Discord bot token
  /Bearer\s+[^\s"']+/gi,
  /\b[a-f0-9]{32,}\b/gi,
  /(password|secret|token)=([^\s&"']+)/gi,
]

export function redact(text: string) {
  return patterns.reduce((value, pattern) => value.replace(pattern, match =>
    /^(password|secret|token)=/i.test(match) ? match.replace(/=.*/, '=[redacted]') : '[redacted]'), text)
}

const write = (level: 'info' | 'warn' | 'error') => (message: string, ...values: unknown[]) =>
  console[level](redact(message), ...values.map(value => typeof value === 'string' ? redact(value) : value))

export const log = { info: write('info'), warn: write('warn'), error: write('error') }

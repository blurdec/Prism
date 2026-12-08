import { createPublicKey, verify, type JsonWebKey } from 'node:crypto'

// The scheduled GitHub Action (.github/workflows/community-tick.yml) proves who it is with the OIDC token GitHub
// signs for each run, so no shared secret is stored anywhere. Only that workflow file, on main, in this repository
// (matched by its numeric ID, which a fork or a renamed copy never has) is accepted.
export const githubIssuer = 'https://token.actions.githubusercontent.com'
export const schedulerAudience = 'prism-community-tick'
export const schedulerRepositoryId = '1426236932'
export const schedulerWorkflowRef = 'blurdec/prism/.github/workflows/community-tick.yml@refs/heads/main'
const schedulerEvents = new Set(['schedule', 'workflow_dispatch'])

type Jwk = JsonWebKey & { kid?: string }
type Fetcher = (url: string, init: RequestInit) => Promise<Response>
let cached: { at: number; keys: Jwk[] } | null = null

/** Clears the cached GitHub signing keys (tests only). */
export function forgetGitHubKeys() {
  cached = null
}

async function signingKeys(fetcher: Fetcher, now: number, refresh: boolean) {
  if (cached && !refresh && now - cached.at < 60 * 60_000) return cached.keys
  // A missing key may be a rotation, but don't let unknown key IDs make Prism refetch more than every 5 minutes.
  if (cached && refresh && now - cached.at < 5 * 60_000) return cached.keys
  const response = await fetcher(githubIssuer + '/.well-known/jwks', { signal: AbortSignal.timeout(3_000), cache: 'no-store', redirect: 'error' })
  if (!response.ok) throw new Error('GitHub signing keys are unavailable')
  const body = await response.json() as { keys?: unknown }
  const keys = Array.isArray(body.keys) ? body.keys.filter((key): key is Jwk => !!key && typeof key === 'object' && (key as Jwk).kty === 'RSA') : []
  cached = { at: now, keys }
  return keys
}

function part(value: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function looksLikeJwt(value: string) {
  return /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value) && value.length < 8_192
}

/** True only for a valid, unexpired GitHub OIDC token issued to Prism's scheduled workflow on main. */
export async function isGitHubSchedulerToken(token: string, fetcher: Fetcher = fetch, now = Date.now()): Promise<boolean> {
  if (!looksLikeJwt(token)) return false
  const [rawHeader = '', rawClaims = '', rawSignature = ''] = token.split('.')
  const header = part(rawHeader)
  const claims = part(rawClaims)
  if (!header || !claims || header.alg !== 'RS256' || typeof header.kid !== 'string') return false

  let key = (await signingKeys(fetcher, now, false)).find(item => item.kid === header.kid)
  if (!key) key = (await signingKeys(fetcher, now, true)).find(item => item.kid === header.kid)
  if (!key) return false
  let signed = false
  try {
    signed = verify('RSA-SHA256', Buffer.from(`${rawHeader}.${rawClaims}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(rawSignature, 'base64url'))
  } catch {
    return false
  }
  if (!signed) return false

  const seconds = now / 1000
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  return claims.iss === githubIssuer
    && audience.includes(schedulerAudience)
    && typeof claims.exp === 'number' && claims.exp > seconds
    && (typeof claims.nbf !== 'number' || claims.nbf <= seconds + 60)
    && String(claims.repository_id) === schedulerRepositoryId
    && typeof claims.job_workflow_ref === 'string' && claims.job_workflow_ref.toLowerCase() === schedulerWorkflowRef
    && claims.ref === 'refs/heads/main'
    && typeof claims.event_name === 'string' && schedulerEvents.has(claims.event_name)
}

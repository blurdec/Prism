import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { forgetGitHubKeys, githubIssuer, isGitHubSchedulerToken, schedulerAudience, schedulerRepositoryId } from '../lib/community/scheduler-auth'

const github = generateKeyPairSync('rsa', { modulusLength: 2048 })
const attacker = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwks = { keys: [{ ...github.publicKey.export({ format: 'jwk' }), kid: 'github-1', alg: 'RS256', use: 'sig' }] }
const now = Date.UTC(2026, 11, 8, 6, 0, 0)
const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

const claims = {
  iss: githubIssuer, aud: schedulerAudience, exp: now / 1000 + 300, nbf: now / 1000 - 5, iat: now / 1000 - 5,
  repository: 'blurdec/Prism', repository_id: schedulerRepositoryId, ref: 'refs/heads/main', event_name: 'schedule',
  job_workflow_ref: 'blurdec/Prism/.github/workflows/community-tick.yml@refs/heads/main',
}

function token(overrides: Record<string, unknown> = {}, { key = github.privateKey, header = { alg: 'RS256', kid: 'github-1', typ: 'JWT' } } = {}) {
  const unsigned = `${base64(header)}.${base64({ ...claims, ...overrides })}`
  return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), key).toString('base64url')}`
}

function fetcher() {
  const calls: string[] = []
  return { calls, fetch: async (url: string) => { calls.push(url); return Response.json(jwks) } }
}

test('only a signed, current token for the scheduled workflow on main in this repository runs the timed jobs', async () => {
  forgetGitHubKeys()
  const keys = fetcher()
  const check = (value: string) => isGitHubSchedulerToken(value, keys.fetch, now)
  assert.equal(await check(token()), true)
  assert.equal(await check(token({ event_name: 'workflow_dispatch' })), true, 'a manual run from main is allowed')
  assert.equal(await check(token({ aud: ['other', schedulerAudience] })), true)

  assert.equal(await check(token({ repository_id: '999' })), false, 'a fork has another repository ID')
  assert.equal(await check(token({ ref: 'refs/heads/feature' })), false)
  assert.equal(await check(token({ job_workflow_ref: 'blurdec/Prism/.github/workflows/other.yml@refs/heads/main' })), false)
  assert.equal(await check(token({ job_workflow_ref: 'blurdec/Prism/.github/workflows/community-tick.yml@refs/heads/feature' })), false)
  assert.equal(await check(token({ event_name: 'pull_request_target' })), false)
  assert.equal(await check(token({ aud: 'sts.amazonaws.com' })), false)
  assert.equal(await check(token({ iss: 'https://example.com' })), false)
  assert.equal(await check(token({ exp: now / 1000 - 1 })), false, 'expired')
  assert.equal(await check(token({ nbf: now / 1000 + 600 })), false, 'not valid yet')

  assert.equal(await check(token({}, { key: attacker.privateKey })), false, 'signed by another key')
  assert.equal(await check(token({}, { header: { alg: 'HS256', kid: 'github-1', typ: 'JWT' } })), false, 'algorithm switch')
  assert.equal(await check(token({}, { header: { alg: 'none', kid: 'github-1', typ: 'JWT' } })), false)
  const [header, , signature] = token().split('.')
  assert.equal(await check(`${header}.${base64({ ...claims, repository_id: '1' })}.${signature}`), false, 'claims changed after signing')
  assert.equal(await check('not-a-token'), false)
  assert.equal(keys.calls.length, 1, 'GitHub keys are fetched once and reused')
})

test('an unknown key ID refetches at most every 5 minutes, and a GitHub outage fails closed', async () => {
  forgetGitHubKeys()
  const keys = fetcher()
  assert.equal(await isGitHubSchedulerToken(token(), keys.fetch, now), true)
  const unknown = token({}, { header: { alg: 'RS256', kid: 'rotated', typ: 'JWT' } })
  assert.equal(await isGitHubSchedulerToken(unknown, keys.fetch, now + 1_000), false)
  assert.equal(await isGitHubSchedulerToken(unknown, keys.fetch, now + 2_000), false)
  assert.equal(keys.calls.length, 1, 'no refetch within 5 minutes')
  assert.equal(await isGitHubSchedulerToken(unknown, keys.fetch, now + 6 * 60_000), false)
  assert.equal(keys.calls.length, 2)

  forgetGitHubKeys()
  await assert.rejects(isGitHubSchedulerToken(token(), async () => new Response('down', { status: 503 }), now))
})

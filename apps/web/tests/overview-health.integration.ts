import assert from 'node:assert/strict'
import test from 'node:test'
import { permissionBits as p } from '../lib/discord/permissions'
import { getAutoModState, getMemberNames, getPermissionAudit } from '../lib/dashboard/overview-health'

const ids = { guild: '1200000000000000001', viewer: '1200000000000000002', bot: '1200000000000000003', botRole: '1200000000000000005', other: '1200000000000000006' }
const root = '/api/v10/guilds/' + ids.guild

function env(token: string | undefined) {
  process.env.DISCORD_APPLICATION_ID = ids.bot
  if (token === undefined) delete process.env.DISCORD_BOT_TOKEN
  else process.env.DISCORD_BOT_TOKEN = token
}

test('permission audit and AutoMod report Needs setup without a bot connection and make no Discord request', async t => {
  env(undefined)
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 500 }))
  assert.deepEqual(await getPermissionAudit(ids.guild, ids.viewer), { state: 'unconfigured' })
  assert.deepEqual(await getAutoModState(ids.guild), { state: 'unconfigured' })
  assert.deepEqual(await getMemberNames(ids.guild, ids.viewer), {})
  assert.equal(fetch.mock.callCount(), 0)
})

test('permission audit reports Can’t check when Prism or the viewer is not in the guild', async t => {
  env('fixture')
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  assert.deepEqual(await getPermissionAudit(ids.guild, ids.viewer), { state: 'unavailable' })
  assert.deepEqual(await getAutoModState(ids.guild), { state: 'unavailable' })
})

test('permission audit and AutoMod read only the requested guild from Discord', async t => {
  env('fixture')
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL) => {
    const { pathname } = new URL(input)
    paths.push(pathname)
    if (pathname === root) return Response.json({ id: ids.guild, owner_id: '1200000000000000099' })
    if (pathname === root + '/roles') return Response.json([
      { id: ids.guild, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: ids.botRole, name: 'Prism', position: 2, managed: true, permissions: (p.VIEW_CHANNEL | p.SEND_MESSAGES).toString(), tags: { bot_id: ids.bot } },
      { id: ids.other, name: 'Colour', position: 4, managed: false, permissions: '0' },
    ])
    if (pathname === root + '/members/' + ids.viewer) return Response.json({ roles: [], nick: 'Server admin', user: { username: 'admin' } })
    if (pathname === root + '/members/' + ids.bot) return Response.json({ roles: [ids.botRole] })
    if (pathname === root + '/auto-moderation/rules') return Response.json([
      { id: '1200000000000000010', name: 'Prism · Spam content', creator_id: ids.bot, trigger_type: 3, enabled: false, actions: [{ type: 1 }], trigger_metadata: {} },
    ])
    return new Response(null, { status: 404 })
  })
  const audit = await getPermissionAudit(ids.guild, ids.viewer)
  assert.equal(audit.state, 'ready')
  assert.deepEqual(audit.state === 'ready' && audit.value.map(issue => issue.kind), ['missing-permission', 'role-below'])
  assert.deepEqual(await getAutoModState(ids.guild), { state: 'ready', value: [{ kind: 'content', enabled: false }, { kind: 'mentions', enabled: false }, { kind: 'scam', enabled: false }] })
  assert.deepEqual(await getMemberNames(ids.guild, ids.viewer + ',not-an-id'), { [ids.viewer]: 'Server admin' })
  assert.ok(paths.every(path => path.startsWith(root)))
})

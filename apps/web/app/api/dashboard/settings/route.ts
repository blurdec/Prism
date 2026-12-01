import { NextResponse, type NextRequest } from 'next/server'
import { dashboardConfig, isSnowflake } from '@/lib/dashboard/config'
import { updateGuildDashboardSettings } from '@/lib/dashboard/database'
import { DiscordRequestError, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { parseSettingsPatch } from '@/lib/dashboard/settings'

export const runtime = 'nodejs'
const maxBodyBytes = 2048
const responseHeaders = { 'Cache-Control': 'no-store' }

function failure(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: responseHeaders })
}

async function readPatch(req: NextRequest): Promise<unknown> {
  const reader = req.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let body = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(body + decoder.decode()) as unknown
      bytes += value.byteLength
      if (bytes > maxBodyBytes) {
        await reader.cancel()
        return null
      }
      body += decoder.decode(value, { stream: true })
    }
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

export async function PATCH(request: NextRequest) {
  const config = dashboardConfig()
  if (!config) return failure('การเชื่อมต่อฐานข้อมูลสำหรับแดชบอร์ดยังไม่พร้อม', 503)
  if (request.headers.get('origin') !== config.origin) return failure('ไม่สามารถยืนยันแหล่งที่มาของคำขอ', 403)

  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return failure('กรุณาเข้าสู่ระบบด้วย Discord', 401)
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    return failure('คำขอต้องเป็น JSON', 415)
  }

  const body = await readPatch(request)
  if (!body || typeof body !== 'object' || !('guildId' in body) || !isSnowflake(body.guildId) || !('changes' in body)) {
    return failure('ข้อมูลเซิร์ฟเวอร์หรือการตั้งค่าไม่ถูกต้อง', 400)
  }
  const changes = parseSettingsPatch(body.changes)
  if (!changes) return failure('ค่าการตั้งค่าไม่ถูกต้อง', 400)

  let userId: string
  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === body.guildId)) return failure('คุณไม่มีสิทธิ์จัดการเซิร์ฟเวอร์นี้', 403)
    userId = viewer.id
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return failure('เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง', 401)
    return failure('ตรวจสอบสิทธิ์กับ Discord ไม่สำเร็จ โปรดลองอีกครั้ง', 503)
  }

  try {
    const settings = await updateGuildDashboardSettings(config, body.guildId, userId, changes)
    return settings ? NextResponse.json({ settings }, { headers: responseHeaders }) : failure('ยังไม่มีข้อมูลของเซิร์ฟเวอร์นี้ใน Prism', 404)
  } catch {
    return failure('บันทึกการตั้งค่าไม่สำเร็จ โปรดลองอีกครั้ง', 503)
  }
}

import 'server-only'
import type { DashboardSettings } from '@/types/dashboard'
import { isSnowflake } from './config'

const defaultSettings: DashboardSettings = {
  locale: 'th',
  prefix: '!',
  xpEnabled: false,
  levelNotifications: false,
  ticketEnabled: false,
  musicEnabled: false,
  djRoleId: null,
  moderationLogChannelId: null,
}

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'
const isOptionalId = (value: unknown): value is string | null => value === null || isSnowflake(value)

const validators = {
  locale: (value: unknown): value is 'th' | 'en' => value === 'th' || value === 'en',
  prefix: (value: unknown): value is string => typeof value === 'string' && /^[^\s\p{C}]{1,5}$/u.test(value),
  xpEnabled: isBoolean,
  levelNotifications: isBoolean,
  ticketEnabled: isBoolean,
  musicEnabled: isBoolean,
  djRoleId: isOptionalId,
  moderationLogChannelId: isOptionalId,
} satisfies { [K in keyof DashboardSettings]: (value: unknown) => value is DashboardSettings[K] }

function validSettingKey(key: string): key is keyof DashboardSettings {
  return Object.hasOwn(validators, key)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseSettingsPatch(value: unknown): Partial<DashboardSettings> | null {
  if (!isObject(value)) return null
  const entries = Object.entries(value)
  if (!entries.length || !entries.every(([key, item]) => validSettingKey(key) && validators[key](item))) return null
  return Object.fromEntries(entries)
}

export function readSettings(value: unknown): DashboardSettings {
  if (!isObject(value)) return { ...defaultSettings }
  const entries = Object.entries(value).filter(([key, item]) => validSettingKey(key) && validators[key](item))
  return { ...defaultSettings, ...Object.fromEntries(entries) }
}

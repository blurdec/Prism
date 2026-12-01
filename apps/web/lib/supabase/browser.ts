import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function getSupabaseBrowser() {
  if (typeof window === 'undefined') throw new Error('Supabase browser client requires a browser')
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishable?.startsWith('sb_publishable_')) {
    throw new Error('Supabase browser client configuration is missing or invalid')
  }

  return client ??= createClient(url, publishable)
}

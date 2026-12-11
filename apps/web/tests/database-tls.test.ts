import { X509Certificate } from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { databaseTls, runtimeDatabaseUrl } from '../lib/supabase/database-tls'

test('trusts the official Supabase CA only for Supabase database endpoints', () => {
  for (const hostname of ['aws-0-ap-northeast-2.pooler.supabase.com', 'db.abcdefghijklmnopqrst.supabase.co']) {
    const tls = databaseTls(hostname)
    assert.ok(tls && tls.rejectUnauthorized)
    const certificate = tls.ca?.at(-1)
    assert.ok(certificate)
    assert.equal(new X509Certificate(certificate).fingerprint256, '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA')
  }
  assert.deepEqual(databaseTls('aws-0-example.pooler.supabase.com.invalid'), { rejectUnauthorized: true })
  assert.equal(databaseTls('127.0.0.1'), false)
})

test('runtime queries use the Supabase pooler in transaction mode; other hosts are left alone', () => {
  assert.equal(runtimeDatabaseUrl('postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:5432/postgres'),
    'postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres')
  assert.equal(runtimeDatabaseUrl('postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres'),
    'postgresql://u:p@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres')
  assert.equal(runtimeDatabaseUrl('postgresql://u:p@db.example.supabase.co:5432/postgres'), 'postgresql://u:p@db.example.supabase.co:5432/postgres')
  assert.equal(runtimeDatabaseUrl('postgres://localhost/prism'), 'postgres://localhost/prism')
})

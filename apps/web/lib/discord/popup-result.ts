import 'server-only'
import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { oauthReturnPath } from './oauth'

type Flow = 'login' | 'invite'
type Result = 'success' | 'failed' | 'unavailable' | 'unverified'

export function popupResult(flow: Flow, result: Result, returnTo?: string) {
  const nonce = randomBytes(18).toString('base64')
  const message = result === 'success' ? (flow === 'login' ? 'You are signed in to Prism.' : 'Prism was invited successfully.')
    : result === 'unverified' ? 'The installation could not be verified.' : 'Discord authorization could not be completed.'
  const payload = JSON.stringify({ flow, result })
  const destination = oauthReturnPath(returnTo) ?? '/'
  const separator = destination.includes('?') ? '&' : '?'
  const fallback = JSON.stringify(destination + (flow === 'login' ? separator + 'auth=' + result : ''))
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prism · Discord</title><style nonce="${nonce}">body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0d14;color:#eef2ff;font:16px system-ui,sans-serif}main{padding:2rem;text-align:center;max-width:26rem}a{color:#9ce8f2}</style></head><body><main><h1>Prism.</h1><p>${message}</p><p>You can close this window or <a href="${destination}">return to Prism</a>.</p></main><script nonce="${nonce}">const payload={...${payload},at:Date.now()};try{localStorage.setItem('prism-discord-result',JSON.stringify(payload));}catch{}try{const channel=new BroadcastChannel('prism-discord-result');channel.postMessage(payload);channel.close();}catch{}window.close();setTimeout(()=>window.location.replace(${fallback}),350);</script></body></html>`
  return new NextResponse(html, { headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'`,
  } })
}

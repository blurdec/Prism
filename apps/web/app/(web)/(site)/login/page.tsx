import Link from '@/components/i18n/link'
import { LoginArt } from '@/components/fui/login-art'
import { getLocale } from '@/lib/site-locale'
import { localize, localizePath } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'
import { DISCORD_AUTH_PATH } from '@/lib/dashboard/config'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    title: localize(locale, 'เข้าสู่ระบบ', 'Sign in'),
    description: localize(locale, 'เข้าสู่ระบบด้วย Discord เพื่อจัดการเซิร์ฟเวอร์ของคุณ', 'Sign in with Discord to manage your servers.'),
    path: '/login', locale, index: false,
  })
}

/** Only same-site paths may be used as the post-login destination. */
function safeReturn(value: string | string[] | undefined) {
  const path = typeof value === 'string' ? value : ''
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\') ? path : '/dashboard'
}

/* Layout and copy follow docs/previews/prism-fui-concept.html (LOGIN). */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string | string[] }> }) {
  const locale = await getLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const { returnTo } = await searchParams
  const signIn = localizePath(`${DISCORD_AUTH_PATH}?returnTo=${encodeURIComponent(safeReturn(returnTo))}`, locale)

  return (
    <main className="auth">
      <LoginArt />
      <div className="form"><div className="in">
        <Link className="logo" href="/" aria-label="Prism"><svg className="lt" role="img" aria-label="Prism"><use href="#i-wm" /></svg></Link>
        <p className="m">SIGN IN</p>
        <h1>{t('ยินดีต้อนรับ', 'Welcome')} <span>{t('กลับมา', 'back.')}</span></h1>
        <p className="lead" style={{ fontSize: 16 }}>{t('เข้าสู่ระบบด้วย Discord เพื่อดูเซิร์ฟเวอร์ที่คุณเป็นเจ้าของหรือมีสิทธิ์จัดการ', 'Sign in with Discord to see the servers you own or manage.')}</p>
        <ul className="scopes">
          <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg><div>{t('ชื่อผู้ใช้และรูปโปรไฟล์', 'Your username and avatar')}<span>Discord scope: identify</span></div></li>
          <li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 10h18" /></svg><div>{t('เซิร์ฟเวอร์ที่คุณอยู่', 'The servers you’re in')}<span>{t('Discord scope: guilds · Prism แสดงเฉพาะเซิร์ฟเวอร์ที่คุณจัดการได้', 'Discord scope: guilds · Prism lists only ones you manage')}</span></div></li>
        </ul>
        <a className="btn dc" href={signIn}><svg><use href="#i-dc" /></svg>{t('ดำเนินการต่อด้วย Discord', 'Continue with Discord')}</a>
        <Link className="back" href="/">{t('กลับไปหน้าแรก Prism', 'Back to Prism home')}</Link>
        <p className="note" style={{ textAlign: 'center', marginTop: 18 }}>{t('Prism ไม่เห็นรหัสผ่าน Discord ของคุณ', 'Prism never sees your Discord password.')}</p>
      </div></div>
    </main>
  )
}

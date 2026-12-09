// Text to speech: Prism reads the chat aloud in the voice channel, like a TTS bot. Speech comes from Google
// Translate's voice (the same one most free TTS bots use), played through Lavalink's HTTP source, so the node must
// have `http: true`. Members' searches never reach that source: /play only passes allow-listed music links.

/** Voices members can pick with /tts join or /tts voice. Thai is the default. */
export const ttsLanguages = ['th', 'en', 'ja', 'ko', 'zh-CN', 'vi', 'id', 'fr', 'de', 'es'] as const
export type TtsLanguage = typeof ttsLanguages[number]
export const isTtsLanguage = (value: string): value is TtsLanguage => ttsLanguages.some(item => item === value)

/** Google reads at most about 200 characters per request; longer messages are cut. */
export const speechLimit = 200

export function ttsUrl(text: string, lang: TtsLanguage) {
  const url = new URL('https://translate.google.com/translate_tts')
  url.search = new URLSearchParams({ ie: 'UTF-8', client: 'tw-ob', tl: lang, q: text }).toString()
  return url.href
}

const said: Record<string, string> = { th: '{name} บอกว่า {text}', en: '{name} said {text}' }
const words: Record<string, { link: string; file: string }> = {
  th: { link: 'ลิงก์', file: 'ส่งไฟล์' }, en: { link: 'link', file: 'sent a file' },
}

/**
 * What Prism says for one message. `content` is Discord's clean content (mentions already turned into names).
 * The speaker's name is read only when someone else spoke last, so a run of messages stays short.
 */
export function speechText(input: { content: string; attachments: number; speaker: string; speakerId: string; previousSpeakerId: string | null; lang: TtsLanguage }) {
  const word = words[input.lang] ?? words.en!
  let text = input.content
    .replace(/<a?:(\w{1,32}):\d{17,20}>/g, ' $1 ')
    .replace(/https?:\/\/\S+/gi, ` ${word.link} `)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\|\|[\s\S]*?\|\|/g, ' ')
    .replace(/[*_~`>#|]/g, ' ')
    .replace(/[\p{C}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/[\p{L}\p{N}]/u.test(text)) text = input.attachments ? word.file : ''
  if (!text) return null
  const name = input.speaker.replace(/[\p{C}*_~`>#|]/gu, '').trim().slice(0, 32)
  const line = name && input.speakerId !== input.previousSpeakerId
    ? (said[input.lang] ?? '{name}: {text}').replace('{name}', name).replace('{text}', text)
    : text
  return line.slice(0, speechLimit)
}

const names: Record<TtsLanguage, [string, string]> = {
  th: ['ภาษาไทย', 'Thai'], en: ['ภาษาอังกฤษ', 'English'], ja: ['ภาษาญี่ปุ่น', 'Japanese'], ko: ['ภาษาเกาหลี', 'Korean'],
  'zh-CN': ['ภาษาจีน', 'Chinese'], vi: ['ภาษาเวียดนาม', 'Vietnamese'], id: ['ภาษาอินโดนีเซีย', 'Indonesian'],
  fr: ['ภาษาฝรั่งเศส', 'French'], de: ['ภาษาเยอรมัน', 'German'], es: ['ภาษาสเปน', 'Spanish'],
}
export const languageName = (lang: TtsLanguage, locale: 'th' | 'en') => names[lang][locale === 'th' ? 0 : 1]

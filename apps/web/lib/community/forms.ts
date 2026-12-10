import { isSnowflake } from '../../types/discord'

// Forms builder: each server keeps up to 10 forms in prism.guilds.settings_json (module "forms"). A panel button
// opens a Discord modal with the form's questions; each response is stored in prism_community.form_submissions and
// posted to the review channel, where staff approve (optionally giving a role) or deny once.

export const formLimits = { forms: 10, questions: 5, title: 45, description: 1000, button: 40, label: 45, placeholder: 100, short: 300, paragraph: 1000, options: [2, 25] as const, option: 100 } as const
// 'choice' is a dropdown in the modal (Discord's string select inside a label); its answers are the option texts.
export type FormQuestion = { label: string; style: 'short' | 'paragraph' | 'choice'; required: boolean; placeholder: string; options?: string[] }
export type FormDefinition = {
  id: string; enabled: boolean; title: string; description: string; buttonLabel: string; questions: FormQuestion[]
  reviewChannelId: string | null; approveRoleId: string | null; panelChannelId: string | null; panelMessageId: string | null
}
export type FormSettings = { forms: FormDefinition[] }
export const defaultForms = (): FormSettings => ({ forms: [] })

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length && keys.every(key => key in value)
const optionalId = (value: unknown): value is string | null => value === null || isSnowflake(value)
function text(value: unknown, max: number, min = 1) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length >= min && trimmed.length <= max && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(trimmed) ? trimmed : null
}

const questionKeys = ['label', 'style', 'required', 'placeholder'] as const
const formKeys = ['id', 'enabled', 'title', 'description', 'buttonLabel', 'questions', 'reviewChannelId', 'approveRoleId', 'panelChannelId', 'panelMessageId'] as const

export function parseForms(value: unknown): FormSettings | null {
  if (!record(value) || !exact(value, ['forms']) || !Array.isArray(value.forms) || value.forms.length > formLimits.forms) return null
  const forms: FormDefinition[] = []
  for (const item of value.forms) {
    if (!record(item) || !exact(item, formKeys) || typeof item.id !== 'string' || !/^[a-z0-9]{8}$/.test(item.id)
      || forms.some(form => form.id === item.id) || typeof item.enabled !== 'boolean') return null
    const title = text(item.title, formLimits.title)
    const description = text(item.description, formLimits.description, 0)
    const buttonLabel = text(item.buttonLabel, formLimits.button)
    if (title === null || description === null || buttonLabel === null || !optionalId(item.reviewChannelId) || !optionalId(item.approveRoleId)
      || !optionalId(item.panelChannelId) || !optionalId(item.panelMessageId) || !Array.isArray(item.questions)
      || item.questions.length < 1 || item.questions.length > formLimits.questions) return null
    if (item.enabled && !item.reviewChannelId) return null
    const questions: FormQuestion[] = []
    for (const question of item.questions) {
      const choice = record(question) && question.style === 'choice'
      if (!record(question) || !exact(question, choice ? [...questionKeys, 'options'] : questionKeys)
        || (question.style !== 'short' && question.style !== 'paragraph' && !choice) || typeof question.required !== 'boolean') return null
      const label = text(question.label, formLimits.label)
      const placeholder = text(question.placeholder, formLimits.placeholder, 0)
      if (label === null || placeholder === null) return null
      if (!choice) { questions.push({ label, style: question.style as 'short' | 'paragraph', required: question.required, placeholder }); continue }
      const raw = question.options
      if (!Array.isArray(raw) || raw.length < formLimits.options[0] || raw.length > formLimits.options[1]) return null
      const options = raw.map(option => text(option, formLimits.option))
      if (options.some(option => option === null) || new Set(options).size !== options.length) return null
      questions.push({ label, style: 'choice', required: question.required, placeholder, options: options as string[] })
    }
    forms.push({
      id: item.id, enabled: item.enabled, title, description, buttonLabel, questions,
      reviewChannelId: item.reviewChannelId, approveRoleId: item.approveRoleId,
      panelChannelId: item.panelChannelId, panelMessageId: item.panelMessageId,
    })
  }
  return { forms }
}

// ---------- Discord payloads ----------

export const formPrefix = 'prism:form:'
export const formOpenId = (formId: string) => `${formPrefix}open:${formId}`
export const formSubmitId = (formId: string) => `${formPrefix}submit:${formId}`
export const formReviewId = (action: 'approve' | 'deny', submissionId: number) => `${formPrefix}${action}:${submissionId}`

export type FormControl =
  | { action: 'open' | 'submit'; formId: string }
  | { action: 'approve' | 'deny'; submissionId: number }
export function parseFormControl(customId: string): FormControl | null {
  const form = /^prism:form:(open|submit):([a-z0-9]{8})$/.exec(customId)
  if (form) return { action: form[1] as 'open' | 'submit', formId: form[2]! }
  const review = /^prism:form:(approve|deny):([1-9][0-9]{0,15})$/.exec(customId)
  return review ? { action: review[1] as 'approve' | 'deny', submissionId: Number(review[2]) } : null
}

export function formPanelPayload(form: FormDefinition) {
  return {
    allowed_mentions: { parse: [] },
    embeds: [{ title: form.title, description: form.description || undefined, color: 0xa78bfa }],
    components: [{ type: 1, components: [{ type: 2, style: 1, label: form.buttonLabel, custom_id: formOpenId(form.id) }] }],
  }
}

export function formModal(form: FormDefinition) {
  return {
    custom_id: formSubmitId(form.id),
    title: form.title,
    components: form.questions.map((question, index) => question.style === 'choice' ? {
      type: 18, label: question.label,
      component: {
        type: 3, custom_id: 'q' + index, required: question.required, min_values: question.required ? 1 : 0, max_values: 1,
        options: (question.options ?? []).map((option, at) => ({ label: option, value: String(at) })),
        ...(question.placeholder ? { placeholder: question.placeholder } : {}),
      },
    } : {
      type: 18, label: question.label,
      component: {
        type: 4, custom_id: 'q' + index, style: question.style === 'short' ? 1 : 2, required: question.required,
        max_length: question.style === 'short' ? formLimits.short : formLimits.paragraph,
        ...(question.placeholder ? { placeholder: question.placeholder } : {}),
      },
    }),
  }
}

// Reads the submitted modal against the current form: every question once, required ones answered, within limits.
export function parseFormAnswers(form: FormDefinition, data: unknown): string[] | null {
  if (!record(data) || !Array.isArray(data.components) || data.components.length !== form.questions.length) return null
  const answers: string[] = []
  for (const [index, question] of form.questions.entries()) {
    const label = data.components[index]
    const input = record(label) ? label.component : null
    if (question.style === 'choice') {
      if (!record(label) || label.type !== 18 || !record(input) || input.type !== 3 || input.custom_id !== 'q' + index || !Array.isArray(input.values) || input.values.length > 1) return null
      const picked = input.values[0]
      const option = typeof picked === 'string' && /^\d{1,2}$/.test(picked) ? question.options?.[Number(picked)] : undefined
      if ((picked !== undefined && option === undefined) || (question.required && !option)) return null
      answers.push(option ?? '')
      continue
    }
    if (!record(label) || label.type !== 18 || !record(input) || input.type !== 4 || input.custom_id !== 'q' + index || typeof input.value !== 'string') return null
    const value = input.value.trim()
    const max = question.style === 'short' ? formLimits.short : formLimits.paragraph
    if ((question.required && !value) || value.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) return null
    answers.push(value)
  }
  return answers
}

export function formReviewPayload(form: FormDefinition, submissionId: number, userId: string, answers: string[]) {
  return {
    allowed_mentions: { parse: [] },
    embeds: [{
      title: `${form.title} · #${submissionId}`.slice(0, 256), color: 0xa78bfa,
      description: `<@${userId}> (${userId})`,
      fields: form.questions.map((question, index) => ({ name: question.label, value: (answers[index] || '—').slice(0, 1024) })),
    }],
    components: [{ type: 1, components: [
      { type: 2, style: 3, label: 'Approve', custom_id: formReviewId('approve', submissionId) },
      { type: 2, style: 4, label: 'Deny', custom_id: formReviewId('deny', submissionId) },
    ] }],
  }
}

type Locale = 'th' | 'en'
export const formCopy = {
  unavailable: { th: 'ฟอร์มนี้ปิดหรือถูกลบแล้ว', en: 'This form is closed or no longer exists.' },
  busy: { th: 'Prism โหลดฟอร์มไม่ทัน ลองกดอีกครั้ง', en: 'Prism could not load the form in time. Press the button again.' },
  invalid: { th: 'คำตอบไม่ครบหรือยาวเกินไป เปิดฟอร์มแล้วลองใหม่', en: 'Some answers are missing or too long. Open the form and try again.' },
  saved: { th: 'ส่งคำตอบแล้ว ทีมงานจะตรวจและแจ้งผลทาง DM ถ้าเปิดรับข้อความ', en: 'Your response was sent. Staff will review it and DM you the result if your DMs are open.' },
  pending: { th: 'คุณมีคำตอบที่รอตรวจอยู่แล้วสำหรับฟอร์มนี้', en: 'You already have a response waiting for review on this form.' },
  review: { th: 'Prism ส่งคำตอบไปห้องตรวจไม่ได้ แจ้งผู้ดูแลให้ตรวจสิทธิ์ของบอทในห้องตรวจ', en: 'Prism could not post to the review channel. Ask a server manager to check Prism’s permissions there.' },
  failed: { th: 'Prism บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Prism could not save that. Try again shortly.' },
  staff: { th: 'ต้องมีสิทธิ์ Manage Messages ในห้องนี้จึงจะตรวจคำตอบได้', en: 'You need Manage Messages in this channel to review responses.' },
  roles: { th: 'ต้องมีสิทธิ์ Manage Roles เพื่ออนุมัติฟอร์มที่ให้บทบาท', en: 'You need Manage Roles to approve a form that gives a role.' },
  closed: { th: 'คำตอบนี้ถูกตรวจไปแล้ว', en: 'This response was already reviewed.' },
  member: { th: 'ใช้ฟอร์มนี้ได้เฉพาะสมาชิกที่ผ่านการยืนยันแล้ว', en: 'Only verified members can use this form.' },
} as const

export function formDecisionText(locale: Locale, decision: 'approved' | 'denied', reviewerId: string, roleProblem: string | null) {
  const th = locale === 'th'
  const head = decision === 'approved' ? (th ? `✅ อนุมัติโดย <@${reviewerId}>` : `✅ Approved by <@${reviewerId}>`) : (th ? `❌ ปฏิเสธโดย <@${reviewerId}>` : `❌ Denied by <@${reviewerId}>`)
  return roleProblem ? `${head}\n${th ? 'ให้บทบาทไม่ได้: ' : 'Role not given: '}${roleProblem}` : head
}

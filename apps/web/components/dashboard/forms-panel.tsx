'use client'

import { useState } from 'react'
import { formLimits, type FormDefinition, type FormQuestion, type FormSettings } from '@/lib/community/forms'
import {
  ChannelPicker, EmptyState, LoadState, Notice, SaveButton, SelectField, TextField, Toggle, dateFormat, errorText, number, roleOptions, send, shortId,
  useDashboardData, useModuleSave, type PickerChannel, type PickerRole, type Result,
} from './form-kit'

type Submission = { id: number; formId: string; userId: string; status: string; answers: string[]; createdAt: string; reviewedBy: string | null }
type Loaded = {
  settings: FormSettings; databaseAvailable: boolean; counts: Record<string, { pending: number; total: number }>
  submissions: Submission[]; channels: PickerChannel[]; roles: PickerRole[]
}
const endpoint = '/api/dashboard/forms'

const blankForm = (index: number): FormDefinition => ({
  id: shortId(), enabled: false, title: `Application ${index}`, description: '', buttonLabel: 'Apply',
  questions: [{ label: 'Why do you want to join?', style: 'paragraph', required: true, placeholder: '' }],
  reviewChannelId: null, approveRoleId: null, panelChannelId: null, panelMessageId: null,
})

export function FormsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<FormSettings | null>(null)
  const saver = useModuleSave<FormSettings>(endpoint, guildId, 'forms', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  const [publishTo, setPublishTo] = useState<Record<string, string>>({})
  const [publishing, setPublishing] = useState<string | null>(null)
  const [publishResult, setPublishResult] = useState<Result>(null)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (forms: FormDefinition[]) => { saver.setResult(null); setDraft({ forms }) }
  const setForm = (index: number, value: Partial<FormDefinition>) => update(settings.forms.map((form, position) => position === index ? { ...form, ...value } : form))
  const setQuestion = (index: number, at: number, value: Partial<FormQuestion>) =>
    setForm(index, { questions: settings.forms[index]!.questions.map((question, position) => position === at ? { ...question, ...value } : question) })
  const missingReview = settings.forms.some(form => form.enabled && !form.reviewChannelId)
  const textChannels = data.channels.filter(channel => channel.type === 0 || channel.type === 5)

  async function publish(form: FormDefinition) {
    const channelId = publishTo[form.id] ?? form.panelChannelId ?? ''
    if (!channelId || publishing || !data) return
    setPublishing(form.id)
    setPublishResult(null)
    try {
      const body = await send<{ panel: { channelId: string; messageId: string } }>(endpoint, 'POST', guildId, { action: 'publish', formId: form.id, channelId })
      const forms = data.settings.forms.map(item => item.id === form.id ? { ...item, panelChannelId: body.panel.channelId, panelMessageId: body.panel.messageId } : item)
      setData({ ...data, settings: { forms } })
      setPublishResult({ tone: 'ok', text: `“${form.title}” panel is live in Discord.` })
    } catch (cause) {
      setPublishResult({ tone: 'error', text: errorText(cause, 'Could not publish the panel.') })
    } finally { setPublishing(null) }
  }

  return <div className="min-w-0 space-y-6">
    {!data.databaseAvailable && <Notice tone="warn">Form responses are not stored yet. The server owner needs to apply migration 20261205000600 in Supabase; until then members cannot submit.</Notice>}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-3xl gap-4">
      {settings.forms.length === 0 && <EmptyState title="No forms yet" reason="Forms collect applications, reports or requests from members through a Discord pop-up."
        action="Add a form, choose a review channel, save, then publish its panel." />}
      {settings.forms.map((form, index) => {
        const saved = data.settings.forms.find(item => item.id === form.id)
        const counts = data.counts[form.id]
        return <fieldset key={form.id} className="grid min-w-0 gap-3 rounded-xl border border-white/10 p-4">
          <legend className="px-1 text-sm font-semibold">{form.title || 'Untitled form'}</legend>
          <Toggle label="Form is open" checked={form.enabled} onChange={enabled => setForm(index, { enabled })}
            hint="When off, the panel button tells members the form is closed." />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Title (shown on the pop-up)" example="Staff application" value={form.title} max={formLimits.title} onChange={title => setForm(index, { title })} />
            <TextField label="Button label" example="Apply" value={form.buttonLabel} max={formLimits.button} onChange={buttonLabel => setForm(index, { buttonLabel })} />
          </div>
          <TextField label="Panel message" example="Tell us about yourself. Staff reply within 48 hours." value={form.description} max={formLimits.description}
            required={false} multiline onChange={description => setForm(index, { description })} />
          <fieldset className="grid gap-3"><legend className="text-sm font-medium">Questions <span className="muted font-normal">({form.questions.length}/{formLimits.questions})</span></legend>
            {form.questions.map((question, at) => <div key={at} className="grid gap-2 rounded-lg border border-white/10 p-3">
              <TextField label={`Question ${at + 1}`} example="How old are you?" value={question.label} max={formLimits.label} onChange={label => setQuestion(index, at, { label })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="Answer type" value={question.style} empty="Choose a type"
                  options={[{ id: 'short', label: `Short (up to ${formLimits.short} characters)` }, { id: 'paragraph', label: `Paragraph (up to ${number.format(formLimits.paragraph)} characters)` },
                    { id: 'choice', label: `Dropdown (${formLimits.options[0]}–${formLimits.options[1]} choices)` }]}
                  onChange={style => setQuestion(index, at, style === 'choice'
                    ? { style: 'choice', options: question.options?.length ? question.options : ['Option 1', 'Option 2'] }
                    : { style: style === 'short' ? 'short' : 'paragraph', options: undefined })} />
                <TextField label="Placeholder" example="e.g. 21" value={question.placeholder} max={formLimits.placeholder} required={false} onChange={placeholder => setQuestion(index, at, { placeholder })} />
              </div>
              {question.style === 'choice' && <TextField label="Choices (one per line)" example={'Thailand\nJapan\nOther'} multiline rows={4}
                max={formLimits.options[1] * (formLimits.option + 1)} value={(question.options ?? []).join('\n')}
                hint={`${formLimits.options[0]}–${formLimits.options[1]} different choices, up to ${formLimits.option} characters each. Members pick one from a dropdown.`}
                onChange={value => setQuestion(index, at, { options: value.split('\n').map(line => line.trimStart()).slice(0, formLimits.options[1]) })} />}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Toggle label="Required" checked={question.required} onChange={required => setQuestion(index, at, { required })} />
                {form.questions.length > 1 && <button type="button" className="button min-h-11"
                  onClick={() => setForm(index, { questions: form.questions.filter((_, position) => position !== at) })}>Remove question</button>}
              </div>
            </div>)}
            {form.questions.length < formLimits.questions && <button type="button" className="button min-h-11 w-fit"
              onClick={() => setForm(index, { questions: [...form.questions, { label: `Question ${form.questions.length + 1}`, style: 'short', required: false, placeholder: '' }] })}>Add question</button>}
          </fieldset>
          <ChannelPicker label="Review channel" value={form.reviewChannelId ?? ''} channels={textChannels}
            hint="Each response is posted here with Approve and Deny buttons. Reviewers need Manage Messages in this channel."
            onChange={id => setForm(index, { reviewChannelId: id || null })} />
          <SelectField label="Role given on approval" value={form.approveRoleId} empty="No role" options={roleOptions(data.roles, true)}
            hint="Optional. The reviewer needs Manage Roles, and both they and Prism must be above this role."
            onChange={approveRoleId => setForm(index, { approveRoleId })} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="muted text-xs">{counts ? `${number.format(counts.pending)} waiting · ${number.format(counts.total)} responses` : 'No responses yet'}</span>
            <button type="button" className="button min-h-11" onClick={() => update(settings.forms.filter((_, position) => position !== index))}>Remove form</button>
          </div>
          {saved?.enabled ? <div className="grid gap-2 rounded-lg border border-white/10 p-3">
            <ChannelPicker label="Panel channel" value={publishTo[form.id] ?? saved.panelChannelId ?? ''} channels={textChannels}
              hint="Where members see the form button. Publishing again in the same channel updates the existing panel."
              onChange={id => setPublishTo({ ...publishTo, [form.id]: id })} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="button min-h-11" disabled={publishing !== null || !(publishTo[form.id] ?? saved.panelChannelId) || !!draft}
                onClick={() => void publish(saved)}>{publishing === form.id ? 'Publishing…' : 'Publish panel'}</button>
              {saved.panelChannelId && saved.panelMessageId && <a className="button min-h-11" target="_blank" rel="noopener noreferrer"
                href={`https://discord.com/channels/${guildId}/${saved.panelChannelId}/${saved.panelMessageId}`}>Open Discord panel</a>}
            </div>
            {draft && <p className="muted text-xs">Save your changes before publishing.</p>}
          </div> : <p className="muted text-xs">Turn the form on and save to publish its panel.</p>}
        </fieldset>
      })}
      {settings.forms.length < formLimits.forms && <button type="button" className="button min-h-11 w-fit"
        onClick={() => update([...settings.forms, blankForm(settings.forms.length + 1)])}>Add form</button>}
      {missingReview && <Notice tone="warn">Choose a review channel for every open form.</Notice>}
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={missingReview || !draft} />
    </form>
    {publishResult && <Notice tone={publishResult.tone}>{publishResult.text}</Notice>}

    <section className="grid max-w-3xl min-w-0 gap-3" aria-labelledby="form-responses">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="form-responses" className="text-base font-semibold">Latest responses</h3>
        <button type="button" className="button min-h-11" onClick={() => setReload(value => value + 1)}>Refresh</button>
      </div>
      {data.submissions.length === 0 ? <EmptyState title="No responses yet" reason="Responses appear here and in each form’s review channel."
        action="Publish a panel and submit a test response from Discord." /> :
        <ul className="grid gap-3">{data.submissions.map(row => {
          const form = data.settings.forms.find(item => item.id === row.formId)
          return <li key={row.id} className="grid min-w-0 gap-2 rounded-lg border border-white/10 p-3">
            <p className="muted break-words text-xs">#{row.id} · {form?.title ?? 'Removed form'} · member {row.userId} · {dateFormat.format(new Date(row.createdAt))} · <span className="font-semibold">{row.status}</span></p>
            <dl className="grid gap-1 text-sm">{row.answers.map((answer, at) => <div key={at} className="min-w-0">
              <dt className="muted text-xs">{form?.questions[at]?.label ?? `Question ${at + 1}`}</dt>
              <dd className="whitespace-pre-wrap break-words">{answer || '—'}</dd>
            </div>)}</dl>
          </li>
        })}</ul>}
      <p className="muted text-xs">Approve or deny in the review channel in Discord, so the decision, role and audit reason happen in one place.</p>
    </section>
  </div>
}

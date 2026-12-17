import { useState, type FormEvent } from 'react'
import { SETTINGS } from '../../config'
import { NAME_MAX_LENGTH, UNIVERSITY_MAX_LENGTH, validateEntry } from '../../domain/participant'
import type { Participant } from '../../domain/types'
import { enterSession } from '../../repository'

/** S1 入場：大学名・氏名・生年月日を入力し、同意して入場する */
export function EntryForm({
  sessionId,
  online,
  onEntered,
}: {
  sessionId: string
  online: boolean
  onEntered: (p: Participant) => void
}) {
  const [university, setUniversity] = useState('')
  const [name, setName] = useState('')
  const [birthdate, setBirthdate] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const input = { university, name, birthdate }
    const found = validateEntry(input)
    if (!agreed) found.push('内容をご確認のうえ、同意のチェックを入れてください。')
    setErrors(found)
    if (found.length > 0) return
    setBusy(true)
    try {
      onEntered(await enterSession(sessionId, input))
    } catch (err) {
      setErrors([err instanceof Error ? err.message : String(err)])
      setBusy(false)
    }
  }

  return (
    <form className="form student-form" onSubmit={onSubmit} noValidate>
      <h1>入場</h1>
      <p className="muted">以下を入力して入場してください。ブラウザを閉じてしまった場合も、同じ内容で入場すると回答が引き継がれます。</p>

      <label className="field">
        <span className="field-label">大学名</span>
        <input
          type="text"
          value={university}
          maxLength={UNIVERSITY_MAX_LENGTH}
          onChange={(e) => setUniversity(e.target.value)}
          autoComplete="organization"
          placeholder="例：〇〇大学"
        />
      </label>
      <label className="field">
        <span className="field-label">氏名</span>
        <input
          type="text"
          value={name}
          maxLength={NAME_MAX_LENGTH}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          placeholder="例：山田 太郎"
        />
      </label>
      <label className="field">
        <span className="field-label">生年月日</span>
        <input type="date" value={birthdate} min="1950-01-01" onChange={(e) => setBirthdate(e.target.value)} autoComplete="bday" />
        <span className="field-help">同姓同名の方と区別するために使います。</span>
      </label>

      <div className="consent">
        <p className="consent-title">情報の取り扱いについて</p>
        <p className="consent-text">{SETTINGS.consentText}</p>
      </div>
      <label className="check">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{SETTINGS.consentCheckboxLabel}</span>
      </label>

      {errors.length > 0 && (
        <div className="notice notice-warn" role="alert">
          {errors.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      )}

      <button className="btn btn-block btn-large" type="submit" disabled={busy || !agreed || !online}>
        {busy ? '入場しています…' : '入場する'}
      </button>
    </form>
  )
}

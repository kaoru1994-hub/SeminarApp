import { useEffect, useState } from 'react'
import { charCount, checkAnswer, sameAnswer } from '../../domain/answer'
import { OTHER_LABEL, OTHER_MAX_LENGTH, TEXT_MAX_LENGTH, choiceLabels, type Question } from '../../domain/questions'
import { EMPTY_ANSWER, type AnswerInput, type Participant, type ScaleValue } from '../../domain/types'
import { AppError, getMyAnswer, submitAnswer } from '../../repository'

type Props = {
  sessionId: string
  participant: Participant
  question: Question
  online: boolean
  onLostAccess: () => void
}

/** S3 回答：開いている設問1問だけを表示し、送信する。設問が開いている間は修正して再送信できる。 */
export function AnswerForm({ sessionId, participant, question: q, online, onLostAccess }: Props) {
  const [input, setInput] = useState<AnswerInput>(EMPTY_ANSWER)
  const [saved, setSaved] = useState<AnswerInput | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  // 送信済みの回答があれば表示する（再読み込み・再入場のときの引き継ぎ）
  useEffect(() => {
    let active = true
    getMyAnswer(sessionId, participant.id, q.id)
      .then((a) => {
        if (!active) return
        if (a) {
          setInput(a)
          setSaved(a)
        }
      })
      .catch((e) => {
        if (active && e instanceof AppError && e.kind === 'permission') onLostAccess()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [sessionId, participant.id, q.id, onLostAccess])

  const update = (patch: Partial<AnswerInput>) => {
    setInput((prev) => ({ ...prev, ...patch }))
    setError('')
  }

  // 素早く続けて押しても取りこぼさないよう、直前の状態をもとに更新する
  function toggleChoice(label: string) {
    setError('')
    setInput((prev) => {
      if (q.type === 'single') return { ...prev, choices: [label] }
      const selected = prev.choices.includes(label)
      if (!selected && q.maxSelections !== null && prev.choices.length >= q.maxSelections) return prev
      return { ...prev, choices: selected ? prev.choices.filter((c) => c !== label) : [...prev.choices, label] }
    })
  }

  async function send() {
    const check = checkAnswer(q, input)
    if (!check.ok) {
      setError(check.error)
      return
    }
    setSending(true)
    setError('')
    try {
      await submitAnswer(sessionId, participant.id, q.id, check.value)
      setSaved(check.value)
      setInput(check.value)
    } catch (e) {
      if (e instanceof AppError && e.kind === 'permission') {
        // 設問が閉じられた直後なら、画面は自動で待機に戻る。それ以外は入場が外れたとみなす。
        setError(e.message)
      } else {
        setError(e instanceof Error ? e.message : String(e))
      }
    } finally {
      setSending(false)
    }
  }

  const dirty = saved === null || !sameAnswer(saved, input)
  const isChoice = q.type === 'single' || q.type === 'multiple'
  const atMax = q.type === 'multiple' && q.maxSelections !== null && input.choices.length >= q.maxSelections

  return (
    <section className="answer">
      <p className="answer-no">Q{q.order}</p>
      <h1 className="answer-text">{q.text}</h1>
      {q.type === 'single' && <p className="answer-hint">1つ選んでください</p>}
      {q.type === 'scale4' && <p className="answer-hint">1〜4から1つ選んでください</p>}
      {q.type === 'text' && <p className="answer-hint">自由に入力してください</p>}
      {q.type === 'multiple' && (
        <p className="answer-hint">
          {q.maxSelections !== null ? `${q.maxSelections}つまで選べます（${input.choices.length}／${q.maxSelections}）` : 'いくつでも選べます'}
        </p>
      )}

      {loading ? (
        <p className="muted">読み込んでいます…</p>
      ) : (
        <>
          {isChoice && (
            <div className="choices" role={q.type === 'single' ? 'radiogroup' : 'group'}>
              {choiceLabels(q).map((label) => {
                const selected = input.choices.includes(label)
                return (
                  <button
                    key={label}
                    type="button"
                    role={q.type === 'single' ? 'radio' : 'checkbox'}
                    aria-checked={selected}
                    className={selected ? 'choice is-selected' : 'choice'}
                    disabled={!selected && atMax}
                    onClick={() => toggleChoice(label)}
                  >
                    <span className="choice-mark" aria-hidden="true">
                      {selected ? '✓' : ''}
                    </span>
                    {label}
                  </button>
                )
              })}
            </div>
          )}

          {isChoice && input.choices.includes(OTHER_LABEL) && (
            <label className="field">
              <span className="field-label">「その他」の内容（必須・{OTHER_MAX_LENGTH}文字まで）</span>
              <input type="text" value={input.otherText} onChange={(e) => update({ otherText: e.target.value })} />
              <span className={charCount(input.otherText) > OTHER_MAX_LENGTH ? 'counter over' : 'counter'}>
                {charCount(input.otherText)}／{OTHER_MAX_LENGTH}文字
              </span>
            </label>
          )}

          {q.type === 'scale4' && q.scaleLabels && (
            <div className="scale" role="radiogroup">
              {([1, 2, 3, 4] as ScaleValue[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={input.scale === n}
                  className={input.scale === n ? 'scale-item is-selected' : 'scale-item'}
                  onClick={() => update({ scale: n })}
                >
                  <span className="scale-number">{n}</span>
                  <span className="scale-label">{n === 1 ? q.scaleLabels!.min : n === 4 ? q.scaleLabels!.max : ''}</span>
                </button>
              ))}
            </div>
          )}

          {q.type === 'text' && (
            <label className="field">
              <span className="field-label">回答（{TEXT_MAX_LENGTH}文字まで）</span>
              <textarea rows={5} value={input.text} onChange={(e) => update({ text: e.target.value })} />
              <span className={charCount(input.text) > TEXT_MAX_LENGTH ? 'counter over' : 'counter'}>
                {charCount(input.text)}／{TEXT_MAX_LENGTH}文字
              </span>
            </label>
          )}

          {error && (
            <p className="notice notice-warn" role="alert">
              {error}
            </p>
          )}
          {!online && <p className="notice notice-warn">通信が不安定です。接続が戻ってから送信してください。</p>}
          {saved && !dirty && (
            <p className="notice notice-done" role="status">
              回答しました。この設問が開いている間は、内容を変えて送信し直せます。
            </p>
          )}
          {saved && dirty && <p className="notice">変更はまだ送信されていません。</p>}

          <button className="btn btn-block btn-large" type="button" disabled={sending || !online || !dirty} onClick={send}>
            {sending ? '送信しています…' : saved ? (dirty ? '修正して送信' : '送信済み') : '送信'}
          </button>
        </>
      )}
    </section>
  )
}

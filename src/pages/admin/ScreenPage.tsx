import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { AdminGuard } from '../../components/AdminGuard'
import { QrImage } from '../../components/QrPanel'
import { aggregate, percent, type QuestionResult } from '../../domain/aggregate'
import { QUESTIONS, findQuestion, type Question } from '../../domain/questions'
import { studentUrl } from '../../domain/urls'
import { useSessionLive } from '../../hooks/useSessionLive'

/**
 * A4 投影：集計結果を会場のスクリーン（またはオンラインの画面共有）に大きく表示する。
 * 学生の氏名・大学名は一切表示しない。
 */
export function ScreenPage() {
  const { sessionId } = useParams()
  return <AdminGuard>{() => <Screen sessionId={sessionId!} />}</AdminGuard>
}

/** 表示の切り替え：auto＝開いている設問に合わせる、qr＝入場案内、それ以外＝設問ID */
type Mode = 'auto' | 'qr' | string

function Screen({ sessionId }: { sessionId: string }) {
  const { session, participants, answers, error } = useSessionLive(sessionId)
  const [mode, setMode] = useState<Mode>('auto')
  const barVisible = useIdleVisible()

  // ← → キーで設問を手動で切り替える
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLSelectElement) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      setMode((m) => {
        const current = m === 'auto' ? (session?.openQuestionId ?? session?.lastQuestionId) : m
        const i = QUESTIONS.findIndex((q) => q.id === current)
        const next = e.key === 'ArrowRight' ? QUESTIONS[i + 1] : QUESTIONS[i - 1]
        return next ? next.id : m
      })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [session?.openQuestionId, session?.lastQuestionId])

  if (session === undefined) return <p className="screen-center muted">読み込んでいます…</p>
  if (session === null) return <p className="screen-center">説明会が見つかりません。</p>

  // 表示する内容を決める
  let shown: Question | undefined
  if (mode === 'auto') shown = findQuestion(session.openQuestionId ?? session.lastQuestionId)
  else if (mode !== 'qr') shown = findQuestion(mode)
  const showQr = mode === 'qr' || (mode === 'auto' && !shown)
  const isOpen = shown?.id === session.openQuestionId

  return (
    <div className="screen">
      {error && <p className="screen-error">{error}</p>}

      {showQr || !shown ? (
        <QrView code={session.code} entered={participants.length} />
      ) : (
        <ResultView
          question={shown}
          result={aggregate(shown, answers)}
          entered={participants.length}
          isOpen={isOpen}
        />
      )}

      <div className={barVisible ? 'screen-bar' : 'screen-bar is-hidden'}>
        <label>
          表示：
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="auto">開いている設問に自動で合わせる</option>
            <option value="qr">入場案内（QRコード）</option>
            {QUESTIONS.map((q) => (
              <option key={q.id} value={q.id}>
                Q{q.order} {q.text.length > 24 ? `${q.text.slice(0, 24)}…` : q.text}
              </option>
            ))}
          </select>
        </label>
        <span className="muted">← → キーでも切り替えられます</span>
        <button className="btn btn-small btn-outline" onClick={toggleFullscreen}>
          全画面表示
        </button>
      </div>
    </div>
  )
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.()
}

/** マウスを3秒動かさないと操作バーを隠す（投影中に邪魔にならないように） */
function useIdleVisible(): boolean {
  const [visible, setVisible] = useState(true)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const show = () => {
      setVisible(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setVisible(false), 3000)
    }
    show()
    window.addEventListener('mousemove', show)
    window.addEventListener('keydown', show)
    return () => {
      window.removeEventListener('mousemove', show)
      window.removeEventListener('keydown', show)
      window.clearTimeout(timer.current)
    }
  }, [])
  return visible
}

function QrView({ code, entered }: { code: string; entered: number }) {
  const url = studentUrl(code)
  const size = Math.max(240, Math.min(window.innerHeight * 0.55, window.innerWidth * 0.4))
  return (
    <div className="screen-qr">
      <h1 className="screen-title">スマートフォンで読み取って入場してください</h1>
      <QrImage url={url} size={Math.round(size)} />
      <p className="screen-url">{url}</p>
      <p className="screen-meta">入場者 {entered}人</p>
    </div>
  )
}

function ResultView({
  question: q,
  result,
  entered,
  isOpen,
}: {
  question: Question
  result: QuestionResult
  entered: number
  isOpen: boolean
}) {
  return (
    <div className="screen-result">
      <header className="screen-head">
        <p className="screen-qno">
          Q{q.order}
          <span className={isOpen ? 'screen-state is-open' : 'screen-state'}>{isOpen ? '回答受付中' : '締め切り'}</span>
        </p>
        <h1 className="screen-title">{q.text}</h1>
        <p className="screen-meta">
          回答 <strong>{result.respondents}</strong>／{entered}人（回答率 {percent(result.respondents, entered)}%）
          {q.type === 'multiple' && '　※複数選択のため、割合は回答者数に対する割合です'}
        </p>
      </header>

      {result.kind === 'choice' && (
        <div className={result.otherTexts.length > 0 ? 'screen-choice has-others' : 'screen-choice'}>
          <BarList rows={result.rows.map((r) => ({ key: r.label, label: r.label, count: r.count }))} total={result.respondents} />
          {result.otherTexts.length > 0 && (
            <section className="screen-others">
              <h2>「その他」の回答</h2>
              <ul>
                {result.otherTexts.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {result.kind === 'scale' && (
        <div className="screen-scale">
          <BarList
            rows={result.rows.map((r) => ({ key: String(r.value), label: r.label ? `${r.value}　${r.label}` : String(r.value), count: r.count }))}
            total={result.respondents}
          />
          <div className="screen-average">
            <span className="screen-average-label">平均</span>
            <span className="screen-average-value">{result.average === null ? '—' : result.average.toFixed(1)}</span>
            <span className="screen-average-label">（4段階）</span>
          </div>
        </div>
      )}

      {result.kind === 'text' &&
        (result.texts.length === 0 ? (
          <p className="screen-empty">回答をお待ちしています</p>
        ) : (
          <ul className={result.texts.length > 8 ? 'screen-texts is-many' : result.texts.length <= 4 ? 'screen-texts is-few' : 'screen-texts'}>
            {result.texts.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        ))}
    </div>
  )
}

/** 横棒グラフ。色だけに頼らず、人数と割合を数字でも表示する。 */
function BarList({ rows, total }: { rows: { key: string; label: string; count: number }[]; total: number }) {
  return (
    <ul className="bars">
      {rows.map((r) => {
        const pct = percent(r.count, total)
        return (
          <li key={r.key} className="bar-row">
            <span className="bar-label">{r.label}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ width: `${total > 0 ? (r.count / total) * 100 : 0}%` }} />
            </span>
            <span className="bar-value">
              <strong>{r.count}</strong>人<span className="bar-pct">（{pct}%）</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

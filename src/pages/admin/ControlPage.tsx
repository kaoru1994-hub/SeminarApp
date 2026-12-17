import { useState } from 'react'
import { useParams } from 'react-router'
import { AdminBar, AdminGuard } from '../../components/AdminGuard'
import { PageShell } from '../../components/PageShell'
import { SessionStatusControls, StatusBadge } from '../../components/SessionStatusControls'
import { QUESTIONS, QUESTION_TYPE_LABEL, findQuestion, type Question } from '../../domain/questions'
import { formatDate } from '../../domain/format'
import type { Session } from '../../domain/types'
import { rateText, useSessionLive } from '../../hooks/useSessionLive'
import { setOpenQuestion } from '../../repository'

/** A3 進行：設問の開閉と回答状況の確認（スマホで片手操作できるレイアウト） */
export function ControlPage() {
  const { sessionId } = useParams()
  return (
    <AdminGuard>
      {(user) => (
        <PageShell title="進行">
          <AdminBar user={user} sessionId={sessionId} />
          <Control sessionId={sessionId!} />
        </PageShell>
      )}
    </AdminGuard>
  )
}

/** 「次の設問を開く」で開く設問：開いている設問（なければ最後に開いた設問）の次 */
function nextQuestion(session: Session): Question | null {
  const base = session.openQuestionId ?? session.lastQuestionId
  if (!base) return QUESTIONS[0] ?? null
  const i = QUESTIONS.findIndex((q) => q.id === base)
  return QUESTIONS[i + 1] ?? null
}

function Control({ sessionId }: { sessionId: string }) {
  const { session, participants, countByQuestion, error } = useSessionLive(sessionId)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  if (session === undefined) return <p className="muted">読み込んでいます…</p>
  if (session === null) return <p className="notice notice-warn">説明会が見つかりません。削除された可能性があります。</p>

  const open = findQuestion(session.openQuestionId)
  const next = nextQuestion(session)
  const total = participants.length
  const canOperate = session.status === '開催中'

  async function setOpen(questionId: string | null) {
    setBusy(true)
    setActionError('')
    try {
      await setOpenQuestion(session!, questionId)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* 常に画面上部に表示：入場者数と開いている設問 */}
      <div className="control-sticky">
        <div className="control-summary">
          <span>
            <StatusBadge status={session.status} />
          </span>
          <span>
            入場者 <strong className="big-number">{total}</strong> 人
          </span>
        </div>
        <div className="control-open">
          {open ? (
            <>
              <span className="muted">開いている設問</span>
              <span>
                <strong>Q{open.order}</strong> {open.text}
              </span>
              <span>回答 {rateText(countByQuestion.get(open.id) ?? 0, total)}</span>
            </>
          ) : (
            <span className="muted">開いている設問はありません</span>
          )}
        </div>
        <div className="control-actions">
          <button
            className="btn btn-block"
            disabled={busy || !canOperate || !next}
            onClick={() => next && setOpen(next.id)}
          >
            {next ? `次の設問を開く（Q${next.order}）` : '最後の設問です'}
          </button>
          {open && (
            <button className="btn btn-outline btn-block" disabled={busy} onClick={() => setOpen(null)}>
              Q{open.order}を閉じる
            </button>
          )}
        </div>
      </div>

      {error && <p className="notice notice-warn">{error}</p>}
      {actionError && <p className="notice notice-warn">{actionError}</p>}
      {!canOperate && (
        <p className="notice">
          {session.status === '準備中'
            ? '「開催中」にすると、学生が入場でき、設問を開けるようになります。'
            : '説明会は終了しています。設問は開けません。'}
        </p>
      )}

      <ol className="question-list">
        {QUESTIONS.map((q) => {
          const isOpen = q.id === session.openQuestionId
          const count = countByQuestion.get(q.id) ?? 0
          return (
            <li key={q.id} className={isOpen ? 'question-item is-open' : 'question-item'}>
              <div className="question-item-head">
                <span className="question-no">Q{q.order}</span>
                <span className="muted">
                  {QUESTION_TYPE_LABEL[q.type]}　スライド{q.slides}
                </span>
                {isOpen && <span className="badge badge-live">回答受付中</span>}
              </div>
              <p className="question-item-text">{q.text}</p>
              <div className="question-item-foot">
                <span>回答 {rateText(count, total)}</span>
                {isOpen ? (
                  <button className="btn btn-small btn-outline" disabled={busy} onClick={() => setOpen(null)}>
                    閉じる
                  </button>
                ) : (
                  <button className="btn btn-small" disabled={busy || !canOperate} onClick={() => setOpen(q.id)}>
                    開く
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      <section className="section">
        <h2 className="section-title">説明会の状態</h2>
        <p className="muted">
          {formatDate(session.date)}　{session.format}　コード {session.code}
        </p>
        <SessionStatusControls session={session} />
      </section>
    </>
  )
}

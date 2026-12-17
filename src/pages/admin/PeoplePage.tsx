import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { AdminBar, AdminGuard } from '../../components/AdminGuard'
import { PageShell } from '../../components/PageShell'
import { answerText } from '../../domain/aggregate'
import { formatDate, formatDateTime, formatYmd } from '../../domain/format'
import { QUESTIONS } from '../../domain/questions'
import type { Answer, Participant } from '../../domain/types'
import { useSessionLive } from '../../hooks/useSessionLive'

/** A5 個人別回答：入場者の一覧と、学生ごとの全回答。投影しない前提の画面。 */
export function PeoplePage() {
  const { sessionId } = useParams()
  return (
    <AdminGuard>
      {(user) => (
        <PageShell title="個人別回答" noProjection wide>
          <AdminBar user={user} sessionId={sessionId} />
          <People sessionId={sessionId!} />
        </PageShell>
      )}
    </AdminGuard>
  )
}

function People({ sessionId }: { sessionId: string }) {
  const { session, participants, answers, error } = useSessionLive(sessionId)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // 参加者ごとの回答（設問ID → 回答）
  const answersByPerson = useMemo(() => {
    const map = new Map<string, Map<string, Answer>>()
    for (const a of answers) {
      if (!map.has(a.participantId)) map.set(a.participantId, new Map())
      map.get(a.participantId)!.set(a.questionId, a)
    }
    return map
  }, [answers])

  if (session === undefined) return <p className="muted">読み込んでいます…</p>
  if (session === null) return <p className="notice notice-warn">説明会が見つかりません。削除された可能性があります。</p>

  const selected = participants.find((p) => p.id === selectedId) ?? null

  return (
    <>
      <p className="muted">
        {formatDate(session.date)}　{session.format}　入場者 {participants.length}人
      </p>
      {error && <p className="notice notice-warn">{error}</p>}

      {participants.length === 0 ? (
        <p className="muted">まだ入場者はいません。</p>
      ) : (
        <div className="people-layout">
          <div className="table-scroll people-list">
            <table className="plain">
              <thead>
                <tr>
                  <th>大学名</th>
                  <th>氏名</th>
                  <th>生年月日</th>
                  <th>入場時刻</th>
                  <th>回答数</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => (
                  <tr
                    key={p.id}
                    className={p.id === selectedId ? 'row-selected row-clickable' : 'row-clickable'}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <td style={{ minWidth: '7em' }}>{p.university}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="link-button" onClick={() => setSelectedId(p.id)}>
                        {p.name}
                      </button>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatYmd(p.birthdate)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{p.joinedAt ? formatDateTime(p.joinedAt) : '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {answersByPerson.get(p.id)?.size ?? 0}／{QUESTIONS.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selected ? (
            <PersonDetail participant={selected} answers={answersByPerson.get(selected.id)} />
          ) : (
            <p className="muted people-hint">一覧の氏名を選ぶと、その学生の全回答を表示します。</p>
          )}
        </div>
      )}
    </>
  )
}

function PersonDetail({ participant: p, answers }: { participant: Participant; answers?: Map<string, Answer> }) {
  return (
    <section className="people-detail">
      <h2 className="section-title">
        {p.name}（{p.university}）
      </h2>
      <p className="muted">
        生年月日 {formatYmd(p.birthdate)}　入場 {p.joinedAt ? formatDateTime(p.joinedAt) : '—'}
      </p>
      <dl className="answer-list">
        {QUESTIONS.map((q) => {
          const text = answerText(q, answers?.get(q.id))
          return (
            <div key={q.id} className="answer-list-item">
              <dt>
                <span className="question-no">Q{q.order}</span> {q.text}
              </dt>
              <dd className={text === '未回答' ? 'muted' : undefined}>{text}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

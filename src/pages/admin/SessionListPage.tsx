import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AdminBar, AdminGuard } from '../../components/AdminGuard'
import { PageShell } from '../../components/PageShell'
import { QrImage, QrOverlay } from '../../components/QrPanel'
import { studentUrl } from '../../domain/urls'
import { SessionStatusControls, StatusBadge } from '../../components/SessionStatusControls'
import { SESSION_FORMATS, type Session, type SessionFormat } from '../../domain/types'
import { formatDate, formatDateTime, todayString } from '../../domain/format'
import { createSession, watchSessions } from '../../repository'

/** A2 説明会一覧 */
export function SessionListPage() {
  return (
    <AdminGuard>
      {(user) => (
        <PageShell title="説明会一覧" wide>
          <AdminBar user={user} />
          <SessionList />
        </PageShell>
      )}
    </AdminGuard>
  )
}

function SessionList() {
  const [sessions, setSessions] = useState<Session[] | null>(null)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => watchSessions(setSessions, setError), [])

  const selected = sessions?.find((s) => s.id === selectedId) ?? null

  return (
    <>
      <CreateSessionForm onCreated={(s) => setSelectedId(s.id)} />

      <h2 className="section-title section">説明会</h2>
      {error && <p className="notice notice-warn">{error}</p>}
      {sessions === null ? (
        <p className="muted">読み込んでいます…</p>
      ) : sessions.length === 0 ? (
        <p className="muted">説明会はまだありません。上の「説明会を作成」から作成してください。</p>
      ) : (
        <div className="table-scroll">
          <table className="plain">
            <thead>
              <tr>
                <th>開催日</th>
                <th>形式</th>
                <th>状態</th>
                <th>説明会コード</th>
                <th>メモ</th>
                <th>削除予定日</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id} className={s.id === selectedId ? 'row-selected' : undefined}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDate(s.date)}</td>
                  <td>{s.format}</td>
                  <td>
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="mono">{s.code}</td>
                  <td>{s.memo}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{s.purgeAfter ? formatDateTime(s.purgeAfter) : '終了後に決定'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="link-button" onClick={() => setSelectedId(s.id)}>
                      詳細
                    </button>
                    <Link to={`/admin/${s.id}/control`}>進行画面</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <SessionDetail session={selected} onClose={() => setSelectedId(null)} />}
    </>
  )
}

function CreateSessionForm({ onCreated }: { onCreated: (s: Session) => void }) {
  const [date, setDate] = useState(todayString())
  const [format, setFormat] = useState<SessionFormat>('対面')
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const s = await createSession({ date, format, memo })
      setMemo('')
      onCreated(s)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section">
      <h2 className="section-title">説明会を作成</h2>
      <form className="form form-inline" onSubmit={onSubmit}>
        <label className="field">
          <span className="field-label">開催日</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <fieldset className="field">
          <legend className="field-label">開催形式</legend>
          <div className="radio-row">
            {SESSION_FORMATS.map((f) => (
              <label key={f} className="radio">
                <input type="radio" name="format" checked={format === f} onChange={() => setFormat(f)} />
                {f}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field field-grow">
          <span className="field-label">メモ（任意。学生には表示されません）</span>
          <input type="text" value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)} />
        </label>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? '作成しています…' : '説明会を作成'}
        </button>
      </form>
      {error && <p className="notice notice-warn">{error}</p>}
    </section>
  )
}

function SessionDetail({ session, onClose }: { session: Session; onClose: () => void }) {
  const [showQr, setShowQr] = useState(false)
  const [copied, setCopied] = useState(false)
  const url = studentUrl(session.code)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('このURLをコピーしてください', url)
    }
  }

  return (
    <section className="section detail">
      <div className="detail-head">
        <h2 className="section-title">
          {formatDate(session.date)}　{session.format}　<StatusBadge status={session.status} />
        </h2>
        <button className="link-button" onClick={onClose}>
          閉じる
        </button>
      </div>

      <div className="detail-body">
        <div>
          <QrImage url={url} size={200} />
        </div>
        <div className="detail-info">
          <p>
            学生用URL：<span className="mono break">{url}</span>
          </p>
          <p className="button-row">
            <button className="btn btn-small btn-outline" onClick={copy}>
              {copied ? 'コピーしました' : 'URLをコピー'}
            </button>
            <button className="btn btn-small btn-outline" onClick={() => setShowQr(true)}>
              QRコードを大きく表示（投影用）
            </button>
          </p>
          {session.memo && <p>メモ：{session.memo}</p>}
          <p className="muted">
            作成：{session.createdAt ? formatDateTime(session.createdAt) : '—'}
            {session.endedAt && `　終了：${formatDateTime(session.endedAt)}`}
          </p>
          <SessionStatusControls session={session} compact />
          <p className="button-row">
            <Link className="btn btn-small" to={`/admin/${session.id}/control`}>
              進行画面を開く
            </Link>
          </p>
        </div>
      </div>

      {showQr && <QrOverlay code={session.code} onClose={() => setShowQr(false)} />}
    </section>
  )
}

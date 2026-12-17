import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AdminBar, AdminGuard } from '../../components/AdminGuard'
import { PageShell } from '../../components/PageShell'
import { QrImage, QrOverlay } from '../../components/QrPanel'
import { studentUrl } from '../../domain/urls'
import { SessionStatusControls, StatusBadge } from '../../components/SessionStatusControls'
import { SESSION_FORMATS, type Session, type SessionFormat } from '../../domain/types'
import { formatDate, formatDateTime, todayString } from '../../domain/format'
import {
  BACKUP_STATE_LABEL,
  backupState,
  isExpired,
  parseBackupJson,
  type BackupFile,
} from '../../domain/backup'
import { checkRestore, createSession, deleteSession, purgeSessionData, restoreBackup, watchSessions } from '../../repository'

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
      {sessions && <ExpiredPanel sessions={sessions} />}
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
                <th>バックアップ</th>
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
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <BackupCell session={s} />
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {s.purgedAt ? (
                      <span className="muted">削除済み（{formatDateTime(s.purgedAt)}）</span>
                    ) : s.purgeAfter ? (
                      <span className={isExpired(s) ? 'text-warn' : undefined}>
                        {formatDateTime(s.purgeAfter)}
                        {isExpired(s) && '（期限切れ）'}
                      </span>
                    ) : (
                      '終了後に決定'
                    )}
                  </td>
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

      <RestoreSection />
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
            <Link className="btn btn-small btn-outline" to={`/admin/${session.id}/export`}>
              出力（PDF・バックアップ）
            </Link>
          </p>
          <p className="muted">
            バックアップ：{session.backupAt ? formatDateTime(session.backupAt) : 'なし'}（<BackupCell session={session} />）
          </p>
          <DeleteSessionButton session={session} onDeleted={onClose} />
        </div>
      </div>

      {showQr && <QrOverlay code={session.code} onClose={() => setShowQr(false)} />}
    </section>
  )
}

function BackupCell({ session }: { session: Session }) {
  const state = backupState(session)
  if (session.purgedAt) return <span className="muted">—</span>
  return <span className={state === 'ok' ? undefined : 'text-warn'}>{BACKUP_STATE_LABEL[state]}</span>
}

/** バックアップが取れていない場合に、確認の文に添える警告 */
function backupWarning(s: Session): string {
  const state = backupState(s)
  if (state === 'none') return '【注意】この説明会のバックアップはまだ取得されていません。削除すると元に戻せません。\n'
  if (state === 'stale') return '【注意】この説明会のバックアップは終了前のもので、その後の回答を含まない可能性があります。\n'
  return ''
}

/**
 * 保存期間（終了から30日）を過ぎた説明会の検出と削除（要件定義書 7-1）。
 * ログインして説明会一覧を開くと自動で検出し、ここに表示する。削除は確認のうえで行う。
 */
function ExpiredPanel({ sessions }: { sessions: Session[] }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const expired = sessions.filter((s) => isExpired(s))

  async function purge() {
    const lines = expired.map(
      (s) => `・${formatDate(s.date)} ${s.format}（バックアップ：${BACKUP_STATE_LABEL[backupState(s)]}）`,
    )
    const noBackup = expired.some((s) => backupState(s) !== 'ok')
    const text =
      (noBackup ? '【注意】バックアップが取得されていない説明会があります。削除すると元に戻せません。\n\n' : '') +
      `次の${expired.length}件の説明会の、参加者と回答のデータを削除します。\n${lines.join('\n')}\n\nよろしいですか？`
    if (!window.confirm(text)) return
    setBusy(true)
    setError('')
    setMessage('')
    let done = 0
    try {
      for (const s of expired) {
        await purgeSessionData(s)
        done++
      }
      setMessage(`${done}件の説明会の、参加者と回答のデータを削除しました。`)
    } catch (e) {
      setError(`${done}件を削除したところで失敗しました（${e instanceof Error ? e.message : String(e)}）。もう一度お試しください。`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={expired.length > 0 ? 'notice notice-warn' : 'section'}>
      {expired.length > 0 ? (
        <>
          <p>
            <strong>保存期間（終了から30日）を過ぎた説明会が{expired.length}件あります。</strong>
            参加者と回答のデータを削除してください。
          </p>
          <ul className="plain-list">
            {expired.map((s) => (
              <li key={s.id}>
                {formatDate(s.date)}　{s.format}　削除予定日 {s.purgeAfter && formatDateTime(s.purgeAfter)}　バックアップ：
                <BackupCell session={s} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">保存期間を過ぎたデータはありません。</p>
      )}
      <p className="button-row">
        <button className={expired.length > 0 ? 'btn' : 'btn btn-small btn-outline'} disabled={busy || expired.length === 0} onClick={purge}>
          {busy ? '削除しています…' : '期限切れデータを削除'}
        </button>
      </p>
      {message && <p className="notice notice-done">{message}</p>}
      {error && <p className="notice notice-warn">{error}</p>}
    </section>
  )
}

/** 説明会そのものを削除する（説明会情報・参加者・回答） */
function DeleteSessionButton({ session, onDeleted }: { session: Session; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    const live = session.status === '開催中' ? '【注意】この説明会は開催中です。学生は回答できなくなります。\n' : ''
    const text =
      live +
      (session.purgedAt ? '' : backupWarning(session)) +
      `\n${formatDate(session.date)} ${session.format} の説明会を削除します。参加者と回答のデータもすべて削除されます。よろしいですか？`
    if (!window.confirm(text.trimStart())) return
    setBusy(true)
    setError('')
    try {
      await deleteSession(session)
      onDeleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <>
      <p className="button-row">
        <button className="btn btn-small btn-danger" disabled={busy} onClick={run}>
          {busy ? '削除しています…' : 'この説明会を削除'}
        </button>
      </p>
      {error && <p className="notice notice-warn">{error}</p>}
    </>
  )
}

/** バックアップ（JSON）から説明会のデータを復元する（誤って削除した場合の復旧用） */
function RestoreSection() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // 同じファイルをもう一度選べるようにする
    if (!file) return
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const backup: BackupFile = parseBackupJson(await file.text())
      const plan = await checkRestore(backup)
      const s = backup.session
      const text =
        `次の内容で復元します。\n\n` +
        `説明会：${formatDate(s.date)} ${s.format}（コード ${s.code}）\n` +
        `参加者：${backup.participants.length}人　回答：${backup.answers.length}件\n` +
        `バックアップの出力日時：${formatDateTime(backup.exportedAt)}\n\n` +
        (plan.sessionExists
          ? '説明会は残っているため、参加者と回答をバックアップの内容で書き戻します（バックアップにない参加者はそのまま残ります）。'
          : '説明会は削除されているため、説明会ごと作り直します。') +
        '\n\nよろしいですか？'
      if (!window.confirm(text)) return
      await restoreBackup(backup)
      setMessage(
        `復元しました（${formatDate(s.date)} ${s.format}、参加者${backup.participants.length}人・回答${backup.answers.length}件）。`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section">
      <h2 className="section-title">バックアップから復元</h2>
      <p className="muted">
        誤ってデータを削除したときに使います。説明会の終了時や「出力」画面でダウンロードしたバックアップ（.json）を選んでください。保存期間（終了から30日）を過ぎたデータは復元できません。
      </p>
      <label className="btn btn-outline file-button">
        {busy ? '復元しています…' : 'バックアップファイルを選ぶ'}
        <input type="file" accept=".json,application/json" disabled={busy} onChange={onFile} hidden />
      </label>
      {message && <p className="notice notice-done">{message}</p>}
      {error && <p className="notice notice-warn">{error}</p>}
    </section>
  )
}

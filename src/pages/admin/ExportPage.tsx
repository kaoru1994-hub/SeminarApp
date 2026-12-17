import { useState } from 'react'
import { useParams } from 'react-router'
import { zipSync } from 'fflate'
import { AdminBar, AdminGuard } from '../../components/AdminGuard'
import { PageShell } from '../../components/PageShell'
import { StatusBadge } from '../../components/SessionStatusControls'
import { BACKUP_STATE_LABEL, backupState, pdfFileName, uniqueNames, zipFileName } from '../../domain/backup'
import { formatDate, formatDateTime, formatYmd } from '../../domain/format'
import { QUESTIONS } from '../../domain/questions'
import type { Answer, Participant, Session } from '../../domain/types'
import { downloadBackup, downloadFile } from '../../export/download'
import { createParticipantPdf } from '../../export/pdf'
import { useSessionLive } from '../../hooks/useSessionLive'

/** A6 出力：学生ごとの回答記録PDFと、バックアップ（JSON・CSV）のダウンロード */
export function ExportPage() {
  const { sessionId } = useParams()
  return (
    <AdminGuard>
      {(user) => (
        <PageShell title="出力" noProjection wide>
          <AdminBar user={user} sessionId={sessionId} />
          <Export sessionId={sessionId!} />
        </PageShell>
      )}
    </AdminGuard>
  )
}

function Export({ sessionId }: { sessionId: string }) {
  const { session, participants, answers, error } = useSessionLive(sessionId)

  if (session === undefined) return <p className="muted">読み込んでいます…</p>
  if (session === null) return <p className="notice notice-warn">説明会が見つかりません。削除された可能性があります。</p>

  return (
    <>
      <p className="muted">
        {formatDate(session.date)}　{session.format}　<StatusBadge status={session.status} />　入場者 {participants.length}人
      </p>
      {error && <p className="notice notice-warn">{error}</p>}

      {session.purgedAt ? (
        <p className="notice">
          保存期間を過ぎたため、参加者と回答のデータは削除済みです（{formatDateTime(session.purgedAt)}）。
          記録は、出力済みのPDFと採用管理システムを確認してください。
        </p>
      ) : (
        <>
          {session.status !== '終了' && (
            <p className="notice">説明会はまだ終了していません。出力する内容は、この時点までの回答です。</p>
          )}
          <PdfSection session={session} participants={participants} answers={answers} />
          <BackupSection session={session} />
        </>
      )}
    </>
  )
}

function PdfSection({ session, participants, answers }: { session: Session; participants: Participant[]; answers: Answer[] }) {
  const [progress, setProgress] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const busy = progress !== '' || busyId !== null

  const names = uniqueNames(participants.map((p) => pdfFileName(session, p)))
  const answered = (p: Participant) => answers.filter((a) => a.participantId === p.id).length

  async function one(p: Participant, name: string) {
    setBusyId(p.id)
    setError('')
    setMessage('')
    try {
      const pdf = await createParticipantPdf({ session, participant: p, answers, now: new Date() })
      downloadFile(name, pdf as BlobPart, 'application/pdf')
      setMessage(`${name} をダウンロードしました。`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusyId(null)
    }
  }

  async function all() {
    setError('')
    setMessage('')
    try {
      const now = new Date()
      const files: Record<string, Uint8Array> = {}
      for (const [i, p] of participants.entries()) {
        setProgress(`PDFを作っています（${i + 1}／${participants.length}人）…`)
        files[names[i]] = await createParticipantPdf({ session, participant: p, answers, now })
      }
      setProgress('ZIPにまとめています…')
      // PDFはすでに圧縮されているので、ZIPでは圧縮しない（速く作れる）
      const zip = zipSync(files, { level: 0, mtime: now })
      const name = zipFileName(session)
      downloadFile(name, zip as BlobPart, 'application/zip')
      setMessage(`${name}（${participants.length}人分）をダウンロードしました。`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setProgress('')
    }
  }

  return (
    <section className="section">
      <h2 className="section-title">回答記録のPDF</h2>
      <p>
        学生1人につき1つのPDF（A4縦）を作ります。ダウンロードしたPDFは、採用一括かんりくんの各学生の画面に保存してください。
      </p>
      {participants.length === 0 ? (
        <p className="muted">入場者がいないため、出力するものはありません。</p>
      ) : (
        <>
          <p className="button-row">
            <button className="btn" disabled={busy} onClick={all}>
              全員分をZIPでダウンロード（{participants.length}人）
            </button>
          </p>
          {progress && <p className="notice">{progress}</p>}
          {message && <p className="notice notice-done">{message}</p>}
          {error && <p className="notice notice-warn">{error}</p>}
          <div className="table-scroll">
            <table className="plain">
              <thead>
                <tr>
                  <th>大学名</th>
                  <th>氏名</th>
                  <th>生年月日</th>
                  <th>回答数</th>
                  <th>ファイル名</th>
                  <th>個別に出力</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p, i) => (
                  <tr key={p.id}>
                    <td style={{ minWidth: '7em' }}>{p.university}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{p.name}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatYmd(p.birthdate)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {answered(p)}／{QUESTIONS.length}
                    </td>
                    <td className="mono break">{names[i]}</td>
                    <td>
                      <button className="btn btn-small btn-outline" disabled={busy} onClick={() => one(p, names[i])}>
                        {busyId === p.id ? '作っています…' : 'PDF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function BackupSection({ session }: { session: Session }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const state = backupState(session)

  async function run(kind: 'json' | 'csv') {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const name = await downloadBackup(session.id, kind, kind === 'json' ? '手動（JSON）' : '手動（CSV）')
      setMessage(`${name} をダウンロードしました。社内の規程の保管場所に保存してください。`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section">
      <h2 className="section-title">バックアップ</h2>
      <p>
        最終取得：{session.backupAt ? formatDateTime(session.backupAt) : 'なし'}（
        <span className={state === 'ok' ? undefined : 'text-warn'}>{BACKUP_STATE_LABEL[state]}</span>）
      </p>
      <p className="muted">
        JSONは、データを誤って削除したときの復元に使います（説明会一覧の「バックアップから復元」）。CSVはExcelで開いて内容を確認するためのもので、復元には使えません。
        どちらも個人情報を含むため、社内の規程の保管場所に保存し、他の場所には置かないでください。
      </p>
      <p className="button-row">
        <button className="btn" disabled={busy} onClick={() => run('json')}>
          JSONをダウンロード（復元用）
        </button>
        <button className="btn btn-outline" disabled={busy} onClick={() => run('csv')}>
          CSVをダウンロード（Excel用）
        </button>
      </p>
      {message && <p className="notice notice-done">{message}</p>}
      {error && <p className="notice notice-warn">{error}</p>}
    </section>
  )
}

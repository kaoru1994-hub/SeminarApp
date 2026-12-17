import { useState } from 'react'
import type { Session } from '../domain/types'
import { downloadBackup } from '../export/download'
import { setSessionStatus } from '../repository'

/** 説明会の状態を切り替えるボタン（準備中 → 開催中 → 終了、誤操作時は 終了 → 開催中） */
export function SessionStatusControls({ session, compact }: { session: Session; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const [backupFailed, setBackupFailed] = useState(false)

  async function change(to: Session['status'], confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setError('')
    setBackupMessage('')
    try {
      await setSessionStatus(session, to)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
      return
    }
    // 終了にした時点で、全データのバックアップ（JSON）を自動でダウンロードする（要件定義書 7-2）
    if (to === '終了') {
      try {
        const name = await downloadBackup(session.id, 'json', '終了時の自動バックアップ')
        setBackupFailed(false)
        setBackupMessage(`バックアップ（${name}）をダウンロードしました。社内の規程の保管場所に保存してください。`)
      } catch (e) {
        setBackupFailed(true)
        setBackupMessage(
          `バックアップを自動でダウンロードできませんでした（${e instanceof Error ? e.message : String(e)}）。「出力」画面から手動でダウンロードしてください。`,
        )
      }
    }
    setBusy(false)
  }

  const cls = compact ? 'btn btn-small' : 'btn'
  return (
    <div className="status-controls">
      {session.status === '準備中' && (
        <button className={cls} disabled={busy} onClick={() => change('開催中')}>
          開催中にする（学生の入場を開始）
        </button>
      )}
      {session.status === '開催中' && (
        <>
          <button
            className={`${cls} btn-outline`}
            disabled={busy}
            onClick={() =>
              change('終了', '説明会を終了します。学生は入場・回答・閲覧ができなくなります。よろしいですか？')
            }
          >
            説明会を終了する
          </button>
        </>
      )}
      {session.status === '終了' && (
        <button
          className={`${cls} btn-outline`}
          disabled={busy}
          onClick={() =>
            change(
              '開催中',
              '終了した説明会を「開催中」に戻します（誤って終了した場合の取り消し用）。学生が再び入場・回答できるようになります。よろしいですか？',
            )
          }
        >
          開催中に戻す
        </button>
      )}
      {error && <p className="notice notice-warn">{error}</p>}
      {backupMessage && <p className={backupFailed ? 'notice notice-warn' : 'notice notice-done'}>{backupMessage}</p>}
    </div>
  )
}

export function StatusBadge({ status }: { status: Session['status'] }) {
  const cls = status === '開催中' ? 'badge badge-live' : status === '終了' ? 'badge badge-ended' : 'badge'
  return <span className={cls}>{status}</span>
}

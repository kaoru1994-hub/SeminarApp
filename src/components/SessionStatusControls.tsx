import { useState } from 'react'
import type { Session } from '../domain/types'
import { setSessionStatus } from '../repository'

/** 説明会の状態を切り替えるボタン（準備中 → 開催中 → 終了、誤操作時は 終了 → 開催中） */
export function SessionStatusControls({ session, compact }: { session: Session; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function change(to: Session['status'], confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setError('')
    try {
      await setSessionStatus(session, to)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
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
    </div>
  )
}

export function StatusBadge({ status }: { status: Session['status'] }) {
  const cls = status === '開催中' ? 'badge badge-live' : status === '終了' ? 'badge badge-ended' : 'badge'
  return <span className={cls}>{status}</span>
}

import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { isAdminUser, signOut, watchAuth, type AuthUser } from '../repository'
import { PageShell } from './PageShell'

type State = { kind: 'loading' } | { kind: 'ok'; user: AuthUser } | { kind: 'forbidden'; user: AuthUser }

/** 人事（admins 登録済み）だけが中身を見られるようにする。未ログインならログイン画面へ移る。 */
export function AdminGuard({ children }: { children: (user: AuthUser) => ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    let active = true
    const unsubscribe = watchAuth(async (user) => {
      if (!user || user.isAnonymous) {
        navigate(`/admin/login?next=${encodeURIComponent(location.pathname)}`, { replace: true })
        return
      }
      const ok = await isAdminUser(user.uid)
      if (active) setState(ok ? { kind: 'ok', user } : { kind: 'forbidden', user })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [navigate, location.pathname])

  if (state.kind === 'loading') {
    return <p className="page muted">確認しています…</p>
  }
  if (state.kind === 'forbidden') {
    return (
      <PageShell title="権限がありません">
        <p>このアカウント（{state.user.email}）には管理者の権限がありません。</p>
        <button className="btn btn-outline" onClick={() => signOut()}>
          ログアウト
        </button>
      </PageShell>
    )
  }
  return <>{children(state.user)}</>
}

/** 人事側の画面の上部に出す、ログイン中のアカウントと移動のリンク */
export function AdminBar({ user, sessionId }: { user: AuthUser; sessionId?: string }) {
  return (
    <nav className="admin-bar">
      <Link to="/admin">説明会一覧</Link>
      {sessionId && (
        <>
          <Link to={`/admin/${sessionId}/control`}>進行</Link>
          <Link to={`/admin/${sessionId}/screen`} target="_blank">
            投影（別タブ）
          </Link>
          <Link to={`/admin/${sessionId}/people`}>個人別回答</Link>
          <Link to={`/admin/${sessionId}/export`}>出力</Link>
        </>
      )}
      <span className="admin-bar-user">
        {user.email}
        <button className="link-button" onClick={() => signOut()}>
          ログアウト
        </button>
      </span>
    </nav>
  )
}

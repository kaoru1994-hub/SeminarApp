import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { PageShell } from '../../components/PageShell'
import { adminSignIn } from '../../repository'

/** A1 ログイン */
export function AdminLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const [params] = useSearchParams()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await adminSignIn(email, password)
      const next = params.get('next')
      navigate(next && next.startsWith('/admin') ? next : '/admin', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PageShell title="管理者ログイン">
      <form className="form" onSubmit={onSubmit} style={{ maxWidth: 420 }}>
        <label className="field">
          <span className="field-label">メールアドレス</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">パスワード</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="notice notice-warn">{error}</p>}
        <button className="btn btn-block" type="submit" disabled={busy}>
          {busy ? 'ログインしています…' : 'ログイン'}
        </button>
      </form>
    </PageShell>
  )
}

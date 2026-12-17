import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { SETTINGS } from '../../config'
import { findQuestion } from '../../domain/questions'
import type { Participant, PublicSession } from '../../domain/types'
import { useOnline } from '../../hooks/useOnline'
import { ensureStudentSignIn, getMyParticipant, watchPublicSession } from '../../repository'
import { AnswerForm } from './AnswerForm'
import { EntryForm } from './EntryForm'

const storageKey = (code: string) => `setsumeikai:participant:${code}`

/**
 * 学生側の画面。説明会の状態に応じて、同じURLのまま次の画面を切り替える。
 * S1 入場 → S2 待機 ⇄ S3 回答 → S4 終了
 */
export function StudentPage() {
  const { code = '' } = useParams()
  const online = useOnline()
  const [auth, setAuth] = useState<'pending' | 'ok' | 'admin' | 'error'>('pending')
  const [pub, setPub] = useState<PublicSession | null | undefined>(undefined)
  const [me, setMe] = useState<Participant | null | undefined>(undefined) // undefined：確認中
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const validCode = /^[a-z0-9]{8,32}$/.test(code)

  // 1. 匿名でログイン（端末にログイン状態を保持するため、再読み込みしても同じ学生として扱える）
  useEffect(() => {
    if (!validCode) return
    ensureStudentSignIn()
      .then((u) => setAuth(u ? 'ok' : 'admin'))
      .catch((e) => {
        setAuth('error')
        setError(e instanceof Error ? e.message : String(e))
      })
  }, [validCode])

  // 2. 説明会の状態と開いている設問をリアルタイムに受け取る
  useEffect(() => {
    if (auth !== 'ok') return
    return watchPublicSession(code, setPub, setError)
  }, [auth, code])

  // 3. 開催中なら、この端末で入場済みかを確かめる（再読み込みしても入場画面に戻らない）
  const sessionId = pub?.sessionId
  const isOpen = pub?.status === '開催中'
  useEffect(() => {
    if (!sessionId || !isOpen) return
    let active = true
    const check = async () => {
      const saved = localStorage.getItem(storageKey(code))
      const p = saved ? await getMyParticipant(sessionId, saved) : null
      if (!active) return
      if (!p) localStorage.removeItem(storageKey(code))
      setMe(p)
    }
    check()
    return () => {
      active = false
    }
  }, [code, sessionId, isOpen])

  const onEntered = useCallback(
    (p: Participant) => {
      localStorage.setItem(storageKey(code), p.id)
      setNotice('')
      setMe(p)
    },
    [code],
  )

  // 別の端末で同じ情報で入場し直された場合など、この端末が参加者から外れたとき
  const onLostAccess = useCallback(() => {
    localStorage.removeItem(storageKey(code))
    setMe(null)
    setNotice('この端末の入場が解除されました。別の端末で入場し直した可能性があります。続ける場合は、もう一度入場してください。')
  }, [code])

  let body: ReactNode
  if (!validCode || pub === null) {
    body = <Message title="URLが正しくありません">人事からご案内したURLまたはQRコードから、もう一度開いてください。</Message>
  } else if (auth === 'admin') {
    body = (
      <Message title="管理者としてログイン中です">
        このブラウザは人事のアカウントでログインしています。学生の画面を試すときは、別のブラウザか、シークレットウィンドウ（プライベートブラウズ）で開いてください。
      </Message>
    )
  } else if (auth === 'error' || (error && pub === undefined)) {
    body = <Message title="接続できませんでした">{error || '通信状態を確認して、ページを再読み込みしてください。'}</Message>
  } else if (pub === undefined) {
    body = <p className="muted center">読み込んでいます…</p>
  } else if (pub.status === '準備中') {
    body = <Message title="開始までお待ちください">説明会が始まると、この画面から入場できるようになります。この画面を開いたままお待ちください。</Message>
  } else if (pub.status === '終了') {
    body = <Message title="説明会は終了しました">本日はご参加いただき、ありがとうございました。</Message>
  } else if (me === undefined) {
    body = <p className="muted center">読み込んでいます…</p>
  } else if (me === null) {
    body = (
      <>
        {notice && <p className="notice notice-warn">{notice}</p>}
        <EntryForm sessionId={pub.sessionId} online={online} onEntered={onEntered} />
      </>
    )
  } else {
    const question = findQuestion(pub.openQuestionId)
    body = question ? (
      // key を設問IDにすることで、設問が切り替わったら未送信の入力内容を破棄する
      <AnswerForm
        key={question.id}
        sessionId={pub.sessionId}
        participant={me}
        question={question}
        online={online}
        onLostAccess={onLostAccess}
      />
    ) : (
      <Message title="次の設問をお待ちください">
        {me.name}さん、入場しました。説明に合わせて設問が表示されます。この画面を開いたままお待ちください。
      </Message>
    )
  }

  return (
    <main className="student">
      {!online && <div className="offline-banner">通信が不安定です。接続が戻るまでお待ちください。</div>}
      {/* 社名と氏名は途中で改行させず、それぞれ1行で表示する（入りきらない分は「…」で省略） */}
      <header className="student-header">
        <span className="student-company">{SETTINGS.companyName}　会社説明会</span>
        {me && pub?.status === '開催中' && <span className="student-name">{me.name}さん</span>}
      </header>
      <div className="student-body">{body}</div>
    </main>
  )
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="student-message">
      <h1>{title}</h1>
      <p>{children}</p>
    </section>
  )
}

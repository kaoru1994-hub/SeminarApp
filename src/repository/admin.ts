// 人事側のデータアクセス：説明会の作成・状態変更・設問の開閉・購読・操作ログ
//
// 説明会本体 sessions/{id} と、学生が読む公開用 publicSessions/{code} は、必ず同じバッチで更新して食い違いを防ぐ。

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore'
import { SETTINGS } from '../config'
import type { Answer, Participant, Session, SessionFormat, SessionStatus } from '../domain/types'
import { firebaseAuth, firestore } from './firebase'
import { toAnswer, toParticipant, toSession } from './convert'
import { toAppError } from './errors'

const db = () => firestore()

/** 操作ログ（要件定義書 第9章）。logs/{自動ID} に日時付きで残す。 */
export function addLog(batch: WriteBatch, session: Pick<Session, 'id' | 'code'>, action: string, detail = '') {
  const user = firebaseAuth().currentUser
  batch.set(doc(collection(db(), 'logs')), {
    sessionId: session.id,
    sessionCode: session.code,
    action,
    detail,
    by: user?.email ?? user?.uid ?? '',
    at: serverTimestamp(),
  })
}

/** 推測されにくい説明会コード（紛らわしい文字を除いた英小文字＋数字10文字） */
function newCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  const rnd = crypto.getRandomValues(new Uint32Array(10))
  return Array.from(rnd, (n) => chars[n % chars.length]).join('')
}

export async function createSession(input: { date: string; format: SessionFormat; memo: string }): Promise<Session> {
  try {
    let code = newCode()
    while ((await getDoc(doc(db(), 'publicSessions', code))).exists()) code = newCode()

    const ref = doc(collection(db(), 'sessions'))
    const batch = writeBatch(db())
    batch.set(ref, {
      code,
      date: input.date,
      format: input.format,
      memo: input.memo.trim(),
      status: '準備中',
      openQuestionId: null,
      lastQuestionId: null,
      createdAt: serverTimestamp(),
      endedAt: null,
      purgeAfter: null,
      backupAt: null,
      purgedAt: null,
    })
    batch.set(doc(db(), 'publicSessions', code), { sessionId: ref.id, status: '準備中', openQuestionId: null })
    addLog(batch, { id: ref.id, code }, '説明会を作成', `${input.date} ${input.format}`)
    await batch.commit()
    return toSession(ref.id, { ...input, code, status: '準備中' })
  } catch (e) {
    throw toAppError(e)
  }
}

const STATUS_LOG: Record<SessionStatus, string> = {
  準備中: '準備中に戻す',
  開催中: '開催中にする',
  終了: '説明会を終了',
}

/** 状態を変える。終了時は開いている設問を閉じ、削除予定日（終了＋保存期間）を記録する。 */
export async function setSessionStatus(session: Session, status: SessionStatus): Promise<void> {
  try {
    const batch = writeBatch(db())
    const update: Record<string, unknown> = { status }
    const pub: Record<string, unknown> = { status }
    if (status === '終了') {
      const now = new Date()
      update.endedAt = Timestamp.fromDate(now)
      update.purgeAfter = Timestamp.fromDate(new Date(now.getTime() + SETTINGS.retentionDays * 86400000))
      update.openQuestionId = null
      pub.openQuestionId = null
    } else {
      update.endedAt = null
      update.purgeAfter = null
    }
    batch.update(doc(db(), 'sessions', session.id), update)
    batch.update(doc(db(), 'publicSessions', session.code), pub)
    const action = session.status === '終了' && status === '開催中' ? '終了から開催中に戻す' : STATUS_LOG[status]
    addLog(batch, session, action)
    await batch.commit()
  } catch (e) {
    throw toAppError(e)
  }
}

/** 設問を開く（questionId）／閉じる（null）。開ける設問は常に1問なので、開くと前の設問は自動で閉じる。 */
export async function setOpenQuestion(session: Session, questionId: string | null): Promise<void> {
  try {
    const batch = writeBatch(db())
    const update: Record<string, unknown> = { openQuestionId: questionId }
    if (questionId) update.lastQuestionId = questionId
    batch.update(doc(db(), 'sessions', session.id), update)
    batch.update(doc(db(), 'publicSessions', session.code), { openQuestionId: questionId })
    if (session.openQuestionId && session.openQuestionId !== questionId) addLog(batch, session, '設問を閉じる', session.openQuestionId)
    if (questionId) addLog(batch, session, '設問を開く', questionId)
    await batch.commit()
  } catch (e) {
    throw toAppError(e)
  }
}

type Unsubscribe = () => void
type OnError = (message: string) => void

export function watchSessions(cb: (list: Session[]) => void, onError: OnError): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'sessions'), orderBy('date', 'desc')),
    (snap) => cb(snap.docs.map((d) => toSession(d.id, d.data()))),
    (e) => onError(toAppError(e).message),
  )
}

export function watchSession(id: string, cb: (s: Session | null) => void, onError: OnError): Unsubscribe {
  return onSnapshot(
    doc(db(), 'sessions', id),
    (snap) => cb(snap.exists() ? toSession(snap.id, snap.data()) : null),
    (e) => onError(toAppError(e).message),
  )
}

export function watchParticipants(sessionId: string, cb: (list: Participant[]) => void, onError: OnError): Unsubscribe {
  return onSnapshot(
    query(collection(db(), 'sessions', sessionId, 'participants'), orderBy('joinedAt')),
    (snap) => cb(snap.docs.map((d) => toParticipant(d.id, d.data()))),
    (e) => onError(toAppError(e).message),
  )
}

export function watchAnswers(sessionId: string, cb: (list: Answer[]) => void, onError: OnError): Unsubscribe {
  return onSnapshot(
    collection(db(), 'sessions', sessionId, 'answers'),
    (snap) => cb(snap.docs.map((d) => toAnswer(d.data()))),
    (e) => onError(toAppError(e).message),
  )
}

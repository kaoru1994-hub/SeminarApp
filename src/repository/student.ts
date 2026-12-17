// 学生側のデータアクセス：公開情報の購読、入場・再入場、自分の回答の読み書き

import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { normalizeText, participantIdOf, type EntryInput } from '../domain/participant'
import type { AnswerInput, Participant, PublicSession } from '../domain/types'
import { firebaseAuth, firestore } from './firebase'
import { toAnswer, toParticipant, toPublicSession } from './convert'
import { AppError, toAppError, withTimeout } from './errors'

const db = () => firestore()
const SEND_TIMEOUT_MS = 10000

/** 説明会の公開情報（状態・開いている設問）を購読する。存在しないコードなら null。 */
export function watchPublicSession(
  code: string,
  cb: (s: PublicSession | null) => void,
  onError: (message: string) => void,
): () => void {
  return onSnapshot(
    doc(db(), 'publicSessions', code),
    (snap) => cb(snap.exists() ? toPublicSession(code, snap.data()) : null),
    (e) => onError(toAppError(e).message),
  )
}

/** この端末で入場済みの参加者を確かめる。別の端末で再入場された場合などは null。 */
export async function getMyParticipant(sessionId: string, participantId: string): Promise<Participant | null> {
  try {
    const snap = await getDoc(doc(db(), 'sessions', sessionId, 'participants', participantId))
    if (!snap.exists()) return null
    const p = toParticipant(snap.id, snap.data())
    return p.uid === firebaseAuth().currentUser?.uid ? p : null
  } catch {
    return null // 他の端末にひも付いている参加者は読めない
  }
}

/**
 * 入場する。同じ説明会で同じ大学名・氏名・生年月日なら同じ参加者IDになり、
 * 既にいる参加者のひも付けをこの端末に付け替える（それまでの回答を引き継ぐ）。
 */
export async function enterSession(sessionId: string, input: EntryInput): Promise<Participant> {
  const uid = firebaseAuth().currentUser?.uid
  if (!uid) throw new AppError('auth', 'ログイン状態を確認できませんでした。ページを再読み込みしてください。')
  const id = participantIdOf(sessionId, input)
  const ref = doc(db(), 'sessions', sessionId, 'participants', id)
  const university = normalizeText(input.university)
  const name = normalizeText(input.name)

  // 文書があるか（読めない＝他の端末にひも付いた既存の参加者）を確かめてから、新規か付け替えかを決める
  let exists: boolean
  try {
    exists = (await withTimeout(getDoc(ref), SEND_TIMEOUT_MS)).exists()
  } catch (e) {
    const err = toAppError(e)
    if (err.kind !== 'permission') throw err
    exists = true
  }

  try {
    if (exists) {
      await withTimeout(setDoc(ref, { uid, consentedAt: serverTimestamp() }, { merge: true }), SEND_TIMEOUT_MS)
      // 最初に入場したときの表記（大学名・氏名）を使う
      const saved = await getMyParticipant(sessionId, id)
      if (saved) return saved
    } else {
      await withTimeout(
        setDoc(ref, {
          university,
          name,
          birthdate: input.birthdate,
          uid,
          consentedAt: serverTimestamp(),
          joinedAt: serverTimestamp(),
        }),
        SEND_TIMEOUT_MS,
      )
    }
  } catch (e) {
    const err = toAppError(e)
    if (err.kind === 'permission') throw new AppError('permission', '入場できませんでした。説明会が開催中か確認してください。')
    throw err
  }
  return { id, university, name, birthdate: input.birthdate, uid, consentedAt: null, joinedAt: null }
}

const answerRef = (sessionId: string, participantId: string, questionId: string) =>
  doc(db(), 'sessions', sessionId, 'answers', `${participantId}_${questionId}`)

/** 自分の回答（未回答なら null） */
export async function getMyAnswer(sessionId: string, participantId: string, questionId: string): Promise<AnswerInput | null> {
  try {
    const snap = await getDoc(answerRef(sessionId, participantId, questionId))
    return snap.exists() ? toAnswer(snap.data()) : null
  } catch (e) {
    throw toAppError(e)
  }
}

/** 回答を送信する（設問が開いている間は何度でも上書きできる） */
export async function submitAnswer(sessionId: string, participantId: string, questionId: string, value: AnswerInput): Promise<void> {
  try {
    await withTimeout(
      setDoc(answerRef(sessionId, participantId, questionId), {
        participantId,
        questionId,
        choices: value.choices,
        otherText: value.otherText,
        scale: value.scale,
        text: value.text,
        updatedAt: serverTimestamp(),
      }),
      SEND_TIMEOUT_MS,
    )
  } catch (e) {
    const err = toAppError(e)
    if (err.kind === 'permission') {
      throw new AppError('permission', '送信できませんでした。設問が締め切られたか、別の端末で入場し直された可能性があります。')
    }
    throw err
  }
}

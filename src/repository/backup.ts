// 人事側のデータアクセス：バックアップ用の全データ取得、取得日時の記録、削除（期限切れ・説明会ごと）、復元
//
// Firestore の1回のまとめ書き（バッチ）は500件までなので、400件ずつに分けて書く。

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  writeBatch,
  type DocumentReference,
  type WriteBatch,
} from 'firebase/firestore'
import type { BackupFile, SessionData } from '../domain/backup'
import type { Session } from '../domain/types'
import { addLog } from './admin'
import { firestore } from './firebase'
import { toAnswer, toParticipant, toSession } from './convert'
import { toAppError } from './errors'

const db = () => firestore()
const CHUNK = 400

/** 説明会1回分の全データ（説明会情報、参加者、回答）を読み込む */
export async function fetchSessionData(sessionId: string): Promise<SessionData> {
  try {
    const snap = await getDoc(doc(db(), 'sessions', sessionId))
    if (!snap.exists()) throw new Error('説明会が見つかりません。削除された可能性があります。')
    const [ps, as] = await Promise.all([
      getDocs(collection(db(), 'sessions', sessionId, 'participants')),
      getDocs(collection(db(), 'sessions', sessionId, 'answers')),
    ])
    const participants = ps.docs
      .map((d) => toParticipant(d.id, d.data()))
      .sort((a, b) => (a.joinedAt?.getTime() ?? 0) - (b.joinedAt?.getTime() ?? 0))
    return { session: toSession(snap.id, snap.data()), participants, answers: as.docs.map((d) => toAnswer(d.data())) }
  } catch (e) {
    throw toAppError(e)
  }
}

/**
 * バックアップの取得を操作ログに残す。復元に使える JSON のときは、取得日時も説明会に記録する
 * （CSV は表計算で見るためのもので、復元には使えないため取得日時は変えない）。
 */
export async function recordBackup(session: Session, detail: string, restorable: boolean): Promise<void> {
  try {
    const batch = writeBatch(db())
    if (restorable) batch.update(doc(db(), 'sessions', session.id), { backupAt: serverTimestamp() })
    addLog(batch, session, 'バックアップを取得', detail)
    await batch.commit()
  } catch (e) {
    throw toAppError(e)
  }
}

/** 文書をまとめて削除する（400件ずつ） */
async function deleteAll(refs: DocumentReference[]) {
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db())
    refs.slice(i, i + CHUNK).forEach((r) => batch.delete(r))
    await batch.commit()
  }
}

async function personalDataRefs(sessionId: string): Promise<DocumentReference[]> {
  const [ps, as] = await Promise.all([
    getDocs(collection(db(), 'sessions', sessionId, 'participants')),
    getDocs(collection(db(), 'sessions', sessionId, 'answers')),
  ])
  return [...as.docs.map((d) => d.ref), ...ps.docs.map((d) => d.ref)]
}

/**
 * 保存期間を過ぎた説明会の、参加者と回答を削除する（要件定義書 7-1）。
 * 説明会の情報（開催日・形式・メモ・コード）は個人情報を含まないため残し、削除した日時を記録する。
 */
export async function purgeSessionData(session: Session): Promise<number> {
  try {
    const refs = await personalDataRefs(session.id)
    await deleteAll(refs)
    const batch = writeBatch(db())
    batch.update(doc(db(), 'sessions', session.id), { purgedAt: serverTimestamp(), openQuestionId: null })
    addLog(batch, session, '期限切れデータを削除', `${refs.length}件`)
    await batch.commit()
    return refs.length
  } catch (e) {
    throw toAppError(e)
  }
}

/** 説明会そのものを削除する（参加者・回答・説明会情報・学生用の公開情報をすべて） */
export async function deleteSession(session: Session): Promise<void> {
  try {
    const refs = await personalDataRefs(session.id)
    await deleteAll(refs)
    const batch = writeBatch(db())
    batch.delete(doc(db(), 'sessions', session.id))
    batch.delete(doc(db(), 'publicSessions', session.code))
    addLog(batch, session, '説明会を削除', `${formatYmdShort(session.date)} 参加者・回答 ${refs.length}件`)
    await batch.commit()
  } catch (e) {
    throw toAppError(e)
  }
}

const formatYmdShort = (ymd: string) => ymd.replaceAll('-', '/')

export type RestorePlan = {
  /** 説明会がまだ残っているか（残っていれば参加者と回答だけを書き戻す） */
  sessionExists: boolean
}

/** 復元できるかを確かめる。できない場合は理由を AppError で返す。 */
export async function checkRestore(backup: BackupFile, now = new Date()): Promise<RestorePlan> {
  const s = backup.session
  if (s.purgeAfter && s.purgeAfter.getTime() <= now.getTime()) {
    throw new Error(
      '保存期間（説明会の終了から30日）を過ぎたデータのため、復元できません。',
    )
  }
  try {
    const [cur, pub] = await Promise.all([
      getDoc(doc(db(), 'sessions', s.id)),
      getDoc(doc(db(), 'publicSessions', s.code)),
    ])
    if (cur.exists()) {
      const current = toSession(cur.id, cur.data())
      if (current.code !== s.code) throw new Error('説明会コードが、現在の説明会と一致しません。別の説明会のファイルではありませんか。')
      if (current.purgedAt) throw new Error('この説明会は保存期間を過ぎてデータを削除済みのため、復元できません。')
      if (current.purgeAfter && current.purgeAfter.getTime() <= now.getTime()) {
        throw new Error('この説明会は保存期間を過ぎているため、復元できません。')
      }
      return { sessionExists: true }
    }
    if (pub.exists() && pub.data().sessionId !== s.id) {
      throw new Error('この説明会コードは別の説明会で使われているため、復元できません。')
    }
    return { sessionExists: false }
  } catch (e) {
    throw toAppError(e)
  }
}

const ts = (d: Date | null) => (d ? Timestamp.fromDate(d) : null)

/**
 * バックアップから復元する（誤って削除した場合の復旧用）。
 * - 説明会が残っている場合：参加者と回答を、バックアップの内容で書き戻す（バックアップにない参加者はそのまま残る）。
 * - 説明会が削除されている場合：説明会情報と学生用の公開情報も作り直す。開いていた設問は閉じた状態にする。
 */
export async function restoreBackup(backup: BackupFile): Promise<RestorePlan> {
  const plan = await checkRestore(backup)
  try {
    const s = backup.session
    const writes: ((b: WriteBatch) => void)[] = []
    for (const p of backup.participants) {
      writes.push((b) =>
        b.set(doc(db(), 'sessions', s.id, 'participants', p.id), {
          university: p.university,
          name: p.name,
          birthdate: p.birthdate,
          uid: p.uid,
          consentedAt: ts(p.consentedAt),
          joinedAt: ts(p.joinedAt),
        }),
      )
    }
    for (const a of backup.answers) {
      writes.push((b) =>
        b.set(doc(db(), 'sessions', s.id, 'answers', `${a.participantId}_${a.questionId}`), {
          participantId: a.participantId,
          questionId: a.questionId,
          choices: a.choices,
          otherText: a.otherText,
          scale: a.scale,
          text: a.text,
          updatedAt: ts(a.updatedAt),
        }),
      )
    }

    // 説明会情報は最後に書く（途中で失敗しても、学生が入れる状態の説明会だけが先にできることを防ぐ）
    for (let i = 0; i < writes.length; i += CHUNK) {
      const batch = writeBatch(db())
      writes.slice(i, i + CHUNK).forEach((w) => w(batch))
      await batch.commit()
    }
    const batch = writeBatch(db())
    if (!plan.sessionExists) {
      batch.set(doc(db(), 'sessions', s.id), {
        code: s.code,
        date: s.date,
        format: s.format,
        memo: s.memo,
        status: s.status,
        openQuestionId: null,
        lastQuestionId: s.lastQuestionId,
        createdAt: ts(s.createdAt),
        endedAt: ts(s.endedAt),
        purgeAfter: ts(s.purgeAfter),
        // 復元に使ったファイル自体がバックアップなので、その出力日時を取得日時とする
        backupAt: ts(s.backupAt && s.backupAt > backup.exportedAt ? s.backupAt : backup.exportedAt),
        purgedAt: null,
      })
      batch.set(doc(db(), 'publicSessions', s.code), { sessionId: s.id, status: s.status, openQuestionId: null })
    }
    addLog(
      batch,
      s,
      'バックアップから復元',
      `参加者${backup.participants.length}人・回答${backup.answers.length}件${plan.sessionExists ? '' : '（説明会を再作成）'}`,
    )
    await batch.commit()
    return plan
  } catch (e) {
    throw toAppError(e)
  }
}

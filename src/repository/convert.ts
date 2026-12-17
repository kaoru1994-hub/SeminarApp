// Firestore の文書をアプリの型に変換する（Timestamp → Date）。repository の中だけで使う。

import { Timestamp, type DocumentData } from 'firebase/firestore'
import type { Answer, Participant, PublicSession, ScaleValue, Session } from '../domain/types'

export function toDate(v: unknown): Date | null {
  return v instanceof Timestamp ? v.toDate() : null
}

export function toSession(id: string, d: DocumentData): Session {
  return {
    id,
    code: d.code,
    date: d.date,
    format: d.format,
    memo: d.memo ?? '',
    status: d.status,
    openQuestionId: d.openQuestionId ?? null,
    lastQuestionId: d.lastQuestionId ?? null,
    createdAt: toDate(d.createdAt),
    endedAt: toDate(d.endedAt),
    purgeAfter: toDate(d.purgeAfter),
    backupAt: toDate(d.backupAt),
    purgedAt: toDate(d.purgedAt),
  }
}

export function toPublicSession(code: string, d: DocumentData): PublicSession {
  return { code, sessionId: d.sessionId, status: d.status, openQuestionId: d.openQuestionId ?? null }
}

export function toParticipant(id: string, d: DocumentData): Participant {
  return {
    id,
    university: d.university,
    name: d.name,
    birthdate: d.birthdate,
    uid: d.uid,
    consentedAt: toDate(d.consentedAt),
    joinedAt: toDate(d.joinedAt),
  }
}

export function toAnswer(d: DocumentData): Answer {
  return {
    participantId: d.participantId,
    questionId: d.questionId,
    choices: Array.isArray(d.choices) ? d.choices : [],
    otherText: d.otherText ?? '',
    scale: (d.scale ?? null) as ScaleValue | null,
    text: d.text ?? '',
    updatedAt: toDate(d.updatedAt),
  }
}

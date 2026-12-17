import { useEffect, useMemo, useState } from 'react'
import type { Answer, Participant, Session } from '../domain/types'
import { watchAnswers, watchParticipants, watchSession } from '../repository'

export type SessionLive = {
  session: Session | null | undefined // undefined：読み込み中、null：存在しない
  participants: Participant[]
  answers: Answer[] // 入場者の回答だけ
  error: string
  /** 設問ごとの回答数 */
  countByQuestion: Map<string, number>
}

/**
 * 人事側の画面用：説明会・参加者・回答を説明会単位でまとめてリアルタイム購読する。
 * 画面を離れると購読を必ず解除する（読み取り回数の節約、要件定義書 9-1）。
 */
export function useSessionLive(sessionId: string | undefined): SessionLive {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [rawAnswers, setRawAnswers] = useState<Answer[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (!sessionId) return
    const subs = [
      watchSession(sessionId, setSession, setError),
      watchParticipants(sessionId, setParticipants, setError),
      watchAnswers(sessionId, setRawAnswers, setError),
    ]
    return () => subs.forEach((unsubscribe) => unsubscribe())
  }, [sessionId])

  return useMemo(() => {
    const ids = new Set(participants.map((p) => p.id))
    const answers = rawAnswers.filter((a) => ids.has(a.participantId))
    const countByQuestion = new Map<string, number>()
    for (const a of answers) countByQuestion.set(a.questionId, (countByQuestion.get(a.questionId) ?? 0) + 1)
    return { session, participants, answers, error, countByQuestion }
  }, [session, participants, rawAnswers, error])
}

/** 回答率の表示（例：「8／12人（67%）」） */
export function rateText(count: number, total: number): string {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0
  return `${count}／${total}人（${pct}%）`
}

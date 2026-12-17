// バックアップ（JSON・CSV）の作成と読み込み、出力ファイルの名前（要件定義書 4-8、7-2）
//
// Firestore には依存しない。日時は ISO 8601 の文字列でファイルに書き、読み込むときに Date に戻す。

import { OTHER_LABEL, QUESTIONS } from './questions'
import { SESSION_FORMATS, type Answer, type Participant, type ScaleValue, type Session, type SessionStatus } from './types'

export const BACKUP_TYPE = 'setsumeikai-backup'
export const BACKUP_VERSION = 1

/** 説明会1回分の全データ（説明会情報、参加者、回答） */
export type SessionData = {
  session: Session
  participants: Participant[]
  answers: Answer[]
}

export type BackupFile = SessionData & { exportedAt: Date }

const pad = (n: number) => String(n).padStart(2, '0')

/** Date → 'YYYYMMDD' */
export function ymdCompact(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
}

/** Date → 'YYYYMMDDHHmmss' */
export function dateTimeCompact(d: Date): string {
  return `${ymdCompact(d)}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

/** ファイル名に使えない文字を「_」に置き換え、空白を取り除く */
export function safeFilePart(s: string): string {
  return s
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '') // 改行・タブも含めて空白を除く
    .slice(0, 60)
}

/** 'YYYY-MM-DD' → 'YYYYMMDD' */
const dateKey = (ymd: string) => ymd.replaceAll('-', '')

/** backup_{開催日YYYYMMDD}_{説明会コード}_{出力日時}.json / .csv */
export function backupFileName(session: Session, now: Date, ext: 'json' | 'csv'): string {
  return `backup_${dateKey(session.date)}_${session.code}_${dateTimeCompact(now)}.${ext}`
}

/** {開催日YYYYMMDD}_{大学名}_{氏名}_{生年月日YYYYMMDD}.pdf */
export function pdfFileName(session: Session, p: Participant): string {
  return `${dateKey(session.date)}_${safeFilePart(p.university)}_${safeFilePart(p.name)}_${dateKey(p.birthdate)}.pdf`
}

/** 全員分のPDFをまとめたZIPの名前 */
export function zipFileName(session: Session): string {
  return `${dateKey(session.date)}_${session.code}_回答記録.zip`
}

/** 同じ名前のファイルが重なったときに「_2」「_3」を付けて区別する */
export function uniqueNames(names: string[]): string[] {
  const used = new Map<string, number>()
  return names.map((n) => {
    const count = (used.get(n) ?? 0) + 1
    used.set(n, count)
    return count === 1 ? n : n.replace(/(\.[a-z]+)$/, `_${count}$1`)
  })
}

// ---- バックアップの状態 ----

export type BackupState = 'ok' | 'none' | 'stale'

/**
 * バックアップが取得済みか。終了より前に取ったバックアップは、その後の回答を含まない可能性があるため「古い」とする。
 * （終了時の自動バックアップは終了の直後に記録されるので、端末の時計のずれを見込んで5分の余裕を持たせる）
 */
export function backupState(s: Pick<Session, 'backupAt' | 'endedAt'>): BackupState {
  if (!s.backupAt) return 'none'
  if (s.endedAt && s.backupAt.getTime() < s.endedAt.getTime() - 5 * 60 * 1000) return 'stale'
  return 'ok'
}

export const BACKUP_STATE_LABEL: Record<BackupState, string> = {
  ok: '取得済み',
  none: '未取得',
  stale: '終了前のもののみ',
}

/** 保存期間を過ぎ、まだ参加者と回答を削除していない説明会か */
export function isExpired(s: Pick<Session, 'purgeAfter' | 'purgedAt'>, now = new Date()): boolean {
  return s.purgeAfter !== null && s.purgedAt === null && s.purgeAfter.getTime() <= now.getTime()
}

// ---- JSON ----

const iso = (d: Date | null) => (d ? d.toISOString() : null)

export function buildBackupJson(data: SessionData, now: Date): string {
  const { session: s } = data
  return JSON.stringify(
    {
      type: BACKUP_TYPE,
      version: BACKUP_VERSION,
      exportedAt: now.toISOString(),
      session: {
        id: s.id,
        code: s.code,
        date: s.date,
        format: s.format,
        memo: s.memo,
        status: s.status,
        openQuestionId: s.openQuestionId,
        lastQuestionId: s.lastQuestionId,
        createdAt: iso(s.createdAt),
        endedAt: iso(s.endedAt),
        purgeAfter: iso(s.purgeAfter),
        backupAt: iso(s.backupAt),
        purgedAt: iso(s.purgedAt),
      },
      participants: data.participants.map((p) => ({
        id: p.id,
        university: p.university,
        name: p.name,
        birthdate: p.birthdate,
        uid: p.uid,
        consentedAt: iso(p.consentedAt),
        joinedAt: iso(p.joinedAt),
      })),
      answers: data.answers.map((a) => ({
        participantId: a.participantId,
        questionId: a.questionId,
        choices: a.choices,
        otherText: a.otherText,
        scale: a.scale,
        text: a.text,
        updatedAt: iso(a.updatedAt),
      })),
    },
    null,
    2,
  )
}

/** バックアップファイルを読み込む。形式が違えば、理由が分かる言葉で止める。 */
export function parseBackupJson(text: string): BackupFile {
  let raw: any
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('JSONファイルとして読み込めません。このアプリで作成したバックアップファイルを選んでください。')
  }
  if (raw?.type !== BACKUP_TYPE) {
    throw new Error('このアプリのバックアップファイルではありません。')
  }
  if (raw.version !== BACKUP_VERSION) {
    throw new Error(`対応していない形式です（形式の版：${String(raw.version)}）。`)
  }

  const fail = (where: string): never => {
    throw new Error(`バックアップファイルの内容が正しくありません（${where}）。ファイルが壊れていないか確認してください。`)
  }
  const str = (v: unknown, where: string): string => (typeof v === 'string' ? v : fail(where))
  const date = (v: unknown, where: string): Date | null => {
    if (v === null || v === undefined) return null
    const d = new Date(str(v, where))
    return Number.isNaN(d.getTime()) ? fail(where) : d
  }
  const ymd = (v: unknown, where: string): string => {
    const s = str(v, where)
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fail(where)
  }

  const s = raw.session ?? fail('説明会')
  const STATUSES: SessionStatus[] = ['準備中', '開催中', '終了']
  if (!STATUSES.includes(s.status)) fail('説明会の状態')
  if (!SESSION_FORMATS.includes(s.format)) fail('開催形式')
  if (!/^[a-z0-9]{8,40}$/.test(str(s.code, '説明会コード'))) fail('説明会コード')
  if (!/^[A-Za-z0-9]{1,100}$/.test(str(s.id, '説明会ID'))) fail('説明会ID')

  const session: Session = {
    id: s.id,
    code: s.code,
    date: ymd(s.date, '開催日'),
    format: s.format,
    memo: typeof s.memo === 'string' ? s.memo : '',
    status: s.status,
    openQuestionId: typeof s.openQuestionId === 'string' ? s.openQuestionId : null,
    lastQuestionId: typeof s.lastQuestionId === 'string' ? s.lastQuestionId : null,
    createdAt: date(s.createdAt, '作成日時'),
    endedAt: date(s.endedAt, '終了日時'),
    purgeAfter: date(s.purgeAfter, '削除予定日'),
    backupAt: date(s.backupAt, 'バックアップ日時'),
    purgedAt: date(s.purgedAt, '削除日時'),
  }

  if (!Array.isArray(raw.participants)) fail('参加者')
  const participants: Participant[] = raw.participants.map((p: any, i: number) => {
    const at = `参加者${i + 1}人目`
    if (!/^[0-9a-f]{64}$/.test(str(p?.id, at))) fail(at)
    return {
      id: p.id,
      university: str(p.university, at),
      name: str(p.name, at),
      birthdate: ymd(p.birthdate, at),
      uid: typeof p.uid === 'string' ? p.uid : '',
      consentedAt: date(p.consentedAt, at),
      joinedAt: date(p.joinedAt, at),
    }
  })

  const ids = new Set(participants.map((p) => p.id))
  if (!Array.isArray(raw.answers)) fail('回答')
  const answers: Answer[] = raw.answers.map((a: any, i: number) => {
    const at = `回答${i + 1}件目`
    if (!ids.has(str(a?.participantId, at))) fail(at)
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(str(a.questionId, at))) fail(at)
    if (!Array.isArray(a.choices) || a.choices.some((c: unknown) => typeof c !== 'string')) fail(at)
    if (a.scale !== null && ![1, 2, 3, 4].includes(a.scale)) fail(at)
    return {
      participantId: a.participantId,
      questionId: a.questionId,
      choices: a.choices,
      otherText: typeof a.otherText === 'string' ? a.otherText : '',
      scale: a.scale as ScaleValue | null,
      text: typeof a.text === 'string' ? a.text : '',
      updatedAt: date(a.updatedAt, at),
    }
  })

  return { exportedAt: date(raw.exportedAt, '出力日時') ?? new Date(0), session, participants, answers }
}

// ---- CSV（Excelで開ける形。1行＝学生1人） ----

/** CSVの1マス。Excelが数式として扱わないよう、= + - @ で始まる値には先頭に ' を付ける */
function cell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return `"${safe.replaceAll('"', '""')}"`
}

/** CSV用の回答。4段階評価は数字だけにして、表計算で扱いやすくする */
function csvAnswer(questionId: string, a: Answer | undefined): string {
  if (!a) return ''
  const q = QUESTIONS.find((x) => x.id === questionId)
  if (q?.type === 'scale4') return a.scale === null ? '' : String(a.scale)
  if (q?.type === 'text') return a.text
  return a.choices.map((c) => (c === OTHER_LABEL && a.otherText ? `${OTHER_LABEL}（${a.otherText}）` : c)).join('、')
}

const localDateTime = (d: Date | null) =>
  d ? `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''

export function buildBackupCsv(data: SessionData): string {
  const { session: s } = data
  const header = [
    '開催日',
    '開催形式',
    '説明会コード',
    '大学名',
    '氏名',
    '生年月日',
    '入場時刻',
    '同意日時',
    ...QUESTIONS.map((q) => `Q${q.order} ${q.text}`),
  ]
  const rows = data.participants.map((p) => {
    const mine = new Map(data.answers.filter((a) => a.participantId === p.id).map((a) => [a.questionId, a]))
    return [
      s.date,
      s.format,
      s.code,
      p.university,
      p.name,
      p.birthdate,
      localDateTime(p.joinedAt),
      localDateTime(p.consentedAt),
      ...QUESTIONS.map((q) => csvAnswer(q.id, mine.get(q.id))),
    ]
  })
  // 先頭の BOM で、Excel が UTF-8 として正しく開く
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

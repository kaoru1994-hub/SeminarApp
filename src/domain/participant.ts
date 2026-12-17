// 学生の入場情報の正規化と、参加者IDの作り方（要件定義書 4-2、第6章）

import { sha256Hex } from './sha256'

export const UNIVERSITY_MAX_LENGTH = 100
export const NAME_MAX_LENGTH = 50

/**
 * 保存用の正規化：全角英数字・半角カナなどの揺れをそろえ（NFKC）、
 * 空白の連続を1つにまとめ、前後の空白を除く。
 */
export function normalizeText(s: string): string {
  return s.normalize('NFKC').replace(/\s+/g, ' ').trim()
}

/** 照合用：保存用の正規化に加え、空白をすべて除き、英字を小文字にそろえる（「山田 太郎」と「山田太郎」を同じ人とみなす） */
function matchKey(s: string): string {
  return normalizeText(s).replace(/ /g, '').toLowerCase()
}

export type EntryInput = { university: string; name: string; birthdate: string }

/** 入力の誤りを返す。問題がなければ空の配列 */
export function validateEntry(input: EntryInput, today = new Date()): string[] {
  const errors: string[] = []
  const university = normalizeText(input.university)
  const name = normalizeText(input.name)
  if (!university) errors.push('大学名を入力してください。')
  else if ([...university].length > UNIVERSITY_MAX_LENGTH) errors.push(`大学名は${UNIVERSITY_MAX_LENGTH}文字以内で入力してください。`)
  if (!name) errors.push('氏名を入力してください。')
  else if ([...name].length > NAME_MAX_LENGTH) errors.push(`氏名は${NAME_MAX_LENGTH}文字以内で入力してください。`)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.birthdate)) {
    errors.push('生年月日を入力してください。')
  } else {
    const d = new Date(`${input.birthdate}T00:00:00`)
    const [y, m, day] = input.birthdate.split('-').map(Number)
    const valid = d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day
    if (!valid || y < 1950 || d > today) errors.push('生年月日が正しくありません。')
  }
  return errors
}

/** 説明会ID・大学名・氏名・生年月日から参加者IDを作る。同じ情報で再入場すると同じIDになる。 */
export function participantIdOf(sessionId: string, input: EntryInput): string {
  return sha256Hex([sessionId, matchKey(input.university), matchKey(input.name), input.birthdate].join('\n'))
}

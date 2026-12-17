// 回答の検証と、保存する形への整形（要件定義書 4-4、4-5）

import { OTHER_LABEL, OTHER_MAX_LENGTH, TEXT_MAX_LENGTH, type Question } from './questions'
import type { AnswerInput } from './types'

/** 文字数（絵文字なども1文字と数える） */
export function charCount(s: string): number {
  return [...s].length
}

export type AnswerCheck = { ok: true; value: AnswerInput } | { ok: false; error: string }

/** 送信前の確認。問題がなければ保存する形に整えた値を返す。 */
export function checkAnswer(q: Question, input: AnswerInput): AnswerCheck {
  const empty: AnswerInput = { choices: [], otherText: '', scale: null, text: '' }

  if (q.type === 'single' || q.type === 'multiple') {
    const allowed = q.hasOther ? [...q.options, OTHER_LABEL] : q.options
    const choices = allowed.filter((c) => input.choices.includes(c)) // 表示順にそろえ、知らない値は捨てる
    if (choices.length === 0) return { ok: false, error: '選択肢を選んでください。' }
    if (q.type === 'single' && choices.length > 1) return { ok: false, error: '選択肢は1つだけ選んでください。' }
    if (q.type === 'multiple' && q.maxSelections !== null && choices.length > q.maxSelections) {
      return { ok: false, error: `選べるのは${q.maxSelections}つまでです。` }
    }
    let otherText = ''
    if (choices.includes(OTHER_LABEL)) {
      otherText = input.otherText.trim()
      if (!otherText) return { ok: false, error: '「その他」の内容を入力してください。' }
      if (charCount(otherText) > OTHER_MAX_LENGTH) return { ok: false, error: `「その他」の内容は${OTHER_MAX_LENGTH}文字以内で入力してください。` }
    }
    return { ok: true, value: { ...empty, choices, otherText } }
  }

  if (q.type === 'scale4') {
    if (input.scale === null || ![1, 2, 3, 4].includes(input.scale)) return { ok: false, error: '1〜4のいずれかを選んでください。' }
    return { ok: true, value: { ...empty, scale: input.scale } }
  }

  const text = input.text.trim()
  if (!text) return { ok: false, error: '回答を入力してください。' }
  if (charCount(text) > TEXT_MAX_LENGTH) return { ok: false, error: `${TEXT_MAX_LENGTH}文字以内で入力してください。` }
  return { ok: true, value: { ...empty, text } }
}

/** 2つの回答の内容が同じか（未送信の変更があるかの判定に使う） */
export function sameAnswer(a: AnswerInput, b: AnswerInput): boolean {
  return (
    a.choices.join('\u0000') === b.choices.join('\u0000') &&
    a.otherText.trim() === b.otherText.trim() &&
    a.scale === b.scale &&
    a.text.trim() === b.text.trim()
  )
}

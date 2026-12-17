// 回答の集計（投影画面・進行画面で使う）と、1人分の回答を文章にする処理（個人別回答・PDFで使う）

import { OTHER_LABEL, choiceLabels, type Question } from './questions'
import type { Answer } from './types'

export type ChoiceResult = {
  kind: 'choice'
  respondents: number // この設問に回答した人数
  rows: { label: string; count: number }[] // 選択肢ごとの人数（設問マスタの順）
  otherTexts: string[] // 「その他」の入力内容
}

export type ScaleResult = {
  kind: 'scale'
  respondents: number
  rows: { value: 1 | 2 | 3 | 4; label: string; count: number }[]
  average: number | null // 小数第1位まで
}

export type TextResult = {
  kind: 'text'
  respondents: number
  texts: string[] // 送信が早い順
}

export type QuestionResult = ChoiceResult | ScaleResult | TextResult

const byTime = (a: Answer, b: Answer) => (a.updatedAt?.getTime() ?? Infinity) - (b.updatedAt?.getTime() ?? Infinity)

/** 1つの設問の回答を集計する。answers には他の設問の回答が混ざっていてもよい。 */
export function aggregate(q: Question, answers: Answer[]): QuestionResult {
  const mine = answers.filter((a) => a.questionId === q.id).sort(byTime)

  if (q.type === 'single' || q.type === 'multiple') {
    const rows = choiceLabels(q).map((label) => ({
      label,
      count: mine.filter((a) => a.choices.includes(label)).length,
    }))
    const otherTexts = mine
      .filter((a) => a.choices.includes(OTHER_LABEL) && a.otherText.trim())
      .map((a) => a.otherText.trim())
    return { kind: 'choice', respondents: mine.filter((a) => a.choices.length > 0).length, rows, otherTexts }
  }

  if (q.type === 'scale4') {
    const values = mine.map((a) => a.scale).filter((v): v is 1 | 2 | 3 | 4 => v !== null)
    const rows = ([1, 2, 3, 4] as const).map((value) => ({
      value,
      label: value === 1 ? (q.scaleLabels?.min ?? '') : value === 4 ? (q.scaleLabels?.max ?? '') : '',
      count: values.filter((v) => v === value).length,
    }))
    const average = values.length > 0 ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null
    return { kind: 'scale', respondents: values.length, rows, average }
  }

  const texts = mine.map((a) => a.text.trim()).filter(Boolean)
  return { kind: 'text', respondents: texts.length, texts }
}

/** 割合（%、整数に丸める）。分母が0なら0。 */
export function percent(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0
}

/** 1人分の回答を、人が読む文章にする（未回答なら「未回答」） */
export function answerText(q: Question, a: Answer | undefined): string {
  if (!a) return '未回答'
  if (q.type === 'single' || q.type === 'multiple') {
    if (a.choices.length === 0) return '未回答'
    return a.choices.map((c) => (c === OTHER_LABEL && a.otherText ? `${OTHER_LABEL}（${a.otherText}）` : c)).join('、')
  }
  if (q.type === 'scale4') {
    if (a.scale === null) return '未回答'
    const labels = q.scaleLabels ? `（1：${q.scaleLabels.min}〜4：${q.scaleLabels.max}）` : ''
    return `${a.scale}${labels}`
  }
  return a.text.trim() || '未回答'
}

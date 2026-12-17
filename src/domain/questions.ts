// 設問マスタの型と読み込み。questions.json の内容をここで検証し、誤りがあれば分かる言葉で止める。

import rawMaster from '../data/questions.json'

export const TEXT_MAX_LENGTH = 200
export const OTHER_MAX_LENGTH = 50
export const OTHER_LABEL = 'その他'

export type QuestionType = 'single' | 'multiple' | 'scale4' | 'text'

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  single: '単一選択',
  multiple: '複数選択',
  scale4: '4段階評価',
  text: '自由記述',
}

export type Question = {
  id: string
  order: number
  type: QuestionType
  text: string
  options: string[]
  hasOther: boolean
  maxSelections: number | null
  scaleLabels: { min: string; max: string } | null
  slides: string
}

const TYPES: QuestionType[] = ['single', 'multiple', 'scale4', 'text']

/** questions.json の内容を検証し、表示順に並べた設問一覧を返す。誤りはすべてまとめて報告する。 */
export function parseQuestionMaster(raw: unknown): Question[] {
  const errors: string[] = []
  const list = (raw as { questions?: unknown })?.questions
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('設問マスタに questions の一覧がありません。')
  }

  const ids = new Set<string>()
  const orders = new Set<number>()
  const questions = list.map((q: any, i: number): Question => {
    const at = `${i + 1}件目（id: ${q?.id ?? '不明'}）`
    if (typeof q?.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(q.id)) errors.push(`${at}：id は半角英数字で指定してください。`)
    else if (ids.has(q.id)) errors.push(`${at}：id が重複しています。`)
    else ids.add(q.id)

    if (!Number.isInteger(q?.order)) errors.push(`${at}：order は整数で指定してください。`)
    else if (orders.has(q.order)) errors.push(`${at}：order が重複しています。`)
    else orders.add(q.order)

    if (!TYPES.includes(q?.type)) errors.push(`${at}：type は ${TYPES.join(' / ')} のいずれかにしてください。`)
    if (typeof q?.text !== 'string' || q.text.trim() === '') errors.push(`${at}：設問文（text）が空です。`)

    const options = Array.isArray(q?.options) ? q.options : []
    const isChoice = q?.type === 'single' || q?.type === 'multiple'
    if (isChoice) {
      if (options.length < 2) errors.push(`${at}：選択肢（options）を2つ以上指定してください。`)
      if (options.some((o: unknown) => typeof o !== 'string' || o.trim() === '')) errors.push(`${at}：空の選択肢があります。`)
      if (new Set(options).size !== options.length) errors.push(`${at}：選択肢が重複しています。`)
      if (options.includes(OTHER_LABEL)) errors.push(`${at}：「${OTHER_LABEL}」は options に書かず、hasOther: true で指定してください。`)
    } else if (options.length > 0) {
      errors.push(`${at}：この種類の設問に選択肢（options）は指定できません。`)
    }

    if (q?.hasOther && !isChoice) errors.push(`${at}：「その他」は単一選択・複数選択でのみ使えます。`)

    const max = q?.maxSelections ?? null
    if (max !== null) {
      if (q?.type !== 'multiple') errors.push(`${at}：選択数の上限は複数選択でのみ使えます。`)
      else if (!Number.isInteger(max) || max < 1 || max > options.length + (q.hasOther ? 1 : 0)) {
        errors.push(`${at}：選択数の上限（maxSelections）が選択肢の数と合いません。`)
      }
    }

    const labels = q?.scaleLabels ?? null
    if (q?.type === 'scale4') {
      if (typeof labels?.min !== 'string' || typeof labels?.max !== 'string' || !labels.min || !labels.max) {
        errors.push(`${at}：4段階評価には両端のラベル（scaleLabels の min と max）が必要です。`)
      }
    } else if (labels !== null) {
      errors.push(`${at}：両端のラベルは4段階評価でのみ使えます。`)
    }

    return {
      id: q?.id,
      order: q?.order,
      type: q?.type,
      text: q?.text,
      options,
      hasOther: Boolean(q?.hasOther),
      maxSelections: max,
      scaleLabels: labels,
      slides: q?.slides == null ? '' : String(q.slides),
    }
  })

  if (errors.length > 0) {
    throw new Error(`設問マスタ（src/data/questions.json）に誤りがあります。\n${errors.join('\n')}`)
  }
  return questions.sort((a, b) => a.order - b.order)
}

/** アプリ全体で使う設問一覧（表示順） */
export const QUESTIONS: Question[] = parseQuestionMaster(rawMaster)

export function findQuestion(id: string | null | undefined): Question | undefined {
  return id ? QUESTIONS.find((q) => q.id === id) : undefined
}

/** 選択肢の一覧（「その他」を含む） */
export function choiceLabels(q: Question): string[] {
  return q.hasOther ? [...q.options, OTHER_LABEL] : q.options
}

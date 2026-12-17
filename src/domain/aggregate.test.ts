import { describe, expect, it } from 'vitest'
import { aggregate, answerText, percent } from './aggregate'
import { findQuestion } from './questions'
import type { Answer } from './types'

const ans = (participantId: string, questionId: string, patch: Partial<Answer>, t = 0): Answer => ({
  participantId,
  questionId,
  choices: [],
  otherText: '',
  scale: null,
  text: '',
  updatedAt: new Date(2027, 1, 10, 14, 0, t),
  ...patch,
})

describe('集計', () => {
  it('複数選択：選択肢ごとの人数、回答者数、「その他」の内容を数える', () => {
    const q = findQuestion('q02')!
    const r = aggregate(q, [
      ans('a', 'q02', { choices: ['給与', '休日'] }),
      ans('b', 'q02', { choices: ['給与', 'その他'], otherText: ' 社風 ' }),
      ans('c', 'q01', { choices: ['自宅'] }), // 別の設問は数えない
    ])
    expect(r.kind).toBe('choice')
    if (r.kind !== 'choice') return
    expect(r.respondents).toBe(2)
    expect(r.rows.find((x) => x.label === '給与')!.count).toBe(2)
    expect(r.rows.find((x) => x.label === '休日')!.count).toBe(1)
    expect(r.rows.at(-1)).toEqual({ label: 'その他', count: 1 })
    expect(r.otherTexts).toEqual(['社風'])
  })

  it('4段階評価：段階ごとの人数と平均（小数第1位）', () => {
    const q = findQuestion('q05')!
    const r = aggregate(q, [ans('a', 'q05', { scale: 4 }), ans('b', 'q05', { scale: 3 }), ans('c', 'q05', { scale: 4 })])
    expect(r.kind).toBe('scale')
    if (r.kind !== 'scale') return
    expect(r.rows.map((x) => x.count)).toEqual([0, 0, 1, 2])
    expect(r.rows[0].label).toBe('わからなかった')
    expect(r.average).toBe(3.7)
    expect(aggregate(q, []).kind === 'scale' && (aggregate(q, []) as { average: null }).average).toBeNull()
  })

  it('自由記述：送信が早い順に並べる', () => {
    const q = findQuestion('q07')!
    const r = aggregate(q, [ans('a', 'q07', { text: '後' }, 30), ans('b', 'q07', { text: '先' }, 10)])
    expect(r.kind === 'text' && r.texts).toEqual(['先', '後'])
  })

  it('割合', () => {
    expect(percent(2, 3)).toBe(67)
    expect(percent(0, 0)).toBe(0)
  })
})

describe('1人分の回答の文章', () => {
  it('種類ごとに読める形にし、未回答は「未回答」とする', () => {
    expect(answerText(findQuestion('q01')!, ans('a', 'q01', { choices: ['その他'], otherText: 'カフェ' }))).toBe('その他（カフェ）')
    expect(answerText(findQuestion('q02')!, ans('a', 'q02', { choices: ['給与', '休日'] }))).toBe('給与、休日')
    expect(answerText(findQuestion('q05')!, ans('a', 'q05', { scale: 3 }))).toBe('3（1：わからなかった〜4：よくわかった）')
    expect(answerText(findQuestion('q07')!, undefined)).toBe('未回答')
  })
})

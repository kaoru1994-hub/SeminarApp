import { describe, expect, it } from 'vitest'
import { QUESTIONS, choiceLabels, parseQuestionMaster } from './questions'

describe('設問マスタ', () => {
  it('仮置きの12問が表示順に読み込める', () => {
    expect(QUESTIONS).toHaveLength(12)
    expect(QUESTIONS.map((q) => q.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    const q2 = QUESTIONS.find((q) => q.id === 'q02')!
    expect(q2.type).toBe('multiple')
    expect(q2.maxSelections).toBe(3)
    expect(choiceLabels(q2).at(-1)).toBe('その他')
  })

  it('誤りがあるとまとめて分かる言葉で止まる', () => {
    const bad = {
      questions: [
        { id: 'a', order: 1, type: 'single', text: '問', options: ['一つだけ'], hasOther: false, maxSelections: null, scaleLabels: null },
        { id: 'a', order: 1, type: 'scale4', text: '', options: [], hasOther: true, maxSelections: 2, scaleLabels: null },
      ],
    }
    expect(() => parseQuestionMaster(bad)).toThrowError(/選択肢（options）を2つ以上/)
    try {
      parseQuestionMaster(bad)
    } catch (e) {
      const msg = (e as Error).message
      expect(msg).toContain('id が重複')
      expect(msg).toContain('order が重複')
      expect(msg).toContain('設問文（text）が空')
      expect(msg).toContain('「その他」は単一選択・複数選択でのみ')
      expect(msg).toContain('両端のラベル')
    }
  })
})

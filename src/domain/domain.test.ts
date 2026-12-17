import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha256Hex } from './sha256'
import { normalizeText, participantIdOf, validateEntry } from './participant'
import { checkAnswer, charCount } from './answer'
import { findQuestion } from './questions'
import { EMPTY_ANSWER } from './types'

describe('SHA-256', () => {
  it('Node.js の標準実装と同じ結果になる', () => {
    for (const s of ['', 'abc', '東京大学\n山田太郎\n2004-04-01', 'x'.repeat(55), 'y'.repeat(64), 'z'.repeat(1000)]) {
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'))
    }
  })
})

describe('入場情報の正規化', () => {
  it('全角・半角の揺れと空白をそろえる', () => {
    expect(normalizeText('　ＡＢＣ大学　 ')).toBe('ABC大学')
    expect(normalizeText('ﾔﾏﾀﾞ　 ﾀﾛｳ')).toBe('ヤマダ タロウ')
  })

  it('表記の揺れがあっても同じ参加者IDになり、説明会や生年月日が違えば別になる', () => {
    const a = participantIdOf('S1', { university: 'ＡＢＣ大学', name: '山田　太郎', birthdate: '2004-04-01' })
    const b = participantIdOf('S1', { university: ' abc大学', name: '山田太郎 ', birthdate: '2004-04-01' })
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(participantIdOf('S2', { university: 'ABC大学', name: '山田太郎', birthdate: '2004-04-01' })).not.toBe(a)
    expect(participantIdOf('S1', { university: 'ABC大学', name: '山田太郎', birthdate: '2004-04-02' })).not.toBe(a)
  })

  it('未入力や存在しない日付を指摘する', () => {
    const today = new Date('2027-02-01T12:00:00')
    expect(validateEntry({ university: ' ', name: '', birthdate: '' }, today)).toHaveLength(3)
    expect(validateEntry({ university: 'A大学', name: '山田', birthdate: '2004-02-30' }, today)).toEqual(['生年月日が正しくありません。'])
    expect(validateEntry({ university: 'A大学', name: '山田', birthdate: '2004-02-29' }, today)).toEqual([])
  })
})

describe('回答の確認', () => {
  const q1 = findQuestion('q01')! // 単一選択・その他あり
  const q2 = findQuestion('q02')! // 複数選択・3つまで・その他あり
  const q5 = findQuestion('q05')! // 4段階評価
  const q7 = findQuestion('q07')! // 自由記述

  it('単一選択：1つだけ選べ、「その他」は内容が必須', () => {
    expect(checkAnswer(q1, { ...EMPTY_ANSWER, choices: ['自宅'] })).toEqual({ ok: true, value: { ...EMPTY_ANSWER, choices: ['自宅'] } })
    expect(checkAnswer(q1, { ...EMPTY_ANSWER, choices: ['自宅', '大学'] }).ok).toBe(false)
    expect(checkAnswer(q1, { ...EMPTY_ANSWER, choices: ['その他'], otherText: '  ' }).ok).toBe(false)
    expect(checkAnswer(q1, { ...EMPTY_ANSWER, choices: ['その他'], otherText: 'カフェ' }).ok).toBe(true)
    expect(checkAnswer(q1, { ...EMPTY_ANSWER, choices: ['その他'], otherText: 'あ'.repeat(51) }).ok).toBe(false)
  })

  it('複数選択：上限を超えると送信できず、「その他」以外を選んだときは入力内容を捨てる', () => {
    expect(checkAnswer(q2, { ...EMPTY_ANSWER, choices: ['給与', '休日', '勤務地', '安定性'] }).ok).toBe(false)
    const r = checkAnswer(q2, { ...EMPTY_ANSWER, choices: ['勤務地', '給与'], otherText: '残っていた入力' })
    expect(r).toEqual({ ok: true, value: { ...EMPTY_ANSWER, choices: ['給与', '勤務地'] } })
  })

  it('4段階評価と自由記述', () => {
    expect(checkAnswer(q5, EMPTY_ANSWER).ok).toBe(false)
    expect(checkAnswer(q5, { ...EMPTY_ANSWER, scale: 4 }).ok).toBe(true)
    expect(checkAnswer(q7, { ...EMPTY_ANSWER, text: 'あ'.repeat(200) }).ok).toBe(true)
    expect(checkAnswer(q7, { ...EMPTY_ANSWER, text: 'あ'.repeat(201) }).ok).toBe(false)
    expect(charCount('😀あ')).toBe(2)
  })
})

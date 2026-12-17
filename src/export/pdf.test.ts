// PDF出力のテスト。フォントはブラウザでは通信で読み込むため、ここではファイルから読む。
// 環境変数 PDF_SAMPLE_OUT にファイルの場所を指定すると、作ったPDFを保存する（見た目の確認用）。

import { readFileSync, writeFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Answer, Participant, Session } from '../domain/types'
import { createParticipantPdf } from './pdf'

const FONT = 'node_modules/@expo-google-fonts/noto-sans-jp/400Regular/NotoSansJP_400Regular.ttf'

beforeAll(() => {
  vi.stubGlobal('fetch', async () => new Response(readFileSync(FONT)))
})

const session: Session = {
  id: 's1',
  code: 'kndv69vbyd',
  date: '2027-02-10',
  format: 'オンライン',
  memo: '',
  status: '終了',
  openQuestionId: null,
  lastQuestionId: null,
  createdAt: null,
  endedAt: null,
  purgeAfter: null,
  backupAt: null,
  purgedAt: null,
}
const p: Participant = {
  id: 'p1',
  university: '東京／横浜 国際大学',
  name: '長い名前の 花子',
  birthdate: '2003-12-31',
  uid: '',
  consentedAt: null,
  joinedAt: new Date(2027, 1, 10, 13, 5),
}
const a = (questionId: string, f: Partial<Answer>): Answer => ({
  participantId: 'p1',
  questionId,
  choices: [],
  otherText: '',
  scale: null,
  text: '',
  updatedAt: null,
  ...f,
})
const answers = [
  a('q01', { choices: ['その他'], otherText: 'カフェ' }),
  a('q02', { choices: ['仕事内容', '人間関係', 'その他'], otherText: '社風' }),
  a('q05', { scale: 3 }),
  a('q07', { text: '空室が続く理由をまず調べたいと思いました。'.repeat(9).slice(0, 200) }),
  a('q12', { text: '1行目の感想です。\n2行目：とても分かりやすかったです。' }),
]

describe('PDF出力', () => {
  it('日本語フォントを埋め込んだA4縦のPDFを作る', async () => {
    const pdf = await createParticipantPdf({ session, participant: p, answers, now: new Date(2027, 1, 10, 15, 0) })
    const text = new TextDecoder('latin1').decode(pdf)
    expect(text.startsWith('%PDF-')).toBe(true)
    expect(text).toContain('/FontFile2') // フォントが埋め込まれている
    expect(text).toMatch(/\/MediaBox \[0 0 595\.2\d* 841\.8\d*\]/) // A4縦（pt）
    // 使った文字だけを埋め込むので、フォント全体（約5.7MB）よりずっと小さい
    expect(pdf.length).toBeLessThan(600_000)
    if (process.env.PDF_SAMPLE_OUT) writeFileSync(process.env.PDF_SAMPLE_OUT, pdf)
  })
})

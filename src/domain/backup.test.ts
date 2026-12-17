import { describe, expect, it } from 'vitest'
import {
  backupFileName,
  backupState,
  buildBackupCsv,
  buildBackupJson,
  isExpired,
  parseBackupJson,
  pdfFileName,
  uniqueNames,
  type SessionData,
} from './backup'
import type { Session } from './types'

const session: Session = {
  id: 'abcDEF123',
  code: '3kseqvda83',
  date: '2027-02-10',
  format: '対面',
  memo: 'テスト',
  status: '終了',
  openQuestionId: null,
  lastQuestionId: 'q12',
  createdAt: new Date('2027-02-10T01:00:00Z'),
  endedAt: new Date('2027-02-10T03:00:00Z'),
  purgeAfter: new Date('2027-03-12T03:00:00Z'),
  backupAt: new Date('2027-02-10T03:00:05Z'),
  purgedAt: null,
}

const pid = 'a'.repeat(64)
const data: SessionData = {
  session,
  participants: [
    {
      id: pid,
      university: 'TEST大学',
      name: '試験 太郎',
      birthdate: '2004-04-01',
      uid: 'u1',
      consentedAt: new Date('2027-02-10T01:05:00Z'),
      joinedAt: new Date('2027-02-10T01:05:00Z'),
    },
  ],
  answers: [
    { participantId: pid, questionId: 'q01', choices: ['その他'], otherText: 'カフェ', scale: null, text: '', updatedAt: new Date() },
    { participantId: pid, questionId: 'q05', choices: [], otherText: '', scale: 3, text: '', updatedAt: new Date() },
    { participantId: pid, questionId: 'q07', choices: [], otherText: '', scale: null, text: '=1+1 "引用"', updatedAt: null },
  ],
}

describe('バックアップ', () => {
  it('JSONに書き出して読み込むと、同じ内容に戻る', () => {
    const now = new Date('2027-02-10T03:00:05Z')
    const back = parseBackupJson(buildBackupJson(data, now))
    expect(back.exportedAt).toEqual(now)
    expect(back.session).toEqual(session)
    expect(back.participants).toEqual(data.participants)
    expect(back.answers).toEqual(data.answers)
  })

  it('このアプリのものでないファイルや壊れたファイルは、理由を示して止める', () => {
    expect(() => parseBackupJson('{')).toThrow('JSONファイルとして読み込めません')
    expect(() => parseBackupJson('{"type":"other"}')).toThrow('このアプリのバックアップファイルではありません')
    const broken = JSON.parse(buildBackupJson(data, new Date()))
    broken.answers[0].participantId = 'b'.repeat(64)
    expect(() => parseBackupJson(JSON.stringify(broken))).toThrow('回答1件目')
  })

  it('CSV：Excel用のBOM付きで、4段階評価は数字、数式に見える値は無害化する', () => {
    const csv = buildBackupCsv(data)
    expect(csv.startsWith('﻿"開催日"')).toBe(true)
    const row = csv.split('\r\n')[1]
    expect(row).toContain('"試験 太郎"')
    expect(row).toContain('"その他（カフェ）"')
    expect(row).toContain('"3"')
    expect(row).toContain(`"'=1+1 ""引用"""`)
  })

  it('ファイル名：要件どおりの形にし、使えない文字と空白を除く', () => {
    expect(backupFileName(session, new Date(2027, 1, 10, 12, 3, 4), 'json')).toBe('backup_20270210_3kseqvda83_20270210120304.json')
    expect(pdfFileName(session, data.participants[0])).toBe('20270210_TEST大学_試験太郎_20040401.pdf')
    expect(pdfFileName(session, { ...data.participants[0], university: 'A/B:大学' })).toBe('20270210_A_B_大学_試験太郎_20040401.pdf')
    expect(uniqueNames(['a.pdf', 'b.pdf', 'a.pdf'])).toEqual(['a.pdf', 'b.pdf', 'a_2.pdf'])
  })

  it('バックアップの状態と期限切れの判定', () => {
    expect(backupState(session)).toBe('ok')
    expect(backupState({ ...session, backupAt: null })).toBe('none')
    expect(backupState({ ...session, backupAt: new Date('2027-02-10T02:00:00Z') })).toBe('stale')
    expect(isExpired(session, new Date('2027-03-12T02:59:00Z'))).toBe(false)
    expect(isExpired(session, new Date('2027-03-12T03:00:00Z'))).toBe(true)
    expect(isExpired({ ...session, purgedAt: new Date() }, new Date('2027-04-01'))).toBe(false)
  })
})

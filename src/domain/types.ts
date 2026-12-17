// アプリ全体で使うデータの型。Firestore の型（Timestamp など）は repository の中で Date に変換し、ここには出さない。

export type SessionStatus = '準備中' | '開催中' | '終了'
export type SessionFormat = '対面' | 'オンライン'

export const SESSION_FORMATS: SessionFormat[] = ['対面', 'オンライン']

/** 説明会（人事だけが読める本体） */
export type Session = {
  id: string
  code: string
  date: string // YYYY-MM-DD
  format: SessionFormat
  memo: string
  status: SessionStatus
  openQuestionId: string | null
  lastQuestionId: string | null // 最後に開いた設問（「次の設問を開く」の基準）
  createdAt: Date | null
  endedAt: Date | null
  purgeAfter: Date | null
  backupAt: Date | null // 最後にバックアップを取得した日時
  purgedAt: Date | null // 保存期間を過ぎて参加者と回答を削除した日時
}

/** 学生が読める公開用の情報（publicSessions/{説明会コード}） */
export type PublicSession = {
  code: string
  sessionId: string
  status: SessionStatus
  openQuestionId: string | null
}

export type Participant = {
  id: string
  university: string
  name: string
  birthdate: string // YYYY-MM-DD
  uid: string
  consentedAt: Date | null
  joinedAt: Date | null
}

export type ScaleValue = 1 | 2 | 3 | 4

/** 学生が送信する回答の内容 */
export type AnswerInput = {
  choices: string[] // 単一選択・複数選択
  otherText: string // 「その他」の入力内容
  scale: ScaleValue | null // 4段階評価
  text: string // 自由記述
}

export type Answer = AnswerInput & {
  participantId: string
  questionId: string
  updatedAt: Date | null
}

export const EMPTY_ANSWER: AnswerInput = { choices: [], otherText: '', scale: null, text: '' }

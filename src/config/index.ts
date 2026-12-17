// 文言の設定（会社名・同意文など）。内容は settings.json を書き換えて差し替える。
// 2027年4月の社名変更時は companyName と consentText を変更すればよい。

import raw from './settings.json'

export type Settings = {
  companyName: string
  appTitle: string
  retentionDays: number
  consentText: string
  consentCheckboxLabel: string
}

export const SETTINGS: Settings = raw

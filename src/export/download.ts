// ファイルを端末にダウンロードさせる、バックアップを作ってダウンロードする

import { buildBackupCsv, buildBackupJson, backupFileName } from '../domain/backup'
import { fetchSessionData, recordBackup } from '../repository'

/** 作ったデータを、指定の名前でダウンロードさせる */
export function downloadFile(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // ダウンロードが始まる前に消さないよう、少し待ってから片付ける
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * 説明会の全データを読み込み、バックアップ（JSON または CSV）としてダウンロードし、取得日時を記録する。
 * 戻り値はファイル名。
 */
export async function downloadBackup(sessionId: string, kind: 'json' | 'csv', detail: string): Promise<string> {
  const data = await fetchSessionData(sessionId)
  const now = new Date()
  const name = backupFileName(data.session, now, kind)
  if (kind === 'json') downloadFile(name, buildBackupJson(data, now), 'application/json')
  else downloadFile(name, buildBackupCsv(data), 'text/csv')
  await recordBackup(data.session, `${detail}（${name}）`, kind === 'json')
  return name
}

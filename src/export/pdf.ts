// 学生1人分の回答記録PDF（要件定義書 4-8）。ブラウザ上で作成し、日本語フォントを埋め込む。
//
// フォント：Noto Sans JP（SIL Open Font License 1.1。無料で埋め込み・配布ができる）。
// 約5.7MBあるため、出力画面で最初にPDFを作るときにだけ読み込む。PDFには使った文字だけが入る。

import { jsPDF } from 'jspdf'
import fontUrl from '@expo-google-fonts/noto-sans-jp/400Regular/NotoSansJP_400Regular.ttf?url'
import { SETTINGS } from '../config'
import { answerText } from '../domain/aggregate'
import { formatDate, formatDateTime, formatYmd } from '../domain/format'
import { QUESTIONS } from '../domain/questions'
import type { Answer, Participant, Session } from '../domain/types'

const FONT = 'NotoSansJP'
let fontBase64: Promise<string> | null = null

/** フォントを読み込む（1回だけ。2回目以降は読み込み済みのものを使う） */
function loadFont(): Promise<string> {
  fontBase64 ??= fetch(fontUrl)
    .then((r) => {
      if (!r.ok) throw new Error('日本語フォントを読み込めませんでした。通信を確認して、もう一度お試しください。')
      return r.arrayBuffer()
    })
    .then((buf) => {
      const bytes = new Uint8Array(buf)
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return btoa(bin)
    })
    .catch((e) => {
      fontBase64 = null
      throw e
    })
  return fontBase64
}

// 用紙と余白（mm）
const PAGE_W = 210
const PAGE_H = 297
const MARGIN_X = 20
const MARGIN_TOP = 18
const MARGIN_BOTTOM = 16
const CONTENT_W = PAGE_W - MARGIN_X * 2

const COLOR_TEXT = '#333333'
const COLOR_SUB = '#666666'
const COLOR_MAIN = '#477F60'
const COLOR_LINE = '#D9D9D9'

const PT_TO_MM = 0.3528
const lineHeight = (pt: number) => pt * PT_TO_MM * 1.5

// 行頭に来ないようにする文字（句読点や閉じかっこ）
const NO_LINE_START = '、。，．,.)）」』】〕〉》！？!?ー〜…・ゃゅょっャュョッぁぃぅぇぉァィゥェォ'

/** 日本語を含む文を、指定の幅で折り返す（改行もそのまま反映する） */
export function wrapText(doc: jsPDF, text: string, width: number): string[] {
  const lines: string[] = []
  for (const para of text.split(/\r?\n/)) {
    let line = ''
    for (const ch of Array.from(para)) {
      if (line && doc.getTextWidth(line + ch) > width && !NO_LINE_START.includes(ch)) {
        lines.push(line)
        line = ch
      } else {
        line += ch
      }
    }
    lines.push(line)
  }
  return lines
}

export type PdfInput = {
  session: Session
  participant: Participant
  answers: Answer[] // この学生の回答（他の学生のものが混ざっていてもよい）
  now: Date
}

/** 学生1人分のPDFを作る */
export async function createParticipantPdf({ session, participant: p, answers, now }: PdfInput): Promise<Uint8Array> {
  const font = await loadFont()
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true })
  doc.addFileToVFS(`${FONT}.ttf`, font)
  doc.addFont(`${FONT}.ttf`, FONT, 'normal')
  doc.setFont(FONT, 'normal')
  doc.setProperties({ title: `会社説明会 回答記録 ${p.name}`, creator: SETTINGS.appTitle })

  let y = MARGIN_TOP

  const write = (text: string, opts: { size: number; color?: string; x?: number; width?: number; gapAfter?: number }) => {
    const x = opts.x ?? MARGIN_X
    doc.setFontSize(opts.size)
    doc.setTextColor(opts.color ?? COLOR_TEXT)
    const lh = lineHeight(opts.size)
    for (const line of wrapText(doc, text, opts.width ?? CONTENT_W - (x - MARGIN_X))) {
      if (y + lh > PAGE_H - MARGIN_BOTTOM) {
        doc.addPage()
        y = MARGIN_TOP
      }
      doc.text(line, x, y, { baseline: 'top' })
      y += lh
    }
    y += opts.gapAfter ?? 0
  }

  const rule = (color: string, width: number) => {
    doc.setDrawColor(color)
    doc.setLineWidth(width)
    doc.line(MARGIN_X, y, PAGE_W - MARGIN_X, y)
  }

  // 見出し
  write(`${SETTINGS.companyName}　${SETTINGS.appTitle}`, { size: 9, color: COLOR_SUB, gapAfter: 1 })
  write('会社説明会 回答記録', { size: 16, gapAfter: 2 })
  rule(COLOR_MAIN, 0.6)
  y += 4

  // 説明会と学生の情報
  const info: [string, string][] = [
    ['開催日', `${formatDate(session.date)}　${session.format}`],
    ['大学名', p.university],
    ['氏名', p.name],
    ['生年月日', formatYmd(p.birthdate)],
    ['入場時刻', p.joinedAt ? formatDateTime(p.joinedAt) : '記録なし'],
    ['出力日時', formatDateTime(now)],
  ]
  for (const [label, value] of info) {
    const top = y
    write(label, { size: 10, color: COLOR_SUB })
    y = top
    write(value, { size: 10.5, x: MARGIN_X + 26, gapAfter: 0.3 })
  }
  y += 3
  rule(COLOR_LINE, 0.3)
  y += 5

  // 全設問の設問文と回答
  const mine = new Map(answers.filter((a) => a.participantId === p.id).map((a) => [a.questionId, a]))
  for (const q of QUESTIONS) {
    // 設問文と回答の1行目が別のページに分かれないようにする
    if (y + lineHeight(10) * 2 + 3 > PAGE_H - MARGIN_BOTTOM) {
      doc.addPage()
      y = MARGIN_TOP
    }
    const top = y
    write(`Q${q.order}`, { size: 10, color: COLOR_MAIN })
    y = top
    write(q.text, { size: 10, x: MARGIN_X + 12, gapAfter: 0.5 })
    const text = answerText(q, mine.get(q.id))
    write(text, { size: 10, x: MARGIN_X + 12, color: text === '未回答' ? COLOR_SUB : COLOR_TEXT, gapAfter: 3 })
  }

  // 各ページの下に、出力日時とページ番号
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(COLOR_SUB)
    doc.text(`出力日時 ${formatDateTime(now)}`, MARGIN_X, PAGE_H - 10)
    doc.text(`${i}／${pages}`, PAGE_W - MARGIN_X, PAGE_H - 10, { align: 'right' })
  }

  return new Uint8Array(doc.output('arraybuffer'))
}

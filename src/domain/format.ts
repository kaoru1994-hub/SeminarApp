// 日付の表示形式

const WEEK = ['日', '月', '火', '水', '木', '金', '土']
const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' → '2027年2月10日（水）' */
export function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d) return ymd
  const w = WEEK[new Date(y, m - 1, d).getDay()]
  return `${y}年${m}月${d}日（${w}）`
}

/** 'YYYY-MM-DD' → '2004年4月1日'（生年月日など、曜日を付けない表示） */
export function formatYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return y && m && d ? `${y}年${m}月${d}日` : ymd
}

/** Date → '2027/02/10 14:05' */
export function formatDateTime(d: Date): string {
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 今日の日付 'YYYY-MM-DD'（端末の時刻で） */
export function todayString(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

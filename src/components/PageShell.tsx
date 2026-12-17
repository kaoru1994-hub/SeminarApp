import type { ReactNode } from 'react'
import { SETTINGS } from '../config'

type Props = {
  title: string
  /** 個人情報を表示する画面では true にして「投影禁止」を出す */
  noProjection?: boolean
  /** 人事側の表などで横幅を広く使う */
  wide?: boolean
  children: ReactNode
}

export function PageShell({ title, noProjection, wide, children }: Props) {
  return (
    <>
      {noProjection && <div className="no-projection">投影禁止</div>}
      <main className={wide ? 'page page-wide' : 'page'}>
        <header className="page-header">
          <div className="company">
            {SETTINGS.companyName}　{SETTINGS.appTitle}
          </div>
          <h1>{title}</h1>
        </header>
        {children}
      </main>
    </>
  )
}

/** 未実装の画面に出す表示 */
export function NotYet({ phase }: { phase: number }) {
  return <p className="notice">この画面はフェーズ{phase}で実装します。</p>
}

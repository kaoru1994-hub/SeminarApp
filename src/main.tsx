import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// 設問マスタや設定に誤りがあると読み込み時に止まるため、白い画面にせず内容を表示する
import('./App')
  .then(({ default: App }) => {
    root.render(
      <StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StrictMode>,
    )
  })
  .catch((e: unknown) => {
    const message = e instanceof Error ? e.message : String(e)
    root.render(
      <main className="page">
        <h1>アプリを起動できませんでした</h1>
        <p className="notice notice-warn" style={{ whiteSpace: 'pre-wrap' }}>
          {message}
        </p>
      </main>,
    )
  })

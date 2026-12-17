import { Route, Routes } from 'react-router'
import { PageShell } from './components/PageShell'
import { DevCheckPage } from './pages/dev/DevCheckPage'
import { StudentPage } from './pages/student/StudentPage'
import { AdminLoginPage } from './pages/admin/AdminLoginPage'
import { SessionListPage } from './pages/admin/SessionListPage'
import { ControlPage } from './pages/admin/ControlPage'
import { ScreenPage } from './pages/admin/ScreenPage'
import { PeoplePage } from './pages/admin/PeoplePage'
import { ExportPage } from './pages/admin/ExportPage'

export default function App() {
  return (
    <Routes>
      {/* 学生側：S1〜S4 は同じURLで状態に応じて切り替える */}
      <Route path="/s/:code" element={<StudentPage />} />

      {/* 人事側 */}
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin" element={<SessionListPage />} />
      <Route path="/admin/:sessionId/control" element={<ControlPage />} />
      <Route path="/admin/:sessionId/screen" element={<ScreenPage />} />
      <Route path="/admin/:sessionId/people" element={<PeoplePage />} />
      <Route path="/admin/:sessionId/export" element={<ExportPage />} />

      {/* 開発時だけ使う確認画面（本番のビルドには含めない） */}
      {import.meta.env.DEV && <Route path="/dev/check" element={<DevCheckPage />} />}

      <Route
        path="*"
        element={
          <PageShell title="ページが見つかりません">
            <p>URLをご確認ください。説明会の参加用URLは、当日に人事からご案内します。</p>
          </PageShell>
        }
      />
    </Routes>
  )
}

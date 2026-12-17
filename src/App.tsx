import { Suspense, lazy } from 'react'
import { Route, Routes } from 'react-router'
import { PageShell } from './components/PageShell'
import { StudentPage } from './pages/student/StudentPage'

// 人事側の画面は必要になったときに読み込む（学生のスマホで読み込む量を減らすため）
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })))
const SessionListPage = lazy(() => import('./pages/admin/SessionListPage').then((m) => ({ default: m.SessionListPage })))
const ControlPage = lazy(() => import('./pages/admin/ControlPage').then((m) => ({ default: m.ControlPage })))
const ScreenPage = lazy(() => import('./pages/admin/ScreenPage').then((m) => ({ default: m.ScreenPage })))
const PeoplePage = lazy(() => import('./pages/admin/PeoplePage').then((m) => ({ default: m.PeoplePage })))
const ExportPage = lazy(() => import('./pages/admin/ExportPage').then((m) => ({ default: m.ExportPage })))
const DevCheckPage = lazy(() => import('./pages/dev/DevCheckPage').then((m) => ({ default: m.DevCheckPage })))

export default function App() {
  return (
    <Suspense fallback={<p className="page muted">読み込んでいます…</p>}>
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
    </Suspense>
  )
}

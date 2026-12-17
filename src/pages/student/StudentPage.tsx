import { NotYet, PageShell } from '../../components/PageShell'

// S1 入場／S2 待機／S3 回答／S4 終了 を、説明会の状態に応じてこの1画面で切り替える（フェーズ2）
export function StudentPage() {
  return (
    <PageShell title="会社説明会">
      <NotYet phase={2} />
    </PageShell>
  )
}

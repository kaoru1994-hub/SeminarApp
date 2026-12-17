import { NotYet, PageShell } from '../../components/PageShell'

export function ExportPage() {
  return (
    <PageShell title="出力" noProjection>
      <NotYet phase={4} />
    </PageShell>
  )
}

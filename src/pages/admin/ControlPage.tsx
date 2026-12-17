import { NotYet, PageShell } from '../../components/PageShell'

export function ControlPage() {
  return (
    <PageShell title="進行">
      <NotYet phase={2} />
    </PageShell>
  )
}

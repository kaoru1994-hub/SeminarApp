import { NotYet, PageShell } from '../../components/PageShell'

export function PeoplePage() {
  return (
    <PageShell title="個人別回答" noProjection>
      <NotYet phase={3} />
    </PageShell>
  )
}

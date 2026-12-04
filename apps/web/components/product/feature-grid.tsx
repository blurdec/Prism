import { ArrowRight } from 'lucide-react'
import { dashboardFeatureGroups, type DashboardFeatureState } from '@/components/dashboard/feature-library-data'

const statusLabels = {
  available: 'Available',
  setup: 'Requires setup',
  planned: 'Planned',
} satisfies Record<DashboardFeatureState, string>

const publicModulePages: Record<string, string> = {
  commands: '/commands',
  music: '/features/music',
  'server-setup': '/features/rooms',
  tickets: '/features/tickets',
}

export function FeatureGrid() {
  const groups = dashboardFeatureGroups.map(group => ({
    ...group,
    id: group.title.toLowerCase().replace(' & ', ' ').replaceAll(' ', '-'),
  }))

  return (
    <>
      <nav aria-label="Feature categories" className="product-feature-nav">
        {groups.map(group => <a key={group.id} href={`#${group.id}`}>{group.title}</a>)}
      </nav>
      {groups.map(group => (
        <section key={group.id} aria-labelledby={group.id} className="product-feature-group">
          <h2 id={group.id}>{group.title}</h2>
          <ul className="product-feature-grid">
            {group.features.map(feature => {
              const href = feature.href ?? (feature.view && publicModulePages[feature.view])
              const content = <>
                <h3>
                  {feature.title}
                  <span className="product-badge" data-status={feature.state}>{statusLabels[feature.state]}</span>
                </h3>
                <p>{feature.description}</p>
              </>
              return <li key={feature.title}>
                {href ? (
                  <a className="product-feature" href={href}>
                    <ArrowRight size={16} className="product-feature-arrow" aria-hidden />
                    {content}
                  </a>
                ) : <article className="product-feature">{content}</article>}
              </li>
            })}
          </ul>
        </section>
      ))}
    </>
  )
}

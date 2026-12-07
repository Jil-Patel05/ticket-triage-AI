import { Check } from 'lucide-react'
import type { TrackerStep } from '../../areas/portal/requests'

const preview = [
  { key: 'RECEIVED', label: 'Received' }, { key: 'WITH_TEAM', label: 'With our team' },
  { key: 'IN_PROGRESS', label: 'In progress' }, { key: 'RESOLVED', label: 'Resolved' },
] as const
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

type Props = { step: 1 | 2 | 3; animate?: boolean } | { steps: TrackerStep[]; closed?: boolean }

export function RequestTracker(props: Props) {
  const steps: TrackerStep[] = 'steps' in props ? props.steps : preview.map((item, index) => ({
    ...item, state: index + 1 < props.step ? 'done' : index + 1 === props.step ? 'current' : 'upcoming',
  }))
  const current = steps.findIndex(item => item.state === 'current')
  const closed = 'closed' in props && props.closed
  const live = 'steps' in props
  return (
    <ol className="request-tracker" data-animate={'animate' in props && props.animate} data-live={live} data-closed={closed}
      aria-label={closed ? 'All steps completed. Closed.' : current >= 0 ? `Step ${current + 1} of ${steps.length}. ${steps[current].label}` : 'Request progress'}>
      {steps.map(({ key, label, state, reachedAt, tag }) => (
          <li key={key} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="tracker-node" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
            <span className="tracker-step-label">{label}
              {tag && <span className="tracker-step-tag">{tag}</span>}
              {reachedAt && <time dateTime={reachedAt}>{date.format(new Date(reachedAt))}</time>}
            </span>
          </li>
      ))}
    </ol>
  )
}

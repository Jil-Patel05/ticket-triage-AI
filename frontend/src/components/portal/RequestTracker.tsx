import { Check } from 'lucide-react'

const steps = ['Received', 'With our team', 'In progress', 'Resolved']

export function RequestTracker({ step, animate = false }: { step: 2 | 3; animate?: boolean }) {
  return (
    <ol className="request-tracker" data-step={step} data-animate={animate}
      aria-label={`Step ${step} of ${steps.length}. ${steps[step - 1]}`}>
      {steps.map((label, index) => {
        const state = index + 1 < step ? 'done' : index + 1 === step ? 'current' : 'upcoming'
        return (
          <li key={label} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="tracker-node" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
            <span>{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

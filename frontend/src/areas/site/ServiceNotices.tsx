import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { api } from '../../api'

const details = {
  INFO: { label: 'Information', Icon: Info },
  WARNING: { label: 'Warning', Icon: TriangleAlert },
  INCIDENT: { label: 'Incident', Icon: CircleAlert },
}
type Notice = { id: number; message: string; severity: keyof typeof details }

export function ServiceNotices() {
  const notices = useQuery({
    queryKey: ['service-notices'],
    queryFn: ({ signal }) => api<Notice[]>('/public/announcements/active', { signal }),
  })
  if (!notices.data?.length) return null
  return (
    <ul className="site-notices" aria-label="Service notices">
      {notices.data.map(({ id, message, severity }) => {
        const { Icon, label } = details[severity]
        return (
          <li key={id} data-severity={severity}>
            <Icon size={21} aria-hidden="true" />
            <span><strong>{label}</strong>{' '}{message}</span>
          </li>
        )
      })}
    </ul>
  )
}

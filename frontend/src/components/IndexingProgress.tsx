import { useQuery } from '@tanstack/react-query'
import { Database } from 'lucide-react'
import { api, type IndexProgress } from '../api'

export function IndexingProgress({ token }: { token: string }) {
  const progress = useQuery({
    queryKey: ['index-progress'],
    queryFn: ({ signal }) => api<IndexProgress>('/search/index-progress', { token, signal }),
    refetchInterval: ({ state: { data } }) => data && data.indexed < data.total ? 2500 : 15000,
    staleTime: 2000,
  })
  if (progress.isError) {
    return <div className="index-progress">Indexing status unavailable. <button type="button" className="text-link" onClick={() => progress.refetch()}>Try again</button></div>
  }
  const count = progress.data
  if (!count || count.indexed >= count.total) return null
  return (
    <div className="index-progress" role="status">
      <Database size={16} aria-hidden="true" />
      <span>Indexing {count.indexed} of {count.total} tickets</span>
      <progress value={count.indexed} max={count.total} aria-label="Ticket indexing progress" />
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { api, type Session } from '../../api'
import { requestUrl, type PortalRequest } from './requests'

export function RequestRating({ request, session, refresh }: { request: PortalRequest; session: Session; refresh: () => Promise<void> }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const save = useMutation({
    mutationFn: () => api<void>(`${requestUrl(request.id)}/rating`, {
      token: session.token, method: 'POST', body: { rating, comment: comment.trim() },
    }),
    onSettled: refresh,
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (rating && !save.isPending) save.mutate()
  }

  if (request.rating) return (
    <section className="customer-card request-rating">
      <h2>Your rating</h2>
      {save.isSuccess && <p role="status">Thanks for your rating</p>}
      <p>{request.rating.rating} out of 5 stars</p>
      {request.rating.comment && <p className="portal-description">{request.rating.comment}</p>}
    </section>
  )
  if (!request.allowedActions.includes('RATE')) return null
  return (
    <section className="customer-card request-rating" aria-labelledby="request-rating-title">
      <h2 id="request-rating-title">How was our support?</h2>
      <form className="customer-form" onSubmit={submit}>
        <fieldset className="request-rating-options">
          <legend>Choose a rating</legend>
          <div className="request-stars">
            {[1, 2, 3, 4, 5].map(value => <label key={value} data-selected={value <= rating}>
              <input type="radio" name="rating" value={value} checked={rating === value}
                onChange={() => setRating(value)} required disabled={save.isPending} />
              <Star aria-hidden="true" size={24} />
              <span className="sr-only">{value} {value === 1 ? 'star' : 'stars'}</span>
            </label>)}
          </div>
        </fieldset>
        <label>Comment (optional)<textarea rows={3} maxLength={500} value={comment}
          onChange={event => setComment(event.target.value)} readOnly={save.isPending} /></label>
        {save.isError && <p className="customer-error" role="alert">{save.error.message}</p>}
        <button className="customer-button customer-primary" type="submit" disabled={!rating || save.isPending}>
          {save.isPending ? 'Sending rating…' : 'Send rating'}
        </button>
      </form>
    </section>
  )
}

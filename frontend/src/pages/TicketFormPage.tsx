import { useQuery, useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { api, ApiError, type Session, type Ticket, type TicketDetail, type TicketInput } from '../api'

const rules = z.object({
  title: z.string().trim().min(1, 'Enter a title.').max(200),
  description: z.string().trim().min(1, 'Describe what happened.').max(5000),
  requesterName: z.string().trim().min(1, 'Enter a name.').max(120),
  requesterEmail: z.string().trim().max(255).pipe(z.email('Enter a valid email address.')),
})

const fields = [
  { name: 'title', label: 'Title', max: 200 },
  { name: 'description', label: 'Description', max: 5000 },
  { name: 'requesterName', label: 'Name', max: 120 },
  { name: 'requesterEmail', label: 'Email', max: 255, type: 'email', autoComplete: 'email' },
] as const

function TicketForm({ initial, submit, buttonText }: {
  initial?: TicketInput
  submit: (input: TicketInput) => Promise<unknown>
  buttonText: string
}) {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<TicketInput>({
    resolver: zodResolver(rules), defaultValues: initial,
  })

  const save = handleSubmit(async (input) => {
    try {
      await submit(input)
    } catch (error) {
      if (error instanceof ApiError) {
        for (const field of fields) {
          const message = error.fields[field.name]
          if (message) setError(field.name, { message })
        }
      }
      setError('root', { message: error instanceof Error ? error.message : 'Try submitting again.' })
    }
  })

  return (
    <form className="form-stack ticket-form" onSubmit={save} noValidate>
      {fields.map((field) => {
        const id = `ticket-form-${field.name}`
        const error = errors[field.name]?.message
        const props = {
          ...register(field.name), id, maxLength: field.max, className: 'control', required: true,
          'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : undefined,
        }
        return (
          <div className="field" key={field.name}>
            <label htmlFor={id}>{field.label}</label>
            {field.name === 'description' ? <textarea {...props} rows={5} /> :
              <input {...props} type={'type' in field ? field.type : 'text'} autoComplete={'autoComplete' in field ? field.autoComplete : field.name === 'requesterName' ? 'name' : undefined} />}
            {error && <span className="error-text" id={`${id}-error`}>{error}</span>}
          </div>
        )
      })}
      {errors.root && <p className="error-text" role="alert">{errors.root.message}</p>}
      <div className="button-row"><button type="submit" className="button primary" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : buttonText}</button></div>
    </form>
  )
}

export function TicketFormPage({ session }: { session: Session }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const { id } = useParams()
  const detail = useQuery({
    queryKey: ['ticket', id], enabled: id !== undefined,
    queryFn: ({ signal }) => api<TicketDetail>(`/tickets/${id}`, { token: session.token, signal }),
  })
  const ticket = detail.data?.ticket
  const backTo = id ? `/app/tickets/${id}` : '/app/tickets'

  async function save(input: TicketInput) {
    const result = await api<Ticket>(id ? `/tickets/${id}` : '/tickets', {
      token: session.token, method: id ? 'PUT' : 'POST', body: input,
    })
    await Promise.all([
      client.invalidateQueries({ queryKey: ['tickets'] }),
      client.invalidateQueries({ queryKey: ['ticket', String(result.id)] }),
    ])
    navigate(`/app/tickets/${result.id}`)
  }

  return (
    <>
      <Link className="back-link" to={backTo}><ArrowLeft size={16} aria-hidden="true" />{id ? `Ticket #${id}` : 'Tickets'}</Link>
      <h1>{id ? 'Edit ticket' : 'New ticket'}</h1>
      <section className="queue-panel form-panel">
        {id && detail.isPending ? <p role="status">Loading ticket…</p> :
          detail.isError ? <div role="alert"><p>{detail.error.message}</p><button className="button" type="button" onClick={() => detail.refetch()}>Try again</button></div> :
          ticket?.requesterId ? <p>The requester’s original submission is preserved in the conversation.</p> :
          ticket && ticket.status !== 'NEW' ? <p>This ticket can be edited while it is new.</p> :
          <TicketForm key={id ?? 'new'} initial={ticket ? { ...ticket, requesterName: ticket.requesterName ?? '', requesterEmail: ticket.requesterEmail ?? '' } : undefined}
            submit={save} buttonText={id ? 'Save changes' : 'Create ticket'} />}
      </section>
    </>
  )
}

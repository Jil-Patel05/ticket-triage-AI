import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Paperclip, X } from 'lucide-react'
import { api, type Attachment, type Session } from '../api'

type Limits = { maxFileMb: number; maxFilesPerMessage: number }
const acceptedFiles = '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.log,.csv,.json'
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })

function route(session: Session) {
  return session.user.role === 'REQUESTER' ? '/portal/attachments' : '/attachments'
}

export function useAttachmentUpload(session: Session) {
  const [files, setFiles] = useState<Attachment[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const limits = useQuery({
    queryKey: ['attachment-limits', session.user.role],
    queryFn: ({ signal }) => api<Limits>(`${route(session)}/limits`, { token: session.token, signal }),
    staleTime: 300000,
  })

  async function add(selected: File[]) {
    if (!limits.data || busy.current || !selected.length) return
    const { maxFileMb, maxFilesPerMessage } = limits.data
    const remaining = Math.max(0, maxFilesPerMessage - files.length)
    const messages = new Set<string>()
    if (selected.length > remaining) messages.add(`Attach up to ${maxFilesPerMessage} files.`)
    const uploads = selected.slice(0, remaining).filter(file => {
      if (file.size <= maxFileMb * 1024 * 1024) return true
      messages.add(`Files can be up to ${maxFileMb} MB.`)
      return false
    })
    busy.current = true
    setPending(true)
    setError('')
    try {
      const results = await Promise.allSettled(uploads.map(file => {
        const data = new FormData()
        data.append('file', file)
        return api<Attachment>(route(session), { token: session.token, method: 'POST', body: data })
      }))
      const uploaded = results.flatMap(result => {
        if (result.status === 'fulfilled') return [result.value]
        messages.add(result.reason instanceof Error ? result.reason.message : 'The file could not be uploaded.')
        return []
      })
      setFiles(previous => [...previous, ...uploaded])
      setError([...messages].join(' '))
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  function paste(event: ClipboardEvent) {
    const selected = Array.from(event.clipboardData.files)
    if (!selected.length || !limits.data) return
    if (!event.clipboardData.getData('text/plain')) event.preventDefault()
    void add(selected)
  }

  return {
    files, error, pending, add, paste, limits: limits.data, limitsError: limits.isError,
    retryLimits: limits.refetch,
    remove: (id: number) => setFiles(previous => previous.filter(file => file.id !== id)),
    clear: () => { setFiles([]); setError('') },
  }
}

export function AttachmentPicker({ upload, session, disabled = false }: {
  upload: ReturnType<typeof useAttachmentUpload>; session: Session; disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const blocked = disabled || upload.pending || !upload.limits
  return (
    <div className="attachment-picker">
      <div className="attachment-drop" data-dragging={dragging} onDragOver={event => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault()
          if (!blocked) setDragging(true)
        }
      }} onDragLeave={() => setDragging(false)} onDrop={event => {
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        setDragging(false)
        if (!blocked) void upload.add(Array.from(event.dataTransfer.files))
      }}>
        <input ref={input} type="file" hidden multiple accept={acceptedFiles} disabled={blocked}
          onChange={event => { void upload.add(Array.from(event.target.files ?? [])); event.target.value = '' }} />
        <button className={session.user.role === 'REQUESTER' ? 'customer-button' : 'button'} type="button"
          disabled={blocked} onClick={() => input.current?.click()}>
          <Paperclip size={16} aria-hidden="true" />Attach files
        </button>
        {upload.limits && <p>Drop files or paste a screenshot. Up to {upload.limits.maxFilesPerMessage} files, {upload.limits.maxFileMb} MB each.</p>}
        {upload.limitsError && <button type="button" onClick={() => upload.retryLimits()}>Retry attachment settings</button>}
      </div>
      {upload.pending && <p role="status">Uploading files…</p>}
      {upload.error && <p className="attachment-error" role="alert">{upload.error}</p>}
      <AttachmentGallery session={session} files={upload.files} remove={blocked ? undefined : upload.remove} />
    </div>
  )
}

async function loadBlob(session: Session, id: number, signal?: AbortSignal) {
  const response = await fetch(`/api${route(session)}/${id}`, { signal, headers: { Authorization: `Bearer ${session.token}` } })
  if (response.status === 401) window.dispatchEvent(new Event('triage-session-expired'))
  if (!response.ok) throw new Error('We could not open this attachment. Try again.')
  return response.blob()
}

function FileChip({ session, file, remove }: { session: Session; file: Attachment; remove?: (id: number) => void }) {
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const image = useQuery({
    queryKey: ['attachment-image', session.user.id, file.id],
    queryFn: ({ signal }) => loadBlob(session, file.id, signal),
    enabled: file.contentType.startsWith('image/'),
    staleTime: 300000,
  })
  useEffect(() => {
    if (!image.data) return
    const url = URL.createObjectURL(image.data)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image.data])

  async function download() {
    setError('')
    setDownloading(true)
    try {
      const contents = await loadBlob(session, file.id)
      const url = URL.createObjectURL(contents)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError('We could not download this attachment. Try again.')
    } finally {
      setDownloading(false)
    }
  }

  const size = file.size >= 1048576 ? `${sizeFormat.format(file.size / 1048576)} MB` :
    `${sizeFormat.format(Math.max(0.1, file.size / 1024))} KB`
  return (
    <li className="attachment-chip">
      {file.contentType.startsWith('image/') && <div className="attachment-thumb">
        {preview ? <img src={preview} alt={`${file.fileName} preview`} /> :
          image.isError ? <span>Preview unavailable</span> : <span role="status">Loading preview…</span>}
      </div>}
      <div className="attachment-actions">
        <button className="attachment-download" type="button" disabled={downloading} onClick={download}>
          <Download size={15} aria-hidden="true" />
          <span><span className="sr-only">Download </span>{file.fileName}<small>{size}</small></span>
        </button>
        {remove && <button className="attachment-remove" type="button" aria-label={`Remove ${file.fileName}`}
          onClick={() => remove(file.id)}><X size={17} aria-hidden="true" /></button>}
      </div>
      {error && <p className="attachment-error" role="alert">{error}</p>}
    </li>
  )
}

export function AttachmentGallery({ session, files, remove }: { session: Session; files: Attachment[]; remove?: (id: number) => void }) {
  if (!files.length) return null
  return <ul className="attachment-gallery" aria-label="Attachments">
    {files.map(file => <FileChip key={file.id} session={session} file={file} remove={remove} />)}
  </ul>
}

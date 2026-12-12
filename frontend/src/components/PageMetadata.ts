import { useEffect } from 'react'

export function useDocumentTitle(title: string) {
  useEffect(() => {
    const previous = document.title
    document.title = title ? `${title} | Routewell` : 'Routewell'
    return () => { document.title = previous }
  }, [title])
}

export function usePageMetadata(title: string, description: string) {
  useDocumentTitle(title)
  useEffect(() => {
    const meta = document.querySelector('meta[name="description"]')
    const previous = meta?.getAttribute('content')
    meta?.setAttribute('content', description)
    return () => {
      if (previous != null) meta?.setAttribute('content', previous)
    }
  }, [description])
}

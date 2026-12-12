import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource-variable/bricolage-grotesque'
import './styles/tokens.css'
import './styles/shell.css'
import './styles/customer.css'
import './styles/site.css'
import './styles/portal.css'
import './styles/conversation.css'
import './styles/followup.css'
import './styles/routewell-tokens.css'
import './styles/motion.css'
import './styles/routewell.css'
import { LazyMotion, MotionConfig } from 'motion/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ApiError } from './api'
import { App } from './App'

const loadMotionFeatures = () => import('./components/motion/features').then(module => module.default)

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15000, retry: (failures, error) =>
    failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
  } },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <LazyMotion features={loadMotionFeatures} strict>
        <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>
      </LazyMotion>
    </MotionConfig>
  </StrictMode>,
)

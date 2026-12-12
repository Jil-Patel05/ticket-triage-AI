import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { routeEase } from './SiteMotion'

export function SiteFaq({ items }: { items: string[][] }) {
  const [open, setOpen] = useState<number | null>(null)
  const [interactive, setInteractive] = useState(false)
  const id = useId()
  const reduced = useReducedMotion()
  return <section className="site-section site-faq" onPointerEnter={() => setInteractive(true)} onFocusCapture={() => setInteractive(true)}>
    <h2>Questions we hear often</h2>
    {items.map(([question, answer], index) => <motion.div className="faq-item" key={question}
      layout={!interactive || reduced ? false : 'position'} transition={{ layout: { duration: 0.3, ease: routeEase } }}>
      <h3><button id={`${id}-q-${index}`} type="button" aria-expanded={open === index}
        aria-controls={`${id}-a-${index}`} onClick={() => { setInteractive(true); setOpen(open === index ? null : index) }}>
        {question}{open === index ? <Minus size={20} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
      </button></h3>
      <div id={`${id}-a-${index}`} role="region" aria-labelledby={`${id}-q-${index}`} hidden={open !== index}>
        <AnimatePresence initial={false}>
          {open === index && <motion.p key="answer" initial={reduced ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.3, ease: routeEase }}>{answer}</motion.p>}
        </AnimatePresence>
      </div>
    </motion.div>)}
  </section>
}

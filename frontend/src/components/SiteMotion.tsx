import { useId, useRef, type ReactNode } from 'react'
import { useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import * as motion from 'motion/react-m'
import sky from '../assets/brand/hero/hero-sky.svg'
import far from '../assets/brand/hero/hero-city-far.svg'
import near from '../assets/brand/hero/hero-city-near.svg'
import road from '../assets/brand/hero/hero-road.svg'

export const routeEase = [0.2, 0.7, 0.2, 1] as const

export function Reveal({ children, delay = 0, y = 16, className = '' }: {
  children: ReactNode; delay?: number; y?: number; className?: string
}) {
  const reduced = useReducedMotion()
  return <motion.div className={className} initial={false}
    whileInView={reduced ? undefined : { y: [y, 0], opacity: [0, 1] }}
    viewport={{ once: true, amount: 0.25 }} transition={{ duration: 0.6, ease: routeEase, delay }}>
    {children}
  </motion.div>
}

// Geometry is copied from the supplied hero-route.svg; clip it with a transform
// so the dotted artwork stays intact and the reveal stays on the compositor.
export function RoutePin({ closing = false }: { closing?: boolean }) {
  const reduced = useReducedMotion()
  const clipId = useId()
  return <svg className={closing ? 'closing-route' : 'hero-route'} viewBox="0 0 1920 648"
    preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
    <defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse">
      <motion.rect x="-100" y="0" width="2100" height="648"
        initial={reduced || closing ? false : { scaleX: 0 }} animate={{ scaleX: 1 }}
        transition={{ duration: 1.6, delay: 0.4, ease: routeEase }} style={{ originX: 0 }} />
    </clipPath></defs>
    <path d="M-40 650C420 590 1100 660 1490 581" fill="none" stroke="#FFB020" strokeWidth="7"
      strokeLinecap="round" strokeDasharray="0 18" clipPath={`url(#${clipId})`} />
    <motion.g initial={reduced ? false : { y: -20, scale: 0.7, opacity: 0 }}
      {...(closing ? { whileInView: { y: 0, scale: 1, opacity: 1 }, viewport: { once: true, amount: 0.3 } }
        : { animate: { y: 0, scale: 1, opacity: 1 } })}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 16, delay: closing ? 0.2 : 2 }}
      style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
      <circle cx="1506" cy="581" r="13" fill="#fff" stroke="#0B7A75" strokeWidth="5" />
      <circle cx="1506" cy="581" r="4.6" fill="#FFB020" />
    </motion.g>
  </svg>
}

export function HeroLayers() {
  const reduced = useReducedMotion()
  const { scrollY } = useScroll()
  const ySky = useTransform(scrollY, [0, 700], [0, 35])
  const yFar = useTransform(scrollY, [0, 700], [0, 85])
  const yNear = useTransform(scrollY, [0, 700], [0, 140])
  const yRoad = useTransform(scrollY, [0, 700], [0, 195])
  return <div className="hero-layers" aria-hidden="true">
    {[{ src: sky, y: ySky }, { src: far, y: yFar }, { src: near, y: yNear }, { src: road, y: yRoad }].map(layer =>
      <motion.img key={layer.src} src={layer.src} className="hero-layer" style={{ y: reduced ? 0 : layer.y }}
        fetchPriority={layer.src === sky ? 'high' : 'auto'}
        alt="" aria-hidden="true" draggable={false} width="1920" height="648" />)}
    <motion.div className="hero-route-layer" style={{ y: reduced ? 0 : yRoad }}><RoutePin /></motion.div>
  </div>
}

export function PageRoute() {
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const smooth = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  const progress = reduced ? scrollYProgress : smooth
  const y = useTransform(progress, value => `calc((100dvh - 144px) * ${value})`)
  const atEnd = useTransform(progress, [0.96, 1], [0, 1])
  return <div className="page-route" aria-hidden="true">
    <div className="page-route-track" />
    <motion.div className="page-route-fill" style={{ scaleY: progress }} />
    <motion.div className="page-route-node" style={{ y }}>
      <motion.span style={{ opacity: atEnd }} />
    </motion.div>
  </div>
}

export function RouteSteps({ steps }: { steps: string[][] }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  return <div className="site-steps-wrap" ref={ref}>
    <div className="site-steps-track" aria-hidden="true"><motion.div style={{ scaleY: reduced ? 1 : scrollYProgress }} /></div>
    <ol className="site-steps">
      {steps.map(([title, body], index) => <RouteStep key={title} title={title} body={body} index={index} progress={scrollYProgress} />)}
    </ol>
  </div>
}

function RouteStep({ title, body, index, progress }: {
  title: string; body: string; index: number; progress: ReturnType<typeof useScroll>['scrollYProgress']
}) {
  const reduced = useReducedMotion()
  const opacity = useTransform(progress, [index / 3, (index + 0.5) / 3], [0.75, 1])
  const fill = useTransform(progress, [index / 3, (index + 0.5) / 3], [0, 1])
  return <motion.li style={{ opacity: reduced ? 1 : opacity }}>
    <span aria-hidden="true"><motion.i style={{ opacity: reduced ? 1 : fill }} />{index + 1}</span>
    <div><h3>{title}</h3><p>{body}</p></div>
  </motion.li>
}

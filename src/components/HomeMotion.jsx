// Home page motion borrowed from the websites Ahmad recorded on 29 November
// (numbers match the "RaastaShare Motion Demos" page):
//   1 a road that draws itself as you scroll      (ScrollRoad)
//   2 city code tags dropping onto a heading      (CodeStickers)
//   3 prices counting up                          (CountUp)
//   5 a hollow price filling with ink on scroll   (InkFill)
//   7 a torn kraft cover peeling off a black band (TornCover)
//   8 Home fading in on the first visit           (usePageFade)
//  10 the headline sliding up line by line        (LineByLine)
//  12 a departure-board ticker of routes          (RouteTicker)
//  13 the photo moving slower than the page       (useParallax)
//  14 a label following the mouse                 (CursorLabel)
// (4, 6, 9 and 11 live in Home.jsx and HeroMap.jsx, beside what they move.)
// They are named exceptions to the motion rules: DESIGN.md > Motion >
// "Motion from the recorded websites". Everything here is skipped for people
// who ask for reduced motion, and shows its finished state instead.
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'

// True when the person has asked their device for less motion.
export function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

// True once the element has been at least `share` on screen (then stays true).
export function useSeenOnce(ref, share = 0.35) {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (!('IntersectionObserver' in window)) { setSeen(true); return }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setSeen(true); observer.disconnect() }
    }, { threshold: share })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, seen, share])
  return seen
}

// How far an element has travelled through the screen, from 0 (its top has
// just come up from the bottom edge) to 1 (its top has reached `end` of the
// screen's height). Calls onChange on every scroll frame, with no re-render.
export function useScrollProgress(ref, onChange, { end = 0.35 } = {}) {
  const callback = useRef(onChange)
  callback.current = onChange
  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const el = ref.current
      if (!el) return
      const top = el.getBoundingClientRect().top
      const h = window.innerHeight
      const p = (h - top) / (h - h * end)
      callback.current(Math.min(1, Math.max(0, p)))
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(measure) }
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [ref])
}

// 1. A road under the "Routes we cover" heading that draws itself, left to
// right, as the section scrolls up the screen, and undraws if you scroll back.
export function ScrollRoad({ fromCode, toCode }) {
  const wrap = useRef(null)
  const line = useRef(null)
  const end = useRef(null)
  const reduced = useReducedMotion()
  useScrollProgress(wrap, (p) => {
    const shown = reduced ? 1 : p
    if (line.current) line.current.style.strokeDashoffset = String(1 - shown)
    if (end.current) end.current.style.opacity = shown > 0.98 ? '1' : '0.25'
  })
  const d = 'M14 20 H330 L370 44 H640 L680 20 H986'
  return (
    <div ref={wrap} className="mt-6" aria-hidden="true" data-testid="scroll-road">
      <svg viewBox="0 0 1000 64" className="block h-auto w-full" preserveAspectRatio="none">
        <path d={d} fill="none" stroke="var(--color-line)" strokeWidth="12" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path ref={line} d={d} pathLength="1" fill="none" stroke="var(--color-ink)" strokeWidth="12" strokeLinejoin="round"
          strokeDasharray="1" strokeDashoffset="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between font-mono text-sm font-semibold text-ink">
        <span>{fromCode}</span>
        <span ref={end} className="transition-opacity duration-(--dur-quick) ease-[var(--ease-out)]" style={{ opacity: 0.25 }}>{toCode}</span>
      </div>
    </div>
  )
}

// 2. Black city code tags that drop and bounce onto a heading, one after
// another, the first time the heading is on screen. They sit after the
// words (wrapping below on a phone), never on top of them.
export function CodeStickers({ codes }) {
  const ref = useRef(null)
  const seen = useSeenOnce(ref, 0.6)
  const tilts = [-8, 6, -5, 9, -3, 7, -6]
  return (
    <span ref={ref} aria-hidden="true" className={`code-stickers inline-flex flex-wrap items-center gap-2 align-middle sm:ml-4 ${seen ? 'is-seen' : ''}`}>
      {codes.map((code, index) => (
        <Sticker key={code} code={code} tilt={tilts[index % tilts.length]} n={index} />
      ))}
    </span>
  )
}

// Idea 35 (from Lusion's objects you knock around): a tag can be grabbed and
// flicked. It follows the pointer, leans with the speed it is thrown, then
// springs back to its place. Plain JavaScript, a frame at a time; it writes
// the transform straight to the element so React does not redraw. With
// reduced motion the tags stay put.
function Sticker({ code, tilt, n }) {
  const ref = useRef(null)
  const reduced = useReducedMotion()
  useEffect(() => {
    const tag = ref.current
    if (!tag || reduced) return
    let x = 0, y = 0, vx = 0, vy = 0, frame = 0, grab = null, last = null
    const paint = () => {
      const lean = Math.max(-25, Math.min(25, vx * 1.5))
      tag.style.transform = x || y || lean ? `translate(${x}px, ${y}px) rotate(${lean}deg)` : ''
    }
    const spring = () => {
      vx = (vx - x * 0.08) * 0.82
      vy = (vy - y * 0.08) * 0.82
      x += vx
      y += vy
      if (Math.abs(x) + Math.abs(y) + Math.abs(vx) + Math.abs(vy) < 0.2) { x = y = vx = vy = 0 }
      paint()
      if (x || y) frame = requestAnimationFrame(spring)
    }
    const down = (e) => {
      cancelAnimationFrame(frame)
      tag.setPointerCapture(e.pointerId)
      grab = { x: e.clientX - x, y: e.clientY - y }
      last = e
    }
    const move = (e) => {
      if (!grab) return
      vx = e.clientX - last.clientX
      vy = e.clientY - last.clientY
      last = e
      x = e.clientX - grab.x
      y = e.clientY - grab.y
      paint()
    }
    const up = () => {
      grab = null
      frame = requestAnimationFrame(spring)
    }
    tag.addEventListener('pointerdown', down)
    tag.addEventListener('pointermove', move)
    tag.addEventListener('pointerup', up)
    tag.addEventListener('pointercancel', up)
    return () => {
      cancelAnimationFrame(frame)
      tag.removeEventListener('pointerdown', down)
      tag.removeEventListener('pointermove', move)
      tag.removeEventListener('pointerup', up)
      tag.removeEventListener('pointercancel', up)
    }
  }, [reduced])
  return (
    <span ref={ref} className="code-sticker flick-tag rounded-control bg-brand px-2.5 py-1 font-mono text-lg font-semibold leading-none text-surface sm:text-2xl"
      style={{ '--tilt': `${tilt}deg`, '--n': n }}>
      {code}
    </span>
  )
}

// 3. A number that counts up from 0 to `to` once `start` turns true.
// Screen readers get the final value straight away.
export function CountUp({ to, start, format = String, ms = 1100 }) {
  const [value, setValue] = useState(start ? 0 : 0)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!start) return
    if (reduced) { setValue(to); return }
    let frame = 0
    const t0 = performance.now()
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms)
      setValue(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [start, to, ms, reduced])
  return (
    <>
      <span className="sr-only">{format(to)}</span>
      <span aria-hidden="true">{format(start ? value : 0)}</span>
    </>
  )
}

// 5. Text drawn as an outline that fills with ink, left to right, as `target`
// scrolls up the screen. Two copies of the same text: an outline below and a
// solid one on top, uncovered by clip-path.
export function InkFill({ target, children }) {
  const solid = useRef(null)
  const reduced = useReducedMotion()
  useScrollProgress(target, (p) => {
    const shown = reduced ? 1 : Math.min(1, p * 1.25)
    if (solid.current) solid.current.style.clipPath = `inset(0 ${(1 - shown) * 100}% 0 0)`
  }, { end: 0.15 })
  return (
    <span className="relative inline-block">
      <span className="ink-outline">{children}</span>
      <span ref={solid} aria-hidden="true" className="absolute inset-0" style={{ clipPath: 'inset(0 100% 0 0)' }}>{children}</span>
    </span>
  )
}

// 7. A torn sheet of kraft paper over a black band that peels away upwards
// the first time the band is on screen. onDone fires when it has gone (or
// straight away with reduced motion), so the prices can start counting.
export function TornCover({ target, onDone }) {
  const seen = useSeenOnce(target, 0.3)
  const reduced = useReducedMotion()
  const [gone, setGone] = useState(false)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (!seen) return
    if (reduced) { setGone(true); done.current?.(); return }
    const timer = setTimeout(() => { setGone(true); done.current?.() }, 900)
    return () => clearTimeout(timer)
  }, [seen, reduced])
  if (gone) return null
  return <span aria-hidden="true" className={`torn-cover ${seen ? 'is-peeling' : ''}`} />
}

// 8. On the first visit in a tab, the page fades in (Ahmad chose this over
// the box flaps from the demo). Returns the class for Home's outer box.
export function usePageFade(play) {
  const reduced = useReducedMotion()
  return play && !reduced ? 'page-fade-in' : ''
}

// 10. A headline whose lines slide up out of a mask one after another. The
// words are measured after layout, so each knows which line it landed on
// (that changes with the screen width).
// Idea 38: `tail` is a last word on a black label (the chosen city). When it
// changes, the new word slides up into place (300ms), not the whole intro.
export function LineByLine({ text, tail, className = '', play }) {
  const ref = useRef(null)
  const words = tail ? [...text.split(' '), tail] : text.split(' ')
  const [shownTail, setShownTail] = useState(tail)
  const [swapped, setSwapped] = useState(false)
  if (tail !== shownTail) { setShownTail(tail); setSwapped(true) }
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const mark = () => {
      const spans = [...el.querySelectorAll('.lbl-word')]
      let line = -1
      let lastTop = null
      for (const span of spans) {
        const top = span.offsetTop
        if (lastTop === null || Math.abs(top - lastTop) > 4) { line++; lastTop = top }
        span.style.setProperty('--line', line)
      }
    }
    mark()
    window.addEventListener('resize', mark)
    return () => window.removeEventListener('resize', mark)
  }, [text, tail])
  return (
    <h1 ref={ref} className={`${className} ${play ? 'lbl-play' : ''}`}>
      {words.map((word, index) => {
        const isTail = tail && index === words.length - 1
        return (
          <Fragment key={index}>
            <span className="lbl-mask">
              {isTail
                ? <span key={word} className={`lbl-word lbl-city ${swapped ? 'lbl-swap' : ''}`} data-testid="hero-city">{word}</span>
                : <span className="lbl-word">{word}</span>}
            </span>{index < words.length - 1 ? ' ' : ''}
          </Fragment>
        )
      })}
    </h1>
  )
}

// 12. A black departure-board strip with every route and its road time,
// sliding sideways for ever. It stops while the pointer is over it, and
// stands still with reduced motion. Decorative: the same routes are listed
// in "Routes we cover", so screen readers skip it.
export function RouteTicker({ items }) {
  // The list twice in a row: sliding by exactly one copy's width loops
  // without a jump.
  return (
    <div aria-hidden="true" className="route-ticker overflow-hidden rounded-surface bg-brand py-3 font-mono text-white" data-testid="route-ticker">
      <div className="route-ticker-track flex w-max">
        {[...items, ...items].map((item, index) => (
          <span key={index} className="inline-flex shrink-0 items-center gap-3 pl-10">
            <span className="font-semibold">{item.codes}</span>
            <span className="size-2 rounded-full bg-hold" />
            <span className="text-on-brand-soft">{item.time}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// 13. Moves an element (the photo) a little slower than the page scrolls.
export function useParallax(ref, strength = 0.12) {
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return
    let frame = 0
    const move = () => {
      frame = 0
      const el = ref.current
      if (!el) return
      const box = el.parentElement.getBoundingClientRect()
      const fromMiddle = box.top + box.height / 2 - window.innerHeight / 2
      el.style.transform = `translate3d(0, ${(-fromMiddle * strength).toFixed(1)}px, 0) scale(1.18)`
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(move) }
    move()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
      if (ref.current) ref.current.style.transform = ''
    }
  }, [ref, strength, reduced])
}

// 14. A small black label that follows the mouse over an area. Only on
// screens with a real mouse (no hover on phones); the normal pointer stays.
export function CursorLabel({ area, children }) {
  const label = useRef(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const el = area.current
    if (!el || !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return
    const move = (event) => {
      const box = el.getBoundingClientRect()
      if (label.current) label.current.style.translate = `${event.clientX - box.left + 18}px ${event.clientY - box.top + 14}px`
      setShow(true)
    }
    const leave = () => setShow(false)
    el.addEventListener('mousemove', move)
    el.addEventListener('mouseleave', leave)
    return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave) }
  }, [area])
  return (
    <span ref={label} aria-hidden="true"
      className={`cursor-label pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap rounded-control bg-brand px-3 py-1.5 font-bold text-white ${show ? 'is-shown' : ''}`}>
      {children}
    </span>
  )
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'

/*
 * Minigame da pausa: bolhas sobem e você estoura com clique/toque. Sem derrota (é para
 * relaxar); bolhas douradas valem 5. O recorde fica no aparelho. Desenhado num canvas:
 * leve, sem re-render do React a cada quadro.
 */

const BEST_KEY = 'tenohub-bubbles-best'
const HUES = [152, 199, 262, 330, 38] // verde, azul, violeta, rosa, âmbar

type Bubble = { x: number; y: number; r: number; speed: number; hue: number; phase: number; golden: boolean }
type Particle = { x: number; y: number; vx: number; vy: number; life: number; hue: number }
type Floater = { x: number; y: number; text: string; life: number }

function readBest(): number {
  if (typeof window === 'undefined') return 0
  return Number(window.localStorage.getItem(BEST_KEY) ?? 0) || 0
}

export default function BubbleGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(readBest)
  const reduceMotion = useReducedMotion()
  const scoreRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    let width = 0
    let height = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    const bubbles: Bubble[] = []
    const particles: Particle[] = []
    const floaters: Floater[] = []
    const speedScale = reduceMotion ? 0.5 : 1
    let spawnIn = 0
    let last = performance.now()
    let frame = 0

    const spawn = () => {
      const r = 14 + Math.random() * 22
      bubbles.push({
        x: r + Math.random() * Math.max(1, width - 2 * r),
        y: height + r,
        r,
        speed: (28 + Math.random() * 46) * speedScale,
        hue: HUES[Math.floor(Math.random() * HUES.length)],
        phase: Math.random() * Math.PI * 2,
        golden: Math.random() < 1 / 12,
      })
    }

    const draw = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      spawnIn -= dt
      if (spawnIn <= 0 && bubbles.length < 14) {
        spawn()
        spawnIn = 0.45 + Math.random() * 0.6
      }

      ctx.clearRect(0, 0, width, height)

      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]
        b.y -= b.speed * dt
        b.phase += dt * 1.6
        const x = b.x + Math.sin(b.phase) * 6
        if (b.y < -b.r * 2) {
          bubbles.splice(i, 1)
          continue
        }
        const gradient = ctx.createRadialGradient(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.1, x, b.y, b.r)
        if (b.golden) {
          gradient.addColorStop(0, 'rgba(255, 248, 220, 0.95)')
          gradient.addColorStop(0.55, 'rgba(250, 204, 21, 0.75)')
          gradient.addColorStop(1, 'rgba(202, 138, 4, 0.55)')
        } else {
          gradient.addColorStop(0, `hsla(${b.hue}, 90%, 92%, 0.9)`)
          gradient.addColorStop(0.6, `hsla(${b.hue}, 75%, 62%, 0.45)`)
          gradient.addColorStop(1, `hsla(${b.hue}, 70%, 50%, 0.3)`)
        }
        ctx.beginPath()
        ctx.arc(x, b.y, b.r, 0, Math.PI * 2)
        ctx.fillStyle = gradient
        ctx.fill()
        ctx.strokeStyle = b.golden ? 'rgba(250, 204, 21, 0.9)' : `hsla(${b.hue}, 70%, 70%, 0.6)`
        ctx.lineWidth = 1.2
        ctx.stroke()
        // Reflexo.
        ctx.beginPath()
        ctx.arc(x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.18, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255,255,255,0.7)'
        ctx.fill()
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]
        p.life -= dt * 1.8
        if (p.life <= 0) {
          particles.splice(i, 1)
          continue
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += 120 * dt
        ctx.beginPath()
        ctx.arc(p.x, p.y, 2.2 * p.life + 0.6, 0, Math.PI * 2)
        ctx.fillStyle = `hsla(${p.hue}, 85%, 60%, ${p.life})`
        ctx.fill()
      }

      ctx.textAlign = 'center'
      ctx.font = '600 14px system-ui, sans-serif'
      for (let i = floaters.length - 1; i >= 0; i--) {
        const f = floaters[i]
        f.life -= dt * 1.4
        if (f.life <= 0) {
          floaters.splice(i, 1)
          continue
        }
        f.y -= 30 * dt
        ctx.fillStyle = `rgba(16, 185, 129, ${f.life})`
        ctx.fillText(f.text, f.x, f.y)
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)

    const onPointerDown = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const px = event.clientX - rect.left
      const py = event.clientY - rect.top
      // A bolha de cima (a última desenhada) tem prioridade.
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]
        const x = b.x + Math.sin(b.phase) * 6
        if ((px - x) ** 2 + (py - b.y) ** 2 > (b.r + 6) ** 2) continue
        bubbles.splice(i, 1)
        const points = b.golden ? 5 : 1
        const count = reduceMotion ? 6 : 14
        for (let k = 0; k < count; k++) {
          const angle = (k / count) * Math.PI * 2
          const speed = 60 + Math.random() * 90
          particles.push({ x, y: b.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, hue: b.golden ? 45 : b.hue })
        }
        floaters.push({ x, y: b.y - b.r, text: `+${points}`, life: 1 })
        scoreRef.current += points
        setScore(scoreRef.current)
        setBest((previous) => {
          if (scoreRef.current <= previous) return previous
          window.localStorage.setItem(BEST_KEY, String(scoreRef.current))
          return scoreRef.current
        })
        break
      }
    }
    canvas.addEventListener('pointerdown', onPointerDown)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
    }
  }, [reduceMotion])

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl bg-gradient-to-b from-sky-500/10 via-violet-500/5 to-emerald-500/10">
      <canvas
        ref={canvasRef}
        aria-label="Minigame: estoure as bolhas"
        className="absolute inset-0 h-full w-full cursor-pointer touch-none"
      />
      <div className="pointer-events-none absolute top-2 left-3 flex items-baseline gap-3 text-xs text-muted-foreground">
        <span>
          <b className="text-base font-semibold text-foreground tabular-nums">{score}</b> pontos
        </span>
        <span className="tabular-nums">recorde {best}</span>
      </div>
      {score === 0 && (
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-muted-foreground">
          Toque nas bolhas para estourar · as douradas valem 5
        </p>
      )}
    </div>
  )
}

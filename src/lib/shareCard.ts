import type { ThemeId } from './theme'

export interface ResultCardData {
  outcome: 'VICTORY' | 'DEFEAT' | 'ESCAPED'
  modeLabel: string
  party: string[]
  rounds: number
  damage: number
  oneMores: number
  allOuts: number
  yenEarned: number
  theme: ThemeId
}

export const RESULT_CARD_SIZE = { width: 1080, height: 1350 }

const PALETTES: Record<ThemeId, { bg: string; panel: string; ink: string; muted: string; accent: string; accentInk: string; mark: string }> = {
  'persona-5': { bg: '#0b0b10', panel: '#17171f', ink: '#ffffff', muted: '#c9c2b4', accent: '#e60012', accentInk: '#ffffff', mark: '★' },
  'persona-3': { bg: '#04142e', panel: '#0a2447', ink: '#eaf6ff', muted: '#a9c6e8', accent: '#35c4ff', accentInk: '#04142e', mark: '☾' },
  'persona-4': { bg: '#ffd60a', panel: '#ffffff', ink: '#111111', muted: '#4a3d00', accent: '#111111', accentInk: '#ffd60a', mark: '☀' },
}

export function resultCardLines(data: ResultCardData): string[] {
  return [
    data.outcome,
    data.modeLabel,
    data.party.join(' · '),
    `Rounds ${data.rounds}`,
    `Damage ${data.damage.toLocaleString()}`,
    `One Mores ${data.oneMores}`,
    `All-Out Attacks ${data.allOuts}`,
    `Yen earned ¥${data.yenEarned.toLocaleString()}`,
  ]
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export async function renderResultCard(data: ResultCardData): Promise<Blob> {
  const { width, height } = RESULT_CARD_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is unavailable on this device.')
  const palette = PALETTES[data.theme]

  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, width, height)
  // Original decorative marks per theme: starburst / moon dots / TV scanlines.
  ctx.save()
  ctx.globalAlpha = data.theme === 'persona-4' ? 0.16 : 0.22
  ctx.fillStyle = palette.accent
  if (data.theme === 'persona-5') {
    ctx.translate(width * 0.82, height * 0.16)
    ctx.rotate(-0.25)
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8)
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(360, -28); ctx.lineTo(360, 28); ctx.closePath(); ctx.fill()
    }
  } else if (data.theme === 'persona-3') {
    for (let i = 0; i < 70; i++) {
      const x = (i * 173) % width
      const y = (i * 269) % height
      ctx.beginPath(); ctx.arc(x, y, 3 + (i % 4), 0, Math.PI * 2); ctx.fill()
    }
    ctx.beginPath(); ctx.arc(width * 0.82, height * 0.15, 92, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = palette.bg
    ctx.beginPath(); ctx.arc(width * 0.86, height * 0.13, 82, 0, Math.PI * 2); ctx.fill()
  } else {
    for (let y = 0; y < height; y += 18) ctx.fillRect(0, y, width, 5)
  }
  ctx.restore()

  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.rotate(data.theme === 'persona-5' ? -0.018 : 0)
  ctx.translate(-width / 2, -height / 2)
  ctx.fillStyle = palette.panel
  roundRect(ctx, 76, 120, width - 152, height - 240, data.theme === 'persona-5' ? 18 : 42)
  ctx.fill()
  ctx.lineWidth = 10
  ctx.strokeStyle = palette.accent
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = palette.accent
  ctx.font = '900 54px system-ui, sans-serif'
  ctx.fillText(`${palette.mark} ONE MORE! ${palette.mark}`, width / 2, 250)
  ctx.fillStyle = palette.ink
  ctx.font = 'italic 900 138px system-ui, sans-serif'
  ctx.fillText(data.outcome, width / 2, 405)
  ctx.fillStyle = palette.muted
  ctx.font = '700 42px system-ui, sans-serif'
  ctx.fillText(data.modeLabel.toUpperCase(), width / 2, 478)

  ctx.fillStyle = palette.accent
  roundRect(ctx, 170, 535, width - 340, 92, 18); ctx.fill()
  ctx.fillStyle = palette.accentInk
  ctx.font = '900 40px system-ui, sans-serif'
  ctx.fillText(data.party.join('  ·  '), width / 2, 594, width - 390)

  const stats: [string, string][] = [
    ['ROUNDS', String(data.rounds)],
    ['DAMAGE', data.damage.toLocaleString()],
    ['ONE MORES', String(data.oneMores)],
    ['ALL-OUTS', String(data.allOuts)],
    ['YEN EARNED', `¥${data.yenEarned.toLocaleString()}`],
  ]
  stats.forEach(([label, value], i) => {
    const y = 735 + i * 82
    ctx.textAlign = 'left'; ctx.fillStyle = palette.muted; ctx.font = '800 34px system-ui, sans-serif'
    ctx.fillText(label, 190, y)
    ctx.textAlign = 'right'; ctx.fillStyle = palette.ink; ctx.font = 'italic 900 48px system-ui, sans-serif'
    ctx.fillText(value, width - 190, y)
  })

  ctx.textAlign = 'center'
  ctx.fillStyle = palette.muted
  ctx.font = '600 32px system-ui, sans-serif'
  ctx.fillText('— One More! · unofficial fan project', width / 2, height - 180)
  ctx.restore()

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not render the result card.')), 'image/png')
  })
}

export async function shareResultCard(data: ResultCardData): Promise<'shared' | 'downloaded' | 'dismissed'> {
  const blob = await renderResultCard(data)
  const file = new File([blob], 'one-more-result.png', { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean }
  if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ files: [file], title: 'One More! result', text: `${data.outcome} in One More!` })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'dismissed'
      // Fall through to download.
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'one-more-result.png'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

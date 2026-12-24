/** Contratos e utilitários compartilhados pelas ações de aquecimento. */

import type { CdpSession } from './cdp'

export interface WarmupActionContext {
  cdp: CdpSession
  /** Faixa sorteada já resolvida: valor entre min e max. */
  amount: number
  /** true quando a sessão foi pausada, cancelada ou excluída. */
  isAborted: () => boolean
  /** Registra um passo no histórico do perfil. */
  log: (message: string) => void
  /** Comentários disponíveis para a ação Comentar. */
  comments: string[]
  /**
   * Memória da sessão inteira, para as ações não repetirem o mesmo alvo.
   * A sessão chama a ação dezenas de vezes, uma interação por vez; sem isso
   * a ação não saberia em quais posts já comentou.
   */
  seen?: Set<string>
}

export interface WarmupActionResult {
  done: number
  failures: string[]
}

export type WarmupActionRunner = (ctx: WarmupActionContext) => Promise<WarmupActionResult>

export const FB_BASE = 'https://www.facebook.com'

export function randInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max))
  const hi = Math.floor(Math.max(min, max))
  if (hi <= lo) return lo
  return Math.floor(Math.random() * (hi - lo + 1)) + lo
}

export function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Pausa curta com variação, para não ficar robótico. */
export async function humanPause(minMs = 600, maxMs = 1800): Promise<void> {
  await sleep(randInt(minMs, maxMs))
}

export async function waitUntil(
  check: () => Promise<boolean> | boolean,
  timeoutMs = 15_000,
  intervalMs = 500,
): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      if (await check()) return true
    } catch {
      /* tenta de novo */
    }
    await sleep(intervalMs)
  }
  return false
}

/** Rola a página em passos com variação, como uma leitura humana. */
export async function humanScroll(cdp: CdpSession, durationSeconds: number, isAborted: () => boolean) {
  const deadline = Date.now() + durationSeconds * 1000
  while (Date.now() < deadline && !isAborted()) {
    const step = randInt(280, 720)
    const pause = randInt(700, 2200)
    await cdp
      .eval(`window.scrollBy({ top: ${step}, behavior: 'smooth' }); true`)
      .catch(() => false)
    await sleep(Math.min(pause, Math.max(0, deadline - Date.now())))
    // Volta ao topo de vez em quando, como quem reinicia a leitura.
    if (Math.random() < 0.08) {
      await cdp.eval('window.scrollTo({ top: 0, behavior: "smooth" }); true').catch(() => false)
      await sleep(randInt(1200, 2600))
    }
  }
}

/** Garante que estamos numa página do Facebook; se não, navega para a home. */
export async function ensureFacebook(cdp: CdpSession): Promise<void> {
  const url = await cdp.currentUrl()
  if (!url || !/facebook\.com/i.test(url)) {
    await cdp.navigate(`${FB_BASE}/`)
    await humanPause(1500, 3000)
    return
  }
  if (/login|checkpoint/i.test(url)) {
    throw new Error('Perfil caiu na tela de login ou checkpoint do Facebook')
  }
}

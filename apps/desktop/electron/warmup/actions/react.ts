import {
  CLOSE_REACTIONS_SCRIPT,
  REACTION_OPTIONS_SCRIPT,
  REACT_TARGET_SCRIPT,
  verifyReactionScript,
} from '../scripts'
import { ensureFacebook, humanPause, pickOne, sleep, type WarmupActionRunner } from '../types'

/**
 * Cada reação aceita variações de nome (pt-BR e inglês), porque o rótulo
 * acessível muda conforme o idioma da conta e a versão do Facebook.
 */
const REACTIONS: string[][] = [
  ['Amei', 'Love'],
  ['Haha'],
  ['Uau', 'Wow'],
  ['Triste', 'Sad'],
  ['Grr', 'Angry', 'Raiva'],
]

interface ReactTarget {
  ok: boolean
  x?: number
  y?: number
  label?: string
  reason?: string
  pending?: number
  total?: number
}

interface ReactionOption {
  label: string
  x: number
  y: number
  w: number
  h: number
}

/**
 * Reage a posts com reações variadas.
 *
 * Descobertas importantes sobre o Facebook:
 * - o seletor de reações só abre com hover real do mouse (CDP Input);
 * - as opções do seletor só aplicam a reação com clique real do mouse;
 *   `el.click()` sintético é ignorado pela página;
 * - por isso o fluxo inteiro usa mouse de verdade e confirma o resultado
 *   pelo rótulo do botão ("Remover X do post").
 */
export const reactAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = target * 3
  const notes = new Set<string>()

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1

    const point = await ctx.cdp.eval<ReactTarget>(REACT_TARGET_SCRIPT).catch((err) => {
      failures.push(`Reagir: ${err instanceof Error ? err.message : String(err)}`)
      return { ok: false } as ReactTarget
    })

    if (!point?.ok || typeof point.x !== 'number' || typeof point.y !== 'number') {
      await ctx.cdp
        .eval('window.scrollBy({ top: 800 + Math.floor(Math.random() * 400), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1400, 2400)
      notes.add(point?.reason ?? 'nenhum post disponível')
      continue
    }

    // Hover real: é o que faz o seletor abrir.
    await ctx.cdp.hoverAt(point.x, point.y)
    await humanPause(700, 1100)

    const opened = await ctx.cdp
      .eval<{ ok: boolean; reason?: string; options: ReactionOption[] }>(REACTION_OPTIONS_SCRIPT)
      .catch(() => ({ ok: false, reason: 'erro ao ler seletor', options: [] }))

    if (!opened?.ok || opened.options.length === 0) {
      notes.add(opened?.reason ?? 'seletor não abriu')
      await ctx.cdp.eval(CLOSE_REACTIONS_SCRIPT).catch(() => false)
      await humanPause(900, 1600)
      continue
    }

    // Sorteia uma reação e acha a opção correspondente no seletor.
    const aliases = pickOne(REACTIONS).map((a) => a.toLowerCase())
    const option = opened.options.find((o) => aliases.includes(o.label.toLowerCase()))

    if (!option) {
      notes.add('reação sorteada ausente no seletor')
      await ctx.cdp.eval(CLOSE_REACTIONS_SCRIPT).catch(() => false)
      await humanPause(900, 1600)
      continue
    }

    // Clique de mouse real na opção: clique sintético não aplica a reação.
    await ctx.cdp.hoverAt(option.x, option.y)
    await humanPause(180, 380)
    await ctx.cdp.clickAt(option.x, option.y)
    await humanPause(900, 1500)

    const check = await ctx.cdp
      .eval<{ reacted: boolean; label?: string | null }>(verifyReactionScript(point.label ?? ''))
      .catch(() => ({ reacted: false, label: null }))

    if (check?.reacted) {
      done += 1
      notes.add(`${option.label} aplicada`)
    } else {
      notes.add(`sem confirmação para ${option.label}`)
      await ctx.cdp.eval(CLOSE_REACTIONS_SCRIPT).catch(() => false)
    }

    await humanPause(1200, 2400)
    await sleep(300)
  }

  if (done === 0) {
    failures.push(...[...notes].slice(0, 3))
  }

  return { done, failures }
}

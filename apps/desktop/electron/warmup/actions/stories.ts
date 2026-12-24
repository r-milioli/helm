import { CLOSE_STORIES_SCRIPT, STORY_VIEWER_SCRIPT, storyTrayScript } from '../scripts'
import { FB_BASE, ensureFacebook, humanPause, randInt, sleep, type WarmupActionRunner } from '../types'
import type { CdpSession } from '../cdp'

interface TrayStory {
  ok: boolean
  name?: string
  x?: number
  y?: number
  total?: number
  reason?: string
}

interface StoryViewer {
  open: boolean
  url?: string
  card?: string
  index?: number
  total?: number
  owner?: string
  next?: { x: number; y: number } | null
  close?: { x: number; y: number } | null
}

/**
 * Assiste stories do feed.
 *
 * Descobertas sobre a bandeja do Facebook:
 * - o primeiro item é "Criar story" e o segundo é "Seu story", então abrir o
 *   primeiro link `/stories/` caía no criador de story e era contado como
 *   story assistido;
 * - os stories reais têm rótulo "Story de X";
 * - dentro do visualizador os cartões avançam por "Próximo cartão", e o
 *   rótulo "Cartão do story N de M" permite contar o que foi visto.
 *
 * Por isso: sorteia um story real, avança cartão por cartão até a quantidade
 * pedida e fecha o visualizador ao final.
 */
export const storiesAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  const seen = ctx.seen ?? new Set<string>()
  const skipped = Array.from(seen)
    .filter((key) => key.startsWith('story:'))
    .map((key) => key.slice('story:'.length))

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = target * 3 + 3

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1

    await ensureFeed(ctx.cdp)

    const tray = await ctx.cdp
      .eval<TrayStory>(storyTrayScript(skipped))
      .catch(() => ({ ok: false, reason: 'erro ao ler a bandeja' }) as TrayStory)

    if (!tray?.ok || typeof tray.x !== 'number' || typeof tray.y !== 'number') {
      if (tray?.reason && !failures.includes(tray.reason)) failures.push(tray.reason)
      // Sem stories novos: rola a bandeja para carregar mais.
      await ctx.cdp
        .eval(
          '(() => { const t = document.querySelector(\'[aria-label="bandeja de stories"], [aria-label="story tray"]\'); if (t) t.scrollBy({ left: 400, behavior: "smooth" }); else window.scrollBy({ top: 300, behavior: "smooth" }); return true; })()',
        )
        .catch(() => false)
      await humanPause(900, 1800)
      continue
    }

    if (tray.name) {
      seen.add(`story:${tray.name}`)
      skipped.push(tray.name)
    }
    await ctx.cdp.hoverAt(tray.x, tray.y)
    await humanPause(200, 400)
    await ctx.cdp.clickAt(tray.x, tray.y)
    await humanPause(1400, 2600)

    const viewer = await ctx.cdp
      .eval<StoryViewer>(STORY_VIEWER_SCRIPT)
      .catch(() => ({ open: false }) as StoryViewer)

    if (!viewer?.open) {
      if (!failures.includes('visualizador de stories não abriu')) {
        failures.push('visualizador de stories não abriu')
      }
      await ensureFeed(ctx.cdp)
      continue
    }

    // Conta os cartões vistos, avançando de um em um. O visualizador segue
    // sozinho para o próximo perfil, então o dono pode mudar no meio.
    let cards = 0
    let cardIndex = Number(viewer.index) || 0
    let cardTotal = Number(viewer.total) || 0
    let owner = viewer.owner || tray.name || ''
    let current = viewer

    while (done < target && !ctx.isAborted()) {
      const total = cardTotal || Number(current.total) || 0
      // Fica no cartão o tempo de quem está lendo o story.
      await humanPause(1500, 3600)
      cards += 1
      done += 1
      if (owner) {
        seen.add(`story:${owner}`)
        const position = total > 0 ? ` (cartão ${cardIndex || cards} de ${total})` : ''
        ctx.log(`Story assistido: ${owner}${position}`)
      }

      if (done >= target) break

      const next = current.next
      if (!next) break

      await ctx.cdp.hoverAt(next.x, next.y)
      await humanPause(120, 260)
      await ctx.cdp.clickAt(next.x, next.y)
      await sleep(randInt(700, 1400))

      const after = await ctx.cdp
        .eval<StoryViewer>(STORY_VIEWER_SCRIPT)
        .catch(() => ({ open: false }) as StoryViewer)

      if (!after?.open) {
        // O visualizador fechou: o story acabou.
        break
      }

      const afterIndex = Number(after.index) || 0
      const afterTotal = Number(after.total) || 0
      if (afterIndex > 0 && afterIndex === cardIndex) {
        // O clique não mudou de cartão; não conta o mesmo duas vezes.
        current = after
        await humanPause(700, 1400)
        break
      }
      // Índice menor que o anterior indica outro story na sequência.
      cardIndex = afterIndex || cardIndex + 1
      cardTotal = afterTotal || cardTotal
      if (after.owner) owner = after.owner
      current = after
    }

    await ctx.cdp.eval(CLOSE_STORIES_SCRIPT).catch(() => false)
    await humanPause(800, 1600)
    await ensureFeed(ctx.cdp)
    await humanPause(600, 1400)
  }

  await ctx.cdp.eval(CLOSE_STORIES_SCRIPT).catch(() => false)
  await ensureFeed(ctx.cdp)

  if (done === 0 && failures.length === 0) {
    failures.push('Nenhum story disponível')
  }

  return { done, failures: [...new Set(failures)].slice(0, 3) }
}

/** Garante que o perfil está no feed, fora do visualizador de stories. */
async function ensureFeed(cdp: CdpSession): Promise<void> {
  const url = await cdp.currentUrl()
  if (!url || !/facebook\.com/i.test(url) || /\/stories\//i.test(url)) {
    if (/\/stories\//i.test(url)) {
      await cdp.eval(CLOSE_STORIES_SCRIPT).catch(() => false)
      await humanPause(600, 1200)
    }
    const now = await cdp.currentUrl()
    if (!now || !/facebook\.com/i.test(now) || /\/stories\//i.test(now)) {
      await cdp.navigate(`${FB_BASE}/`).catch(() => undefined)
      await humanPause(1400, 2600)
    }
  }
}

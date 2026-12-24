import {
  CLOSE_SHARE_SCRIPT,
  SHARE_CONFIRM_SCRIPT,
  SHARE_NOW_SCRIPT,
  shareTargetScript,
} from '../scripts'
import { ensureFacebook, humanPause, sleep, waitUntil, type WarmupActionRunner } from '../types'
import type { CdpSession } from '../cdp'

interface ShareTarget {
  ok: boolean
  x?: number
  y?: number
  label?: string
  subject?: string
  reason?: string
}

interface ShareNow {
  ok: boolean
  x?: number
  y?: number
  reason?: string
}

interface ShareConfirm {
  ok: boolean
  stillOpen?: boolean
  toasted?: boolean
}

/**
 * Rola o feed entre um compartilhamento e outro.
 *
 * A ação não compartilha posts em sequência: depois de cada um ela lê o feed
 * por um trecho variável, às vezes volta um pouco, e só então escolhe outro
 * post.
 */
async function readFeedBetweenShares(cdp: CdpSession, isAborted: () => boolean): Promise<void> {
  const steps = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < steps && !isAborted(); i += 1) {
    const up = Math.random() < 0.18
    const distance = up
      ? 200 + Math.floor(Math.random() * 400)
      : 260 + Math.floor(Math.random() * 620)
    await cdp
      .eval(`window.scrollBy({ top: ${up ? '-' : ''}${distance}, behavior: 'smooth' }); true`)
      .catch(() => false)
    await humanPause(900, 2100)
  }
}

/**
 * Compartilha posts do feed.
 *
 * A escolha do post é sorteada entre os que estão por perto. Entre um
 * compartilhamento e outro o perfil lê o feed, em vez de pegar o próximo
 * post da lista.
 */
export const shareAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  const seen = ctx.seen ?? new Set<string>()
  const skipped = Array.from(seen)
    .filter((key) => key.startsWith('share:'))
    .map((key) => key.slice('share:'.length))

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = target * 5
  let scrollsWithoutTarget = 0

  // Já compartilhou nesta sessão? Então lê o feed antes de escolher o próximo
  // post — é isso que impede compartilhar posts seguidos quando a sessão
  // chama a ação várias vezes, uma interação por vez.
  if (skipped.length > 0 && !ctx.isAborted()) {
    await readFeedBetweenShares(ctx.cdp, ctx.isAborted)
  }

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1

    const point = await ctx.cdp
      .eval<ShareTarget>(shareTargetScript(skipped))
      .catch(() => ({ ok: false, reason: 'erro ao achar o botão de compartilhar' }) as ShareTarget)

    if (!point?.ok || typeof point.x !== 'number' || typeof point.y !== 'number') {
      const reason = point?.reason
      if (reason && reason !== 'sem post por perto' && reason !== 'sem botão de compartilhar') {
        if (!failures.includes(reason)) failures.push(reason)
      }

      scrollsWithoutTarget += 1
      if (scrollsWithoutTarget >= 4) {
        scrollsWithoutTarget = 0
        await ctx.cdp.eval('window.scrollTo({ top: 0, behavior: "smooth" }); true').catch(() => false)
        await humanPause(1200, 2400)
      } else {
        await readFeedBetweenShares(ctx.cdp, ctx.isAborted)
      }
      continue
    }

    scrollsWithoutTarget = 0
    if (point.subject) {
      skipped.push(point.subject)
      seen.add(`share:${point.subject}`)
    }

    await ctx.cdp.hoverAt(point.x, point.y)
    await humanPause(200, 450)
    await ctx.cdp.clickAt(point.x, point.y)

    const nowReady = await waitUntil(async () => {
      const now = await ctx.cdp.eval<ShareNow>(SHARE_NOW_SCRIPT).catch(() => ({ ok: false }))
      return Boolean(now?.ok)
    }, 6000, 400)

    const now = await ctx.cdp
      .eval<ShareNow>(SHARE_NOW_SCRIPT)
      .catch(() => ({ ok: false, reason: 'sem botão compartilhar agora' }) as ShareNow)

    if (!nowReady || !now?.ok || typeof now.x !== 'number' || typeof now.y !== 'number') {
      if (!failures.includes('diálogo de compartilhar não abriu')) {
        failures.push('diálogo de compartilhar não abriu')
      }
      await ctx.cdp.eval(CLOSE_SHARE_SCRIPT).catch(() => false)
      await humanPause(700, 1400)
      continue
    }

    await ctx.cdp.hoverAt(now.x, now.y)
    await humanPause(150, 320)
    await ctx.cdp.clickAt(now.x, now.y)

    const shared = await waitUntil(async () => {
      const check = await ctx.cdp
        .eval<ShareConfirm>(SHARE_CONFIRM_SCRIPT)
        .catch(() => ({ ok: false }))
      return Boolean(check?.ok)
    }, 6000, 400)

    if (shared) {
      done += 1
      if (point.subject) ctx.log(`Compartilhou o post de ${point.subject}`)
    } else if (!failures.includes('compartilhamento não confirmado')) {
      failures.push('compartilhamento não confirmado')
      await ctx.cdp.eval(CLOSE_SHARE_SCRIPT).catch(() => false)
    }

    await humanPause(900, 1600)
    await ctx.cdp.eval(CLOSE_SHARE_SCRIPT).catch(() => false)

    if (done < target) {
      await readFeedBetweenShares(ctx.cdp, ctx.isAborted)
    }
    await sleep(200)
  }

  await ctx.cdp.eval(CLOSE_SHARE_SCRIPT).catch(() => false)

  if (done === 0 && failures.length === 0) {
    failures.push('Nenhum post disponível para compartilhar')
  }

  return { done, failures: [...new Set(failures)].slice(0, 3) }
}

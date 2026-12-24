import { addFriendConfirmScript, addFriendTargetScript, GO_HOME_SCRIPT } from '../scripts'
import { FB_BASE, humanPause, sleep, waitUntil, type WarmupActionRunner } from '../types'
import type { CdpSession } from '../cdp'

interface FriendTarget {
  ok: boolean
  name?: string
  x?: number
  y?: number
  reason?: string
}

interface FriendConfirm {
  ok: boolean
}

/**
 * Envia solicitações de amizade nas sugestões.
 *
 * O script antigo procurava o rótulo "Adicionar amigo", que não existe no
 * Facebook em português: o botão real é "Adicionar aos amigos" / "Adicionar
 * NOME aos amigos". Por isso a ação sempre voltava zero.
 *
 * Agora: abre as sugestões, sorteia um botão visível, clica, confirma
 * "Pedido enviado" e volta ao feed.
 */
export const addFriendsAction: WarmupActionRunner = async (ctx) => {
  const target = Math.max(1, ctx.amount)
  const seen = ctx.seen ?? new Set<string>()
  const skipped = Array.from(seen)
    .filter((key) => key.startsWith('friend:'))
    .map((key) => key.slice('friend:'.length))

  await ctx.cdp.navigate(`${FB_BASE}/friends/suggestions`)
  await humanPause(2400, 4000)

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = target * 4 + 4
  let scrollsWithoutTarget = 0
  let triedFriendsHome = false

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1

    const point = await ctx.cdp
      .eval<FriendTarget>(addFriendTargetScript(skipped))
      .catch(() => ({ ok: false, reason: 'erro ao achar o botão de adicionar' }) as FriendTarget)

    if (!point?.ok || typeof point.x !== 'number' || typeof point.y !== 'number') {
      const reason = point?.reason
      if (reason && reason !== 'sem sugestão por perto' && reason !== 'sem botão de adicionar amigos') {
        if (!failures.includes(reason)) failures.push(reason)
      }

      scrollsWithoutTarget += 1
      if (scrollsWithoutTarget >= 3 && !triedFriendsHome) {
        triedFriendsHome = true
        scrollsWithoutTarget = 0
        await ctx.cdp.navigate(`${FB_BASE}/friends/`).catch(() => undefined)
        await humanPause(2000, 3400)
        continue
      }

      await ctx.cdp
        .eval('window.scrollBy({ top: 500 + Math.floor(Math.random() * 400), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1000, 2000)
      continue
    }

    scrollsWithoutTarget = 0
    if (point.name) {
      skipped.push(point.name)
      seen.add(`friend:${point.name}`)
    }

    await ctx.cdp.hoverAt(point.x, point.y)
    await humanPause(180, 360)
    await ctx.cdp.clickAt(point.x, point.y)

    const confirmed = await waitUntil(async () => {
      const check = await ctx.cdp
        .eval<FriendConfirm>(addFriendConfirmScript(point.name ?? ''))
        .catch(() => ({ ok: false }))
      return Boolean(check?.ok)
    }, 5000, 400)

    if (confirmed) {
      done += 1
      if (point.name) ctx.log(`Pedido de amizade enviado para ${point.name}`)
    } else if (!failures.includes('pedido de amizade não confirmado')) {
      failures.push('pedido de amizade não confirmado')
    }

    await humanPause(900, 1800)
    if (done < target && Math.random() < 0.55) {
      await ctx.cdp
        .eval('window.scrollBy({ top: 220 + Math.floor(Math.random() * 280), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(700, 1400)
    }
    await sleep(200)
  }

  if (done === 0 && failures.length === 0) {
    failures.push('Nenhuma sugestão de amizade disponível')
  }

  await returnToFeed(ctx.cdp)
  return { done, failures: [...new Set(failures)].slice(0, 3) }
}

async function returnToFeed(cdp: CdpSession): Promise<void> {
  try {
    const result = await cdp.eval<{ ok: boolean }>(GO_HOME_SCRIPT)
    if (result?.ok) {
      await humanPause(800, 1400)
      return
    }
  } catch {
    /* tenta navegação direta */
  }
  await cdp.navigate(`${FB_BASE}/`).catch(() => undefined)
  await humanPause(1200, 2200)
}

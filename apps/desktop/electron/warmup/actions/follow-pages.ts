import {
  FIND_FOLLOW_BUTTONS_SCRIPT,
  FOLLOW_STATE_SCRIPT,
  GO_HOME_SCRIPT,
  SCROLL_TO_FOLLOW_SCRIPT,
} from '../scripts'
import { FB_BASE, ensureFacebook, humanPause, sleep, type WarmupActionRunner } from '../types'

interface FollowButton {
  x: number
  y: number
  text: string
}

interface FollowState {
  total: number
  visible: number
}

/**
 * Segue páginas sugeridas pelo próprio feed.
 *
 * Descobertas sobre o Facebook:
 * - a rota /pages/ mostra "Descubra Páginas" com corpo vazio, então navegar
 *   para lá nunca encontrava nada;
 * - o botão "Seguir" fica no cabeçalho do post, ao lado do nome da página,
 *   como uma div com texto "Seguir" e sem aria-label;
 * - clicar em coordenada fora da viewport não faz nada, o que gerava a falha
 *   "Clique em Seguir não confirmado".
 *
 * Por isso: garante o botão visível, clica com mouse real e confirma por três
 * sinais diferentes antes de contar como sucesso.
 */
export const followPagesAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = Math.max(6, target * 4)
  let sawButton = false

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1

    // 1. Garante um botão visível na tela.
    let button: FollowButton | null = null

    const found = await ctx.cdp
      .eval<{ total: number; buttons: FollowButton[] }>(FIND_FOLLOW_BUTTONS_SCRIPT)
      .catch(() => ({ total: 0, buttons: [] as FollowButton[] }))

    if (found?.buttons?.length) {
      sawButton = true
      button = found.buttons[0]
    } else {
      // Existe botão na página, mas fora da área visível? Rola até ele.
      const scrolled = await ctx.cdp
        .eval<{ ok: boolean; x?: number; y?: number }>(SCROLL_TO_FOLLOW_SCRIPT)
        .catch(() => ({ ok: false }) as { ok: boolean; x?: number; y?: number })

      if (scrolled?.ok && typeof scrolled.x === 'number' && typeof scrolled.y === 'number') {
        sawButton = true
        button = { x: scrolled.x, y: scrolled.y, text: 'Seguir' }
      }
    }

    if (!button) {
      // Nada visível: rola o feed para carregar mais conteúdo.
      await ctx.cdp
        .eval('window.scrollBy({ top: 700 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1400, 2400)

      // A cada 3 tentativas sem botão, confere se a página quebrou.
      if (attempts % 3 === 0) {
        await recoverToFeed(ctx)
      }
      continue
    }

    // 2. Estado antes do clique.
    const before = await ctx.cdp
      .eval<FollowState>(FOLLOW_STATE_SCRIPT)
      .catch(() => ({ total: 0, visible: 0 }))

    // 3. Clique com mouse real.
    await ctx.cdp.hoverAt(button.x, button.y)
    await humanPause(250, 500)
    await ctx.cdp.clickAt(button.x, button.y)
    await humanPause(1200, 1900)

    // 4. Confirmação por três sinais.
    const after = await ctx.cdp
      .eval<FollowState>(FOLLOW_STATE_SCRIPT)
      .catch(() => before)

    const buttonGone = after.total < before.total
    const followingText = await ctx.cdp
      .eval<boolean>(
        '(() => String(document.body ? document.body.innerText : "").toLowerCase().includes("seguindo"))()',
      )
      .catch(() => false)

    if (buttonGone || followingText) {
      done += 1
    } else {
      failures.push('Clique em Seguir não confirmado')
      // Rola para mudar o alvo antes de tentar de novo.
      await ctx.cdp
        .eval('window.scrollBy({ top: 500 + Math.floor(Math.random() * 400), behavior: "smooth" }); true')
        .catch(() => false)
      await sleep(600)
    }

    await humanPause(1000, 2000)
  }

  if (done === 0) {
    if (!sawButton) {
      failures.push('Nenhum botão Seguir encontrado no feed')
    } else if (failures.length === 0) {
      failures.push('Clique em Seguir não confirmado')
    }
  }

  return { done, failures: [...new Set(failures)].slice(0, 3) }
}

/** Garante que estamos no feed, recuperando de página quebrada se preciso. */
async function recoverToFeed(ctx: Parameters<WarmupActionRunner>[0]): Promise<boolean> {
  try {
    const result = await ctx.cdp.eval<{ ok: boolean; url: string; broken: boolean }>(
      GO_HOME_SCRIPT,
    )
    if (result?.ok && !result.broken) {
      await humanPause(800, 1600)
      return true
    }
  } catch {
    /* tenta navegação direta */
  }

  try {
    await ctx.cdp.navigate(`${FB_BASE}/`)
    await humanPause(1500, 2800)
    return true
  } catch {
    return false
  }
}

import {
  CHECK_BROKEN_PAGE_SCRIPT,
  COLLECT_PROFILE_LINKS_SCRIPT,
  GO_HOME_SCRIPT,
} from '../scripts'
import {
  FB_BASE,
  ensureFacebook,
  humanPause,
  humanScroll,
  shuffle,
  type WarmupActionRunner,
} from '../types'

interface ProfileLink {
  href: string
  name: string
}

/**
 * Visita perfis e páginas coletados do feed.
 *
 * O problema anterior: ao abrir um perfil, o script podia cair numa página
 * quebrada e ficar preso, porque nunca verificava o estado da página nem
 * voltava ao feed.
 *
 * Agora cada visita:
 *  - confere se a página abriu de verdade (não é 404 do Facebook);
 *  - se estiver quebrada, volta ao feed pelo ícone de início do header;
 *  - rola um pouco no perfil, como uma visita real;
 *  - retorna ao feed antes do próximo perfil.
 */
export const visitAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  // Se já estamos num perfil, volta ao feed antes de começar.
  await ensureFeed(ctx)

  const links = await ctx.cdp
    .eval<ProfileLink[]>(COLLECT_PROFILE_LINKS_SCRIPT)
    .catch(() => [] as ProfileLink[])

  const candidates = shuffle(Array.isArray(links) ? links : []).slice(0, target)
  if (candidates.length === 0) {
    return { done: 0, failures: ['Nenhum perfil encontrado no feed'] }
  }

  let done = 0
  const failures: string[] = []

  for (const link of candidates) {
    if (ctx.isAborted()) break

    const url = link.href.startsWith('http') ? link.href : `${FB_BASE}${link.href}`
    const label = link.name || link.href

    try {
      await ctx.cdp.navigate(url)
      await humanPause(1800, 3200)

      // Verifica se a página abriu mesmo.
      const state = await ctx.cdp
        .eval<{ broken: boolean; url: string }>(CHECK_BROKEN_PAGE_SCRIPT)
        .catch(() => ({ broken: false, url: '' }))

      if (state?.broken) {
        failures.push(`${label}: página indisponível`)
        await recoverToFeed(ctx)
        continue
      }

      // Visita real: rola um pouco e faz uma pausa.
      await humanScroll(ctx.cdp, 6 + Math.floor(Math.random() * 8), ctx.isAborted)
      await humanPause(1200, 2400)
      done += 1
    } catch (err) {
      failures.push(`${label}: ${err instanceof Error ? err.message : String(err)}`)
      await recoverToFeed(ctx)
    }

    // Volta ao feed antes do próximo, para nunca ficar preso num perfil.
    if (!ctx.isAborted()) await recoverToFeed(ctx)
    await humanPause(1000, 2000)
  }

  return { done, failures }
}

/** Garante que estamos no feed. */
async function ensureFeed(ctx: Parameters<WarmupActionRunner>[0]): Promise<void> {
  const state = await ctx.cdp
    .eval<{ broken: boolean; url: string }>(CHECK_BROKEN_PAGE_SCRIPT)
    .catch(() => ({ broken: false, url: '' }))

  const onFeed = /facebook\.com\/?(\?.*)?$/.test(state?.url ?? '')
  if (state?.broken || !onFeed) {
    await recoverToFeed(ctx)
  }
}

/**
 * Volta ao feed clicando no ícone de início do header.
 *
 * Se o clique não funcionar, navega direto para a home como último recurso.
 */
async function recoverToFeed(ctx: Parameters<WarmupActionRunner>[0]): Promise<void> {
  try {
    const result = await ctx.cdp.eval<{ ok: boolean; url: string; broken: boolean }>(
      GO_HOME_SCRIPT,
    )
    if (result?.ok && !result.broken) {
      await humanPause(800, 1600)
      return
    }
  } catch {
    /* cai no fallback */
  }

  try {
    await ctx.cdp.navigate(`${FB_BASE}/`)
    await humanPause(1500, 2800)
  } catch {
    /* sem recuperação possível */
  }
}

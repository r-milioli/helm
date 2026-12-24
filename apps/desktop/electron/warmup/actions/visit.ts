import { COLLECT_PROFILE_LINKS_SCRIPT } from '../scripts'
import { FB_BASE, ensureFacebook, humanPause, humanScroll, shuffle, type WarmupActionRunner } from '../types'

/** Visita perfis coletados do feed, rolando um pouco em cada um. */
export const visitAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)
  ctx.log(`Visitar até ${target} perfil(is)`)

  const links = await ctx.cdp
    .eval<string[]>(COLLECT_PROFILE_LINKS_SCRIPT)
    .catch(() => [] as string[])

  const candidates = shuffle(Array.isArray(links) ? links : []).slice(0, target)
  if (candidates.length === 0) {
    return { done: 0, failures: ['Nenhum perfil encontrado no feed'] }
  }

  let done = 0
  const failures: string[] = []

  for (const link of candidates) {
    if (ctx.isAborted()) break
    const url = link.startsWith('http') ? link : `${FB_BASE}${link.startsWith('/') ? '' : '/'}${link}`
    try {
      await ctx.cdp.navigate(url)
      await humanPause(2000, 4000)
      await humanScroll(ctx.cdp, 8 + Math.floor(Math.random() * 10), ctx.isAborted)
      done += 1
    } catch (err) {
      failures.push(`Perfil ${link}: ${err instanceof Error ? err.message : String(err)}`)
    }
    await humanPause(1200, 2600)
  }

  return { done, failures }
}

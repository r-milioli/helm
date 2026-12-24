import { followPagesScript } from '../scripts'
import { FB_BASE, humanPause, type WarmupActionRunner } from '../types'

/** Abre páginas sugeridas e segue até N delas. */
export const followPagesAction: WarmupActionRunner = async (ctx) => {
  const target = Math.max(1, ctx.amount)
  ctx.log(`Seguir até ${target} página(s)`)

  await ctx.cdp.navigate(`${FB_BASE}/pages/?category=`)
  await humanPause(2200, 3800)

  let done = await ctx.cdp.eval<number>(followPagesScript(target)).catch(() => 0)

  if (!done) {
    await ctx.cdp.navigate(`${FB_BASE}/pages/`)
    await humanPause(2000, 3200)
    done = await ctx.cdp.eval<number>(followPagesScript(target)).catch(() => 0)
  }

  await humanPause(800, 1600)
  return { done: Number(done) || 0, failures: [] }
}

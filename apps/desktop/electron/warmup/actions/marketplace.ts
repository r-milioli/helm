import { marketplaceScript } from '../scripts'
import { FB_BASE, humanPause, type WarmupActionRunner } from '../types'

/** Explora o Marketplace rolando por alguns segundos. */
export const marketplaceAction: WarmupActionRunner = async (ctx) => {
  const seconds = Math.max(5, ctx.amount)
  ctx.log(`Explorar Marketplace por ${seconds}s`)

  await ctx.cdp.navigate(`${FB_BASE}/marketplace/`)
  await humanPause(2200, 3800)

  await ctx.cdp.eval(marketplaceScript(seconds), (seconds + 30) * 1000)
  return { done: 1, failures: [] }
}

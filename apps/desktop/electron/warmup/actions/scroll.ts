import { scrollFeedScript } from '../scripts'
import { ensureFacebook, humanPause, type WarmupActionRunner } from '../types'

/** Rola o feed simulando leitura durante a duração sorteada. */
export const scrollAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const seconds = Math.max(5, ctx.amount)
  ctx.log(`Scroll no feed por ${seconds}s`)
  await humanPause(500, 1200)
  await ctx.cdp.eval(scrollFeedScript(seconds), (seconds + 30) * 1000)
  return { done: 1, failures: [] }
}

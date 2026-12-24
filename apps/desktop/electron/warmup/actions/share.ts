import { sharePostsScript } from '../scripts'
import { ensureFacebook, humanPause, type WarmupActionRunner } from '../types'

/** Compartilha publicações do feed. */
export const shareAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)
  ctx.log(`Compartilhar até ${target} post(s)`)

  const done = await ctx.cdp
    .eval<number>(sharePostsScript(target), 120_000)
    .catch(() => 0)

  await humanPause(1000, 2000)
  return { done: Number(done) || 0, failures: [] }
}

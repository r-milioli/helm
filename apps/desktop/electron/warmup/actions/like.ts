import { likePostsScript } from '../scripts'
import { ensureFacebook, humanPause, sleep, type WarmupActionRunner } from '../types'

/** Curte até N posts do feed, respeitando o que ainda não foi curtido. */
export const likeAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)
  ctx.log(`Curtir até ${target} post(s)`)
  let done = 0
  const failures: string[] = []

  while (done < target && !ctx.isAborted()) {
    const remaining = target - done
    const result = await ctx.cdp
      .eval<{ liked: number }>(likePostsScript(Math.min(remaining, 3)))
      .catch((err) => {
        failures.push(`Curtir: ${err instanceof Error ? err.message : String(err)}`)
        return { liked: 0 }
      })
    done += result?.liked ?? 0
    if ((result?.liked ?? 0) === 0) break
    await humanPause(1200, 2600)
    await sleep(400)
  }

  return { done, failures }
}

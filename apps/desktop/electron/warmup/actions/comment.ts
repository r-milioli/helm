import { commentScript, SUBMIT_COMMENT_SCRIPT } from '../scripts'
import { ensureFacebook, humanPause, pickOne, shuffle, type WarmupActionRunner } from '../types'

/** Comenta em posts do feed usando a lista pronta de comentários. */
export const commentAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)
  ctx.log(`Comentar em até ${target} post(s)`)

  const pool = shuffle(ctx.comments.filter(Boolean))
  if (pool.length === 0) {
    return { done: 0, failures: ['Lista de comentários vazia'] }
  }

  let done = 0
  const failures: string[] = []
  let index = 0

  while (done < target && !ctx.isAborted()) {
    const text = pool[index % pool.length] ?? pickOne(pool)
    index += 1

    const typed = await ctx.cdp.eval<boolean>(commentScript(text)).catch(() => false)
    if (!typed) break

    await humanPause(1200, 2400)
    await ctx.cdp.eval(SUBMIT_COMMENT_SCRIPT).catch(() => false)
    done += 1

    await humanPause(1800, 3200)
    await ctx.cdp
      .eval('window.scrollBy({ top: 700 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
      .catch(() => false)
    await humanPause(1000, 2200)
  }

  return { done, failures }
}

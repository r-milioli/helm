import { CLOSE_STORIES_SCRIPT, NEXT_STORY_SCRIPT, OPEN_STORIES_SCRIPT } from '../scripts'
import { ensureFacebook, humanPause, randInt, type WarmupActionRunner } from '../types'

/** Abre stories e avança entre eles, fechando ao final. */
export const storiesAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  let done = 0
  const failures: string[] = []

  while (done < target && !ctx.isAborted()) {
    const opened = await ctx.cdp.eval<boolean>(OPEN_STORIES_SCRIPT).catch(() => false)
    if (!opened) {
      if (done === 0) failures.push('Nenhum story disponível')
      break
    }

    await humanPause(2500, 5000)
    done += 1

    const advanced = await ctx.cdp.eval<boolean>(NEXT_STORY_SCRIPT).catch(() => false)
    if (!advanced) {
      await ctx.cdp.eval(CLOSE_STORIES_SCRIPT).catch(() => false)
      await humanPause(800, 1600)
    }
    await humanPause(randInt(900, 2000), randInt(2200, 3600))
  }

  await ctx.cdp.eval(CLOSE_STORIES_SCRIPT).catch(() => false)
  return { done, failures }
}

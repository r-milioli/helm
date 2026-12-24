import { reactPostsScript } from '../scripts'
import { ensureFacebook, humanPause, pickOne, sleep, type WarmupActionRunner } from '../types'

const REACTIONS = ['Amei', 'Haha', 'Uau', 'Triste', 'Grr', 'Love', 'Wow', 'Sad', 'Angry']

/** Reage a posts com reações variadas, sorteadas. */
export const reactAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)
  ctx.log(`Reagir a ${target} post(s)`)
  let done = 0
  const failures: string[] = []

  while (done < target && !ctx.isAborted()) {
    const reaction = pickOne(REACTIONS)
    const result = await ctx.cdp
      .eval<number>(reactPostsScript(1, reaction))
      .catch((err) => {
        failures.push(`Reagir: ${err instanceof Error ? err.message : String(err)}`)
        return 0
      })
    done += Number(result) || 0
    if (!result) break
    await humanPause(1400, 2800)
    await sleep(400)
  }

  return { done, failures }
}

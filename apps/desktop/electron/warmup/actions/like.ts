import { likePostsScript } from '../scripts'
import { ensureFacebook, humanPause, sleep, type WarmupActionRunner } from '../types'

/**
 * Curte posts do feed.
 *
 * O clique direto no botão de reagir aplica "Curtir" sem precisar do seletor.
 * O resultado só conta quando o rótulo do botão muda para Descurtir, o que
 * confirma que a reação foi registrada.
 */
export const likeAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  const target = Math.max(1, ctx.amount)

  let done = 0
  const failures: string[] = []
  let attempts = 0
  const maxAttempts = target * 3
  const notes = new Set<string>()

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1
    const remaining = target - done

    const result = await ctx.cdp
      .eval<{ liked: number; notes: string[] }>(likePostsScript(Math.min(remaining, 2)))
      .catch((err) => {
        failures.push(`Curtir: ${err instanceof Error ? err.message : String(err)}`)
        return { liked: 0, notes: [] as string[] }
      })

    done += Number(result?.liked) || 0
    for (const n of result?.notes ?? []) notes.add(n)

    if (!result?.liked) {
      // Posts visíveis já curtidos: rola para trazer novos.
      await ctx.cdp
        .eval('window.scrollBy({ top: 800 + Math.floor(Math.random() * 400), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1400, 2400)
    }

    await humanPause(1200, 2600)
    await sleep(300)
  }

  if (done === 0) {
    failures.push(...[...notes].slice(0, 2))
  }

  return { done, failures }
}

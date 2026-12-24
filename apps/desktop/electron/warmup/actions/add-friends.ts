import { addFriendsScript } from '../scripts'
import { FB_BASE, humanPause, type WarmupActionRunner } from '../types'

/** Envia solicitações de amizade para perfis sugeridos. */
export const addFriendsAction: WarmupActionRunner = async (ctx) => {
  const target = Math.max(1, ctx.amount)
  ctx.log(`Adicionar até ${target} amigo(s)`)

  await ctx.cdp.navigate(`${FB_BASE}/friends/suggestions`)
  await humanPause(2400, 4000)

  let done = await ctx.cdp.eval<number>(addFriendsScript(target)).catch(() => 0)

  if (!done) {
    await ctx.cdp.navigate(`${FB_BASE}/friends/`)
    await humanPause(2000, 3400)
    done = await ctx.cdp.eval<number>(addFriendsScript(target)).catch(() => 0)
  }

  await humanPause(900, 1800)
  return { done: Number(done) || 0, failures: [] }
}

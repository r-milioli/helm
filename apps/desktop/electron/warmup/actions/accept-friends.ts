import { acceptFriendRequestsScript } from '../scripts'
import { FB_BASE, humanPause, type WarmupActionRunner } from '../types'

/** Abre as solicitações pendentes e aceita até N delas. */
export const acceptFriendsAction: WarmupActionRunner = async (ctx) => {
  const target = Math.max(1, ctx.amount)
  ctx.log(`Aceitar até ${target} solicitação(ões)`)

  await ctx.cdp.navigate(`${FB_BASE}/friends/requests`)
  await humanPause(2200, 3800)

  const done = await ctx.cdp
    .eval<number>(acceptFriendRequestsScript(target))
    .catch(() => 0)

  await humanPause(800, 1600)
  return { done: Number(done) || 0, failures: [] }
}

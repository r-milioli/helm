import {
  COMMENT_BOX_SCRIPT,
  COMMENT_SUBMIT_SCRIPT,
  COMMENT_VIEW_SCRIPT,
  commentScript,
  commentTargetScript,
  commentVerifyScript,
} from '../scripts'
import {
  FB_BASE,
  ensureFacebook,
  humanPause,
  pickOne,
  shuffle,
  sleep,
  waitUntil,
  type WarmupActionRunner,
} from '../types'
import type { CdpSession } from '../cdp'

interface CommentTarget {
  ok: boolean
  x?: number
  y?: number
  label?: string
  subject?: string
  reason?: string
}

interface CommentBox {
  ok: boolean
  x?: number
  y?: number
  text?: string
  reason?: string
}

interface CommentSubmit {
  ok: boolean
  x?: number
  y?: number
  reason?: string
}

interface CommentView {
  onFeed: boolean
  url?: string
  close?: { x: number; y: number; inDialog?: boolean } | null
}

interface CommentCheck {
  ok: boolean
  stillDraft?: boolean
  recent?: boolean
  textVisible?: boolean
}

/**
 * Comenta em posts do feed usando a lista pronta de comentários.
 *
 * No Facebook a caixa "Comente…" não fica aberta no feed. É preciso clicar
 * em "Comentar no post de X", digitar, publicar e voltar ao feed — o clique
 * abre o post ou o visualizador de foto.
 */
export const commentAction: WarmupActionRunner = async (ctx) => {
  await ensureFacebook(ctx.cdp)
  await returnToFeed(ctx.cdp)

  const target = Math.max(1, ctx.amount)
  const pool = shuffle(ctx.comments.filter(Boolean))
  if (pool.length === 0) {
    return { done: 0, failures: ['Lista de comentários vazia'] }
  }

  let done = 0
  const failures: string[] = []
  const skipped: string[] = []
  let index = 0
  let attempts = 0
  const maxAttempts = target * 4

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1
    const text = pool[index % pool.length] ?? pickOne(pool)
    index += 1

    await returnToFeed(ctx.cdp)

    const point = await ctx.cdp
      .eval<CommentTarget>(commentTargetScript(skipped))
      .catch(() => ({ ok: false, reason: 'erro ao achar o botão de comentar' }) as CommentTarget)

    if (!point?.ok || typeof point.x !== 'number' || typeof point.y !== 'number') {
      if (point?.reason && !failures.includes(point.reason)) failures.push(point.reason)
      await ctx.cdp
        .eval('window.scrollBy({ top: 700 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1200, 2200)
      continue
    }

    if (point.subject) skipped.push(point.subject)

    await ctx.cdp.hoverAt(point.x, point.y)
    await humanPause(200, 450)
    await ctx.cdp.clickAt(point.x, point.y)

    const boxReady = await waitUntil(async () => {
      const box = await ctx.cdp.eval<CommentBox>(COMMENT_BOX_SCRIPT).catch(() => ({ ok: false }))
      return Boolean(box?.ok)
    }, 7000, 400)

    const box = await ctx.cdp
      .eval<CommentBox>(COMMENT_BOX_SCRIPT)
      .catch(() => ({ ok: false, reason: 'sem caixa de comentário' }) as CommentBox)

    if (!boxReady || !box?.ok || typeof box.x !== 'number' || typeof box.y !== 'number') {
      if (!failures.includes('sem caixa de comentário')) failures.push('sem caixa de comentário')
      await returnToFeed(ctx.cdp)
      await humanPause(800, 1400)
      continue
    }

    await ctx.cdp.clickAt(box.x, box.y)
    await humanPause(250, 500)
    await ctx.cdp.insertText(text).catch(() => undefined)
    await humanPause(500, 900)

    let typed = await ctx.cdp
      .eval<CommentBox>(COMMENT_BOX_SCRIPT)
      .catch(() => ({ ok: false }) as CommentBox)

    if (!typed?.text || !typed.text.includes(text)) {
      const fallback = await ctx.cdp
        .eval<{ ok: boolean; reason?: string }>(commentScript(text))
        .catch(() => ({ ok: false, reason: 'erro ao digitar' }))
      if (!fallback?.ok) {
        const reason = fallback?.reason ?? 'erro ao digitar'
        if (!failures.includes(reason)) failures.push(reason)
        await returnToFeed(ctx.cdp)
        continue
      }
    }

    await humanPause(700, 1300)

    const submitReady = await waitUntil(async () => {
      const submit = await ctx.cdp.eval<CommentSubmit>(COMMENT_SUBMIT_SCRIPT).catch(() => ({ ok: false }))
      return Boolean(submit?.ok)
    }, 4000, 300)

    const submit = await ctx.cdp
      .eval<CommentSubmit>(COMMENT_SUBMIT_SCRIPT)
      .catch(() => ({ ok: false }) as CommentSubmit)

    if (submitReady && submit?.ok && typeof submit.x === 'number' && typeof submit.y === 'number') {
      await ctx.cdp.hoverAt(submit.x, submit.y)
      await humanPause(150, 320)
      await ctx.cdp.clickAt(submit.x, submit.y)
    } else {
      await ctx.cdp.pressEnter().catch(() => undefined)
    }

    const posted = await waitUntil(async () => {
      const check = await ctx.cdp
        .eval<CommentCheck>(commentVerifyScript(text))
        .catch(() => ({ ok: false }))
      return Boolean(check?.ok)
    }, 6000, 400)

    if (posted) {
      done += 1
    } else if (!failures.includes('comentário não confirmado')) {
      failures.push('comentário não confirmado')
    }

    await humanPause(900, 1600)
    await returnToFeed(ctx.cdp)
    await ctx.cdp
      .eval('window.scrollBy({ top: 700 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
      .catch(() => false)
    await humanPause(1000, 2000)
  }

  await returnToFeed(ctx.cdp)
  return { done, failures }
}

/** Fecha o post/foto aberto pelo comentário e volta ao feed. */
async function returnToFeed(cdp: CdpSession): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const view = await cdp.eval<CommentView>(COMMENT_VIEW_SCRIPT).catch(() => null)
    if (!view || view.onFeed) return

    if (view.close && typeof view.close.x === 'number' && typeof view.close.y === 'number') {
      await cdp.clickAt(view.close.x, view.close.y)
      await sleep(900)
      continue
    }
    break
  }

  const view = await cdp.eval<CommentView>(COMMENT_VIEW_SCRIPT).catch(() => null)
  if (view?.onFeed) return

  await cdp.navigate(`${FB_BASE}/`).catch(() => undefined)
  await humanPause(1400, 2400)
}

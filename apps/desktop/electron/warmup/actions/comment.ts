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
 * Rola o feed entre um comentário e outro.
 *
 * A ação não comenta posts em sequência: depois de cada comentário ela lê o
 * feed por um trecho variável, às vezes volta um pouco, e só então procura
 * outro post. É isso que evita o padrão "primeiro, segundo, terceiro...".
 */
async function readFeedBetweenComments(cdp: CdpSession, isAborted: () => boolean): Promise<void> {
  const steps = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < steps && !isAborted(); i += 1) {
    // De vez em quando volta um pouco, como quem relê algo.
    const up = Math.random() < 0.18
    const distance = up
      ? 200 + Math.floor(Math.random() * 400)
      : 260 + Math.floor(Math.random() * 620)
    await cdp
      .eval(
        `window.scrollBy({ top: ${up ? '-' : ''}${distance}, behavior: 'smooth' }); true`,
      )
      .catch(() => false)
    await humanPause(900, 2100)
  }
}

/**
 * Comenta em posts do feed usando a lista pronta de comentários.
 *
 * No Facebook a caixa "Comente…" não fica aberta no feed. É preciso clicar
 * em "Comentar no post de X", digitar, publicar e voltar ao feed — o clique
 * abre o post ou o visualizador de foto.
 *
 * A escolha do post é sorteada entre os que estão por perto, e entre um
 * comentário e outro o perfil lê o feed, em vez de comentar posts seguidos.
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
  // Posts já comentados nesta sessão: a ação roda uma interação por vez, então
  // a memória precisa vir da sessão, não de uma variável local.
  const seen = ctx.seen ?? new Set<string>()
  const skipped = Array.from(seen)
    .filter((key) => key.startsWith('comment:'))
    .map((key) => key.slice('comment:'.length))
  let index = 0
  let attempts = 0
  const maxAttempts = target * 5
  let scrollsWithoutTarget = 0

  // Já comentou neste perfil nesta sessão? Então lê o feed antes de escolher
  // o próximo post — é isso que impede comentários em posts seguidos quando a
  // sessão chama a ação várias vezes, uma interação por vez.
  if (skipped.length > 0 && !ctx.isAborted()) {
    await returnToFeed(ctx.cdp)
    await readFeedBetweenComments(ctx.cdp, ctx.isAborted)
  }

  while (done < target && attempts < maxAttempts && !ctx.isAborted()) {
    attempts += 1
    const text = pool[index % pool.length] ?? pickOne(pool)
    index += 1

    await returnToFeed(ctx.cdp)

    const point = await ctx.cdp
      .eval<CommentTarget>(commentTargetScript(skipped))
      .catch(() => ({ ok: false, reason: 'erro ao achar o botão de comentar' }) as CommentTarget)

    if (!point?.ok || typeof point.x !== 'number' || typeof point.y !== 'number') {
      const reason = point?.reason
      if (reason && reason !== 'sem post por perto' && reason !== 'sem botão de comentar') {
        if (!failures.includes(reason)) failures.push(reason)
      }

      // Sem post por perto: lê o feed e procura de novo.
      scrollsWithoutTarget += 1
      if (scrollsWithoutTarget >= 4) {
        // Muitas tentativas no mesmo ponto: volta ao topo e recomeça a leitura.
        scrollsWithoutTarget = 0
        await ctx.cdp.eval('window.scrollTo({ top: 0, behavior: "smooth" }); true').catch(() => false)
        await humanPause(1200, 2400)
      } else {
        await readFeedBetweenComments(ctx.cdp, ctx.isAborted)
      }
      continue
    }

    scrollsWithoutTarget = 0
    if (point.subject) {
      skipped.push(point.subject)
      seen.add(`comment:${point.subject}`)
    }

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

    const typed = await ctx.cdp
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
      if (point.subject) ctx.log(`Comentário publicado no post de ${point.subject}`)
    } else if (!failures.includes('comentário não confirmado')) {
      failures.push('comentário não confirmado')
    }

    await humanPause(900, 1600)
    await returnToFeed(ctx.cdp)

    // Entre um comentário e outro, lê o feed: nunca comenta posts seguidos.
    if (done < target) {
      await readFeedBetweenComments(ctx.cdp, ctx.isAborted)
    }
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

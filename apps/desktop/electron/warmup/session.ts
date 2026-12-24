/**
 * Sessão de aquecimento com ações intercaladas ao scroll.
 *
 * O comportamento antigo executava cada ação como um bloco isolado: rolava
 * tudo, voltava ao topo, curtia tudo em sequência, voltava ao topo de novo.
 * Isso lê como robô.
 *
 * Aqui a sessão funciona como uma leitura humana do feed:
 * - rola em trechos curtos;
 * - entre um trecho e outro, curte, reage ou comenta um post, se essas ações
 *   estiverem ligadas;
 * - em alguns momentos, abre stories, visita um perfil ou segue páginas e
 *   volta ao feed;
 * - o scroll e as interações terminam juntos, sem "rebobinar" a página.
 */

import { WARMUP_ACTION_DEFS, type WarmupActionConfig, type WarmupActionsMap } from '../db/index'
import type { CdpSession } from './cdp'
import { WARMUP_ACTION_RUNNERS } from './actions/index'
import { scrollFeedScript } from './scripts'
import { humanPause, pickOne, randInt, shuffle, sleep, type WarmupActionContext } from './types'

/** Ações que acontecem dentro do feed e podem ser intercaladas com o scroll. */
const FEED_ACTIONS = new Set(['like', 'react', 'comment', 'share'])

/** Ações que navegam para outra página e rodam como bloco curto. */
const BLOCK_ACTIONS = new Set([
  'stories',
  'visit',
  'accept_friends',
  'follow_pages',
  'marketplace',
  'add_friends',
])

export interface SessionInput {
  cdp: CdpSession
  actions: WarmupActionsMap
  isAborted: () => boolean
  comments: string[]
  log: (message: string) => void
}

export interface SessionResult {
  actionsDone: string[]
  failures: string[]
}

interface Unit {
  key: string
  label: string
  config: WarmupActionConfig
  remaining: number
  total: number
  done: number
}

function enabledDefs(actions: WarmupActionsMap) {
  return WARMUP_ACTION_DEFS.filter((def) => actions[def.key]?.enabled)
}

/**
 * Duração da sessão quando o scroll está desligado mas há ações de feed:
 * tempo suficiente para executar as interações sem parecer apressado.
 */
function fallbackDuration(units: Unit[]): number {
  const totalUnits = units.reduce((sum, u) => sum + u.total, 0)
  return Math.max(45, Math.min(240, totalUnits * 14))
}

export async function runWarmupSession(input: SessionInput): Promise<SessionResult> {
  const { cdp, actions, isAborted, comments, log } = input
  const failures: string[] = []
  const summary: string[] = []

  // Alvos já usados nesta sessão. A sessão executa uma interação por vez e
  // passa a lista adiante para as ações não repetirem o mesmo post.
  const seen = new Set<string>()

  const defs = enabledDefs(actions)
  if (defs.length === 0) {
    return { actionsDone: [], failures: ['Nenhuma ação ligada nesta campanha'] }
  }

  const scrollConfig = actions.scroll
  const scrollEnabled = Boolean(scrollConfig?.enabled)

  // Unidades de ação de feed: cada unidade é um post curtido, uma reação etc.
  const units: Unit[] = defs
    .filter((def) => FEED_ACTIONS.has(def.key))
    .map((def) => {
      const config = actions[def.key]
      const total = randInt(config.min, config.max)
      return {
        key: def.key,
        label: def.label,
        config,
        remaining: total,
        total,
        done: 0,
      }
    })

  // Ações que navegam: rodam uma vez cada, em ordem sorteada.
  const blocks = shuffle(defs.filter((def) => BLOCK_ACTIONS.has(def.key)))

  const scrollBudget = scrollEnabled
    ? Math.max(5, randInt(scrollConfig.min, scrollConfig.max))
    : fallbackDuration(units)

  let scrollUsed = 0
  let loops = 0
  const maxLoops = 120

  async function scrollChunk(seconds: number) {
    const chunk = Math.max(3, Math.round(seconds))
    await cdp.eval(scrollFeedScript(chunk), (chunk + 25) * 1000).catch(() => 0)
    scrollUsed += chunk
  }

  async function runUnit(unit: Unit) {
    const runner = WARMUP_ACTION_RUNNERS[unit.key]
    if (!runner) return
    const ctx: WarmupActionContext = {
      cdp,
      amount: 1,
      isAborted,
      log,
      comments,
      seen,
    }
    try {
      const result = await runner(ctx)
      if (result.done > 0) {
        unit.done += 1
        unit.remaining -= 1
      } else {
        // Sem progresso: evita travar a sessão tentando o mesmo post.
        unit.remaining -= 1
        const reason = result.failures[0]
        if (reason) failures.push(`${unit.label}: ${reason}`)
      }
    } catch (err) {
      unit.remaining -= 1
      if (!isAborted()) {
        failures.push(`${unit.label}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  async function runBlock(def: (typeof WARMUP_ACTION_DEFS)[number]) {
    const runner = WARMUP_ACTION_RUNNERS[def.key]
    if (!runner) return
    const config = actions[def.key]
    const amount = randInt(config.min, config.max)
    const ctx: WarmupActionContext = { cdp, amount, isAborted, log, comments, seen }
    try {
      const result = await runner(ctx)
      if (result.done > 0) {
        summary.push(`${def.label}: ${result.done}`)
      } else {
        const reason = result.failures[0] ?? 'nada concluído'
        failures.push(`${def.label}: ${reason}`)
      }
      failures.push(...result.failures.slice(1))
    } catch (err) {
      if (!isAborted()) {
        failures.push(`${def.label}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }

  // Laço principal: rolar, interagir, seguir rolando.
  while (!isAborted() && loops < maxLoops) {
    loops += 1
    const pending = units.filter((u) => u.remaining > 0)
    const scrollLeft = Math.max(0, scrollBudget - scrollUsed)

    if (scrollLeft <= 0 && pending.length === 0) break

    // 1. Trecho de scroll.
    if (scrollLeft > 0) {
      await scrollChunk(Math.min(randInt(6, 14), scrollLeft))
    } else if (pending.length > 0) {
      // Sem orçamento de scroll mas ainda há interações: rola só para
      // carregar posts novos, sem contabilizar como leitura.
      await cdp
        .eval('window.scrollBy({ top: 700 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
        .catch(() => false)
      await humanPause(1000, 2000)
    }

    if (isAborted()) break

    // 2. Interações no feed, como quem para para curtir ou reagir.
    const interactions = randInt(0, 2)
    for (let i = 0; i < interactions && !isAborted(); i += 1) {
      const available = units.filter((u) => u.remaining > 0)
      if (available.length === 0) break
      await runUnit(pickOne(available))
      await humanPause(900, 2200)
    }

    // 3. De vez em quando, uma ação de navegação e volta ao feed.
    if (blocks.length > 0 && Math.random() < 0.22 && !isAborted()) {
      const def = blocks.shift()
      if (def) {
        await runBlock(def)
        await humanPause(1200, 2400)
      }
    }

    await sleep(randInt(500, 1400))
  }

  // Drena o que sobrou das interações, ainda rolando entre elas.
  let drainLoops = 0
  while (!isAborted() && units.some((u) => u.remaining > 0) && drainLoops < 40) {
    drainLoops += 1
    const available = units.filter((u) => u.remaining > 0)
    await runUnit(pickOne(available))
    await humanPause(900, 2000)
    await cdp
      .eval('window.scrollBy({ top: 600 + Math.floor(Math.random() * 500), behavior: "smooth" }); true')
      .catch(() => false)
    await humanPause(900, 1800)
  }

  // Blocos que não couberam na sessão.
  while (!isAborted() && blocks.length > 0) {
    const def = blocks.shift()
    if (def) await runBlock(def)
  }

  // Resumo no formato da lista de conclusões.
  if (scrollEnabled) {
    summary.unshift(`Scroll no feed (${scrollUsed}s)`)
  }
  for (const unit of units) {
    if (unit.done > 0) {
      summary.push(`${unit.label}: ${unit.done} de ${unit.total}`)
    } else if (unit.total > 0) {
      failures.push(`${unit.label}: nada concluído`)
    }
  }

  return { actionsDone: summary, failures }
}

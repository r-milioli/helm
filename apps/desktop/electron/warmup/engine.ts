/**
 * Motor de aquecimento.
 *
 * Regras centrais:
 * - uma fila por vez no aplicativo inteiro;
 * - cada perfil abre o navegador do ixBrowser, roda as ações ligadas e fecha;
 * - falha em um perfil gera alerta e a fila segue;
 * - pausa/cancelamento/exclusão interrompem a fila imediatamente.
 */

import {
  addWarmupResult,
  updateWarmupResult,
  bumpWarmupForProfile,
  createWarmupRun,
  defaultWarmupActions,
  deleteWarmupCampaign,
  getWarmupCampaign,
  getWarmupComments,
  listWarmupCampaigns,
  listWarmupResults,
  listWarmupRuns,
  updateWarmupCampaign,
  updateWarmupRun,
  upsertWarmupCampaign,
  WARMUP_ACTION_DEFS,
  type WarmupActionConfig,
  type WarmupActionsMap,
  type WarmupCampaignRow,
  type WarmupResultRow,
  type WarmupRunRow,
} from '../db/index'
import { ixClient } from '../ixbrowser/client'
import { connectToProfileBrowser, type CdpSession } from './cdp'
import { runWarmupSession } from './session'
import { listProfilesByTag, type IxProfileSummary } from './profiles'
import { sleep } from './types'

interface RunControl {
  campaignId: string
  runId: string
  paused: boolean
  cancelled: boolean
  deleted: boolean
  cdp: CdpSession | null
  currentProfileId: string
}

let active: RunControl | null = null
let currentRun: WarmupRunRow | null = null
let lastError = ''

const engineState = {
  busy: false,
}

export function isWarmupBusy(): boolean {
  return engineState.busy
}

export function getWarmupEngineState() {
  return {
    busy: engineState.busy,
    lastError,
    run: currentRun,
    campaign: currentRun ? getWarmupCampaign(currentRun.campaign_id) : null,
    results: currentRun ? listWarmupResults(currentRun.campaign_id, 100) : listWarmupResults(undefined, 100),
  }
}

function notify() {
  /* A interface acompanha por polling em warmup:getState. */
}

function enabledActions(actions: WarmupActionsMap): Array<{ key: string; config: WarmupActionConfig }> {
  const list: Array<{ key: string; config: WarmupActionConfig }> = []
  for (const def of WARMUP_ACTION_DEFS) {
    const config = actions[def.key]
    if (config?.enabled) list.push({ key: def.key, config })
  }
  return list
}

async function openProfileBrowser(profileId: string): Promise<CdpSession> {
  const opened = await ixClient.openProfile({ profile_id: Number(profileId) || profileId })
  if (!opened.ok) {
    throw new Error(opened.error?.message || 'Falha ao abrir o perfil no ixBrowser')
  }
  const data = opened.data as any
  const address =
    data?.debugging_address || data?.debuggingAddress || data?.ws?.debugger_address || ''
  if (!address) {
    throw new Error('O ixBrowser não devolveu o debugging_address do perfil')
  }
  return connectToProfileBrowser(String(address))
}

async function closeProfileBrowser(profileId: string): Promise<boolean> {
  const numericId = Number(profileId) || profileId

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await ixClient.closeProfile({ profile_id: numericId })
      if (!res.ok) {
        // O ixBrowser às vezes responde "already closed"; segue para conferir.
        console.warn(`closeProfile tentativa ${attempt}:`, res.error?.message)
      }
    } catch (err) {
      console.warn(`closeProfile tentativa ${attempt} falhou:`, err)
    }

    // Confere de fato na lista de perfis abertos.
    await sleep(1200)
    const opened = await ixClient.getOpenedProfile({})
    if (opened.ok) {
      const list = Array.isArray(opened.data)
        ? opened.data
        : ((opened.data as any)?.data ?? [])
      const stillOpen = Array.isArray(list)
        ? list.some((row: any) => String(row?.profile_id ?? row?.id ?? '') === String(profileId))
        : false
      if (!stillOpen) return true
    } else {
      // Sem confirmação, considera fechado após a chamada aceita.
      return true
    }

    await sleep(1500 * attempt)
  }

  return false
}

async function runProfile(
  campaign: WarmupCampaignRow,
  profile: IxProfileSummary,
  control: RunControl,
  comments: string[],
): Promise<WarmupResultRow> {
  const startedAt = new Date().toISOString()
  const startedMs = Date.now()
  const actionsDone: string[] = []
  const failures: string[] = []
  let cdp: CdpSession | null = null
  let status: WarmupResultRow['status'] = 'sucesso'

  control.currentProfileId = profile.profile_id
  if (currentRun) {
    currentRun = updateWarmupRun(currentRun.id, {
      current_profile_id: profile.profile_id,
      current_profile_name: profile.profile_name,
    })
    notify()
  }

  try {
    cdp = await openProfileBrowser(profile.profile_id)
    control.cdp = cdp

    const selected = enabledActions(campaign.actions)
    if (selected.length === 0) {
      throw new Error('Nenhuma ação ligada nesta campanha')
    }

    // A sessão intercala scroll e interações, como uma leitura humana,
    // em vez de executar cada ação como um bloco isolado.
    const session = await runWarmupSession({
      cdp,
      actions: campaign.actions,
      isAborted: () => control.paused || control.cancelled || control.deleted,
      comments,
      log: (message) => {
        actionsDone.push(message)
        notify()
      },
    })

    actionsDone.push(...session.actionsDone)
    failures.push(...session.failures)
  } catch (err) {
    status = 'falha'
    failures.push(err instanceof Error ? err.message : String(err))
  } finally {
    try {
      cdp?.close()
    } catch {
      /* ignora */
    }
    // Desconecta o CDP antes de pedir o fechamento: o ixBrowser não encerra
    // o navegador enquanto houver sessão de depuração ativa.
    await sleep(600)
    const closed = await closeProfileBrowser(profile.profile_id)
    if (!closed) {
      failures.push('Não foi possível fechar o navegador do perfil')
    }
    control.cdp = null
    control.currentProfileId = ''
  }

  if ((control.paused || control.cancelled || control.deleted) && status === 'sucesso') {
    status = 'interrompido'
  }
  if (status === 'sucesso' && failures.length > 0 && actionsDone.length === 0) {
    status = 'falha'
  }

  const finishedAt = new Date().toISOString()

  // Grava o resultado primeiro: a contabilização usa o histórico,
  // então o dia de hoje precisa já estar registrado.
  const result = addWarmupResult({
    campaign_id: campaign.id,
    campaign_name: campaign.name,
    run_id: control.runId,
    profile_id: profile.profile_id,
    profile_name: profile.profile_name,
    status,
    actions_done: actionsDone,
    failures,
    started_at: startedAt,
    finished_at: finishedAt,
    duration_ms: Date.now() - startedMs,
  })

  if (status === 'sucesso') {
    const credit = bumpWarmupForProfile(profile.profile_id)
    let creditNote = ''
    let creditFailed = ''
    if (!credit) {
      creditFailed =
        'Aquecimento concluído, mas nenhuma conta está vinculada a este perfil do ixBrowser — o dia não foi contabilizado.'
    } else if (credit.credited) {
      creditNote = `Dia contabilizado: ${credit.account.username} agora está em ${credit.daysAfter}/${credit.account.warmup_target} dias de aquecimento.`
    } else if (credit.account.warmup_days >= credit.account.warmup_target) {
      creditNote = `Meta de aquecimento já atingida (${credit.account.warmup_days}/${credit.account.warmup_target}).`
    } else {
      creditNote = `Este perfil já contou o dia de hoje (${credit.account.warmup_days}/${credit.account.warmup_target}).`
    }
    if (creditNote || creditFailed) {
      updateWarmupResult(result.id, {
        actions_done: creditNote ? [...actionsDone, creditNote] : actionsDone,
        failures: creditFailed ? [...failures, creditFailed] : failures,
      })
    }
  }

  return result
}

function resolveNextRun(campaign: WarmupCampaignRow, from = new Date()): string {
  const kind = campaign.schedule_kind
  if (kind === 'immediate' || kind === 'once') return ''

  const allowed = campaign.weekdays

  if (kind === 'interval') {
    const minutes = Math.max(1, campaign.interval_minutes || 60)
    const next = new Date(from.getTime() + minutes * 60_000)
    if (allowed.length === 0) return next.toISOString()
    for (let i = 0; i < 8; i += 1) {
      const candidate = new Date(next.getTime() + i * 24 * 60 * 60_000)
      if (allowed.includes(candidate.getDay())) return candidate.toISOString()
    }
    return next.toISOString()
  }

  // daily
  const base = campaign.scheduled_at ? new Date(campaign.scheduled_at) : from
  const hour = base.getHours()
  const minute = base.getMinutes()
  const next = new Date(from.getTime())
  next.setDate(next.getDate() + 1)
  next.setHours(hour, minute, 0, 0)
  if (allowed.length === 0) return next.toISOString()
  for (let i = 0; i < 8; i += 1) {
    if (allowed.includes(next.getDay())) return next.toISOString()
    next.setDate(next.getDate() + 1)
  }
  return next.toISOString()
}

function withinEndDate(campaign: WarmupCampaignRow): boolean {
  if (!campaign.end_date) return true
  const end = new Date(campaign.end_date)
  if (Number.isNaN(end.getTime())) return true
  // Fim do dia escolhido.
  end.setHours(23, 59, 59, 999)
  return Date.now() <= end.getTime()
}

/** Monta a fila de perfis da campanha, pulando os já concluídos com sucesso. */
async function buildQueue(campaign: WarmupCampaignRow): Promise<IxProfileSummary[]> {
  let profiles: IxProfileSummary[]

  if (campaign.target_type === 'profile') {
    if (!campaign.target_profile_id) throw new Error('Nenhum perfil selecionado')
    profiles = [
      {
        profile_id: campaign.target_profile_id,
        profile_name: campaign.target_profile_name || campaign.target_profile_id,
      },
    ]
  } else {
    if (!campaign.target_tag_id) throw new Error('Nenhuma tag selecionada')
    profiles = await listProfilesByTag(campaign.target_tag_id, campaign.target_tag_name)
    if (profiles.length === 0) {
      throw new Error('Nenhum perfil encontrado nessa tag do ixBrowser')
    }
  }

  // Em campanhas de disparo único, pula quem já concluiu com sucesso.
  // Nas recorrentes (diária/intervalo) a tag inteira é aquecida a cada rodada.
  const skipDone =
    campaign.schedule_kind === 'immediate' || campaign.schedule_kind === 'once'
  if (!skipDone) return profiles

  const done = new Set(
    listWarmupResults(campaign.id, 2000)
      .filter((r) => r.status === 'sucesso')
      .map((r) => r.profile_id),
  )

  // Perfil interrompido por pausa volta para a fila.
  if (campaign.interrupted_profile_id) {
    done.delete(campaign.interrupted_profile_id)
  }

  return profiles.filter((p) => !done.has(p.profile_id))
}

/** Executa a campanha inteira, um perfil por vez. */
async function processCampaign(campaignId: string): Promise<void> {
  const campaign = getWarmupCampaign(campaignId)
  if (!campaign) return

  const run = createWarmupRun({
    campaign_id: campaign.id,
    campaign_name: campaign.name,
    status: 'em_execucao',
  })
  currentRun = run

  const control: RunControl = {
    campaignId: campaign.id,
    runId: run.id,
    paused: false,
    cancelled: false,
    deleted: false,
    cdp: null,
    currentProfileId: '',
  }
  active = control
  engineState.busy = true

  updateWarmupCampaign(campaign.id, {
    status: 'em_execucao',
    last_run_at: new Date().toISOString(),
    interrupted_profile_id: '',
  })

  const comments = getWarmupComments()

  try {
    const queue = await buildQueue(campaign)
    currentRun = updateWarmupRun(run.id, { total: queue.length })
    updateWarmupCampaign(campaign.id, { progress_total: queue.length, progress_done: 0 })
    notify()

    let done = 0
    let interruptedProfile = ''

    for (const profile of queue) {
      if (control.paused || control.cancelled || control.deleted) break
      const result = await runProfile(campaign, profile, control, comments)
      if (result.status === 'interrompido') {
        interruptedProfile = profile.profile_id
        break
      }
      done += 1
      currentRun = currentRun ? updateWarmupRun(currentRun.id, { done }) : null
      updateWarmupCampaign(campaign.id, { progress_done: done })
      notify()
    }

    const latest = getWarmupCampaign(campaign.id)
    if (!latest) return

    if (control.deleted) {
      currentRun = updateWarmupRun(run.id, { status: 'cancelada', finished_at: new Date().toISOString() })
      return
    }

    if (control.cancelled) {
      updateWarmupCampaign(campaign.id, {
        status: 'cancelada',
        next_run_at: '',
        interrupted_profile_id: '',
      })
      currentRun = updateWarmupRun(run.id, {
        status: 'cancelada',
        finished_at: new Date().toISOString(),
      })
      return
    }

    if (control.paused) {
      updateWarmupCampaign(campaign.id, {
        status: 'pausada',
        next_run_at: '',
        interrupted_profile_id: interruptedProfile,
      })
      currentRun = updateWarmupRun(run.id, {
        status: 'pausada',
        finished_at: new Date().toISOString(),
      })
      return
    }

    // Concluiu a fila.
    const kind = latest.schedule_kind
    const finished = updateWarmupRun(run.id, {
      status: 'concluida',
      finished_at: new Date().toISOString(),
    })
    currentRun = finished

    if (kind === 'immediate' || kind === 'once') {
      updateWarmupCampaign(campaign.id, {
        status: 'concluida',
        next_run_at: '',
        interrupted_profile_id: '',
        progress_done: latest.progress_total,
      })
      return
    }

    if (!withinEndDate(latest)) {
      updateWarmupCampaign(campaign.id, {
        status: 'concluida',
        next_run_at: '',
        interrupted_profile_id: '',
      })
      return
    }

    // Campanha recorrente: rearma para o próximo disparo.
    updateWarmupCampaign(campaign.id, {
      status: 'agendada',
      next_run_at: resolveNextRun(latest),
      interrupted_profile_id: '',
      progress_done: 0,
      progress_total: 0,
    })
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err)
    updateWarmupCampaign(campaign.id, {
      status: 'concluida',
      next_run_at: '',
      interrupted_profile_id: '',
    })
    currentRun = updateWarmupRun(run.id, {
      status: 'falha',
      finished_at: new Date().toISOString(),
    })
  } finally {
    active = null
    engineState.busy = false
    notify()
  }
}

let starting = false

/** Inicia a campanha se não houver outra fila rodando. */
export async function startCampaignNow(campaignId: string): Promise<{ ok: boolean; message: string }> {
  if (engineState.busy || starting) {
    return { ok: false, message: 'Já existe uma sessão de aquecimento em andamento.' }
  }
  starting = true
  try {
    const campaign = getWarmupCampaign(campaignId)
    if (!campaign) return { ok: false, message: 'Campanha não encontrada' }
    lastError = ''
    void processCampaign(campaignId)
    return { ok: true, message: 'Aquecimento iniciado' }
  } finally {
    starting = false
  }
}

/** Cria a campanha e dispara conforme o tipo. */
export async function createCampaignAndRun(
  input: Partial<WarmupCampaignRow>,
): Promise<{ ok: boolean; message: string; campaign?: WarmupCampaignRow }> {
  const actions = input.actions ?? defaultWarmupActions()
  const kind = input.schedule_kind ?? 'immediate'

  const row = upsertWarmupCampaign({
    ...input,
    actions,
    schedule_kind: kind,
    status: 'agendada',
    next_run_at: kind === 'immediate' ? new Date().toISOString() : input.scheduled_at ?? '',
  })

  if (kind === 'immediate') {
    const started = await startCampaignNow(row.id)
    if (!started.ok) {
      // Já existe fila rodando: a campanha fica agendada e o agendador
      // a coloca na sequência assim que a fila atual terminar.
      return {
        ok: true,
        message: 'Já existe uma sessão em andamento. A campanha entrou na fila.',
        campaign: row,
      }
    }
  }

  return { ok: true, message: 'Campanha criada', campaign: row }
}

export function pauseCampaign(campaignId: string): { ok: boolean; message: string } {
  if (active && active.campaignId === campaignId) {
    active.paused = true
    // Derruba a conexão com o navegador na hora: a ação em curso falha,
    // o perfil atual entra como interrompido e a fila para.
    try {
      active.cdp?.close()
    } catch {
      /* ignora */
    }
    return { ok: true, message: 'Pausando imediatamente' }
  }
  const campaign = getWarmupCampaign(campaignId)
  if (!campaign) return { ok: false, message: 'Campanha não encontrada' }
  updateWarmupCampaign(campaignId, { status: 'pausada', next_run_at: '' })
  return { ok: true, message: 'Campanha pausada' }
}

export function resumeCampaign(campaignId: string): { ok: boolean; message: string } {
  const campaign = getWarmupCampaign(campaignId)
  if (!campaign) return { ok: false, message: 'Campanha não encontrada' }
  if (campaign.status !== 'pausada') {
    return { ok: false, message: 'Só é possível retomar uma campanha pausada' }
  }

  // Disparo único: mantém a data original se ainda estiver no futuro.
  if (campaign.schedule_kind === 'once' || campaign.schedule_kind === 'immediate') {
    const original = campaign.scheduled_at ? new Date(campaign.scheduled_at).getTime() : 0
    const next = original > Date.now() ? campaign.scheduled_at : new Date().toISOString()
    updateWarmupCampaign(campaignId, { status: 'agendada', next_run_at: next })
    return { ok: true, message: 'Campanha retomada' }
  }

  const next = resolveNextRun(campaign) || new Date().toISOString()
  updateWarmupCampaign(campaignId, { status: 'agendada', next_run_at: next })
  return { ok: true, message: 'Campanha retomada' }
}

export function cancelCampaign(campaignId: string): { ok: boolean; message: string } {
  if (active && active.campaignId === campaignId) {
    active.cancelled = true
    try {
      active.cdp?.close()
    } catch {
      /* ignora */
    }
  }
  const campaign = getWarmupCampaign(campaignId)
  if (!campaign) return { ok: false, message: 'Campanha não encontrada' }
  updateWarmupCampaign(campaignId, {
    status: 'cancelada',
    next_run_at: '',
    interrupted_profile_id: '',
  })
  return { ok: true, message: 'Campanha cancelada' }
}

export function deleteCampaign(campaignId: string): { ok: boolean; message: string } {
  if (active && active.campaignId === campaignId) {
    active.deleted = true
    try {
      active.cdp?.close()
    } catch {
      /* ignora */
    }
  }
  deleteWarmupCampaign(campaignId)
  return { ok: true, message: 'Campanha excluída' }
}

/** Tick do agendador: dispara campanhas vencidas, uma de cada vez. */
async function schedulerTick() {
  if (engineState.busy || active) return
  const now = Date.now()
  const campaigns = listWarmupCampaigns()

  for (const campaign of campaigns) {
    if (campaign.status !== 'agendada') continue
    if (!campaign.next_run_at) continue
    const due = new Date(campaign.next_run_at)
    if (Number.isNaN(due.getTime())) continue
    if (due.getTime() > now) continue
    if (!withinEndDate(campaign)) {
      updateWarmupCampaign(campaign.id, { status: 'concluida', next_run_at: '' })
      continue
    }
    const allowed = campaign.weekdays
    if (allowed.length > 0 && !allowed.includes(new Date().getDay())) {
      updateWarmupCampaign(campaign.id, {
        status: 'agendada',
        next_run_at: resolveNextRun(campaign, new Date(now + 60_000)),
      })
      continue
    }
    await processCampaign(campaign.id)
    return
  }
}

let schedulerTimer: NodeJS.Timeout | null = null

export function startWarmupScheduler() {
  if (schedulerTimer) return
  schedulerTimer = setInterval(() => {
    schedulerTick().catch(() => {
      /* silencioso: tenta no próximo tick */
    })
  }, 20_000)
  // Primeiro tick logo após abrir.
  setTimeout(() => {
    schedulerTick().catch(() => undefined)
  }, 3_000)
}

export function stopWarmupScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer)
    schedulerTimer = null
  }
}

export function listRunsFor(campaignId?: string) {
  return listWarmupRuns(campaignId)
}

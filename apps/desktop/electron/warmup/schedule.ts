/**
 * Cálculo de disparos do agendador de aquecimento.
 *
 * Todas as comparações usam Date local: o horário escolhido pelo usuário
 * é interpretado no fuso da máquina, e o ISO gravado no banco é só o
 * instante absoluto correspondente.
 */

import type { WarmupCampaignRow, WarmupScheduleKind } from '../db/index'

export interface ScheduleInput {
  schedule_kind?: WarmupScheduleKind
  scheduled_at?: string
  weekdays?: number[]
  interval_minutes?: number
  end_date?: string
  last_run_at?: string
}

const DAY_MS = 24 * 60 * 60_000

export function parseInstant(iso: string | undefined | null): Date | null {
  if (!iso) return null
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

function weekdayAllowed(date: Date, weekdays: number[]): boolean {
  return weekdays.length === 0 || weekdays.includes(date.getDay())
}

/** Avança para o próximo dia permitido, preservando hora e minuto. */
function snapToAllowedWeekday(date: Date, weekdays: number[]): Date {
  const next = new Date(date.getTime())
  if (weekdayAllowed(next, weekdays)) return next
  for (let i = 1; i <= 8; i += 1) {
    next.setDate(next.getDate() + 1)
    if (weekdayAllowed(next, weekdays)) return next
  }
  return next
}

function atClock(base: Date, hour: number, minute: number): Date {
  const next = new Date(base.getTime())
  next.setHours(hour, minute, 0, 0)
  return next
}

/**
 * Próximo horário diário estritamente depois de `from`.
 * Se hoje ainda não passou da hora e o dia é permitido, devolve hoje.
 */
export function nextDailySlot(
  hour: number,
  minute: number,
  weekdays: number[],
  from: Date,
): Date {
  const today = atClock(from, hour, minute)
  let candidate = today.getTime() > from.getTime() ? today : atClock(
    new Date(from.getTime() + DAY_MS),
    hour,
    minute,
  )
  for (let i = 0; i < 8; i += 1) {
    if (weekdayAllowed(candidate, weekdays)) return candidate
    candidate = atClock(new Date(candidate.getTime() + DAY_MS), hour, minute)
  }
  return candidate
}

/** Primeiro disparo de uma campanha recém-criada. */
export function computeFirstRunAt(input: ScheduleInput, now = new Date()): string {
  const kind = input.schedule_kind ?? 'immediate'
  if (kind === 'immediate') return now.toISOString()

  const scheduled = parseInstant(input.scheduled_at)
  if (!scheduled) return ''

  const weekdays = Array.isArray(input.weekdays) ? input.weekdays : []

  if (kind === 'once') return scheduled.toISOString()

  if (kind === 'daily') {
    const first = weekdayAllowed(scheduled, weekdays)
      ? scheduled
      : snapToAllowedWeekday(scheduled, weekdays)
    return first.toISOString()
  }

  // interval: a primeira execução é no horário marcado, não no instante do clique.
  const first = weekdayAllowed(scheduled, weekdays)
    ? scheduled
    : snapToAllowedWeekday(scheduled, weekdays)
  return first.toISOString()
}

/** Próximo disparo depois de uma execução concluída. */
export function computeNextRunAfter(
  campaign: Pick<
    WarmupCampaignRow,
    'schedule_kind' | 'scheduled_at' | 'weekdays' | 'interval_minutes'
  >,
  from = new Date(),
): string {
  const kind = campaign.schedule_kind
  if (kind === 'immediate' || kind === 'once') return ''

  const weekdays = campaign.weekdays ?? []
  const scheduled = parseInstant(campaign.scheduled_at)

  if (kind === 'interval') {
    const minutes = Math.max(1, campaign.interval_minutes || 60)
    let next = new Date(from.getTime() + minutes * 60_000)
    next = snapToAllowedWeekday(next, weekdays)
    return next.toISOString()
  }

  const hour = scheduled ? scheduled.getHours() : from.getHours()
  const minute = scheduled ? scheduled.getMinutes() : from.getMinutes()
  return nextDailySlot(hour, minute, weekdays, from).toISOString()
}

export function isPastEndDate(endDate: string, now = new Date()): boolean {
  const end = parseInstant(endDate)
  if (!end) return false
  const limit = new Date(end.getTime())
  limit.setHours(23, 59, 59, 999)
  return now.getTime() > limit.getTime()
}

export function validateSchedule(input: ScheduleInput, now = new Date()): {
  ok: boolean
  message: string
} {
  const kind = input.schedule_kind ?? 'immediate'
  if (kind === 'immediate') return { ok: true, message: '' }

  const scheduled = parseInstant(input.scheduled_at)
  if (!scheduled) {
    return { ok: false, message: 'Informe uma data e hora válidas para o agendamento.' }
  }

  // Tolerância de 15s para o tempo entre o clique e a gravação.
  if (scheduled.getTime() < now.getTime() - 15_000) {
    return {
      ok: false,
      message: 'A data e a hora escolhidas já passaram. Escolha um horário futuro.',
    }
  }

  if (kind === 'interval') {
    const minutes = Math.floor(Number(input.interval_minutes) || 0)
    if (minutes < 1) {
      return { ok: false, message: 'Informe o intervalo em minutos (mínimo 1).' }
    }
  }

  if (input.end_date) {
    const end = parseInstant(input.end_date)
    if (!end) return { ok: false, message: 'Data de término inválida.' }
    const limit = new Date(end.getTime())
    limit.setHours(23, 59, 59, 999)
    if (limit.getTime() < scheduled.getTime()) {
      return {
        ok: false,
        message: 'A data de término é anterior à primeira execução.',
      }
    }
  }

  return { ok: true, message: '' }
}

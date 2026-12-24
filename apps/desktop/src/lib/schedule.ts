/** Helpers de data/hora do agendamento, no fuso local da máquina. */

export function todayInput(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

/** Próximo horário redondo, pelo menos 15 minutos à frente. */
export function defaultFutureSlot(from = new Date()): { date: string; time: string } {
  const next = new Date(from.getTime() + 15 * 60_000)
  const minutes = next.getMinutes()
  const rounded = minutes === 0 ? 0 : Math.ceil(minutes / 15) * 15
  if (rounded >= 60) {
    next.setHours(next.getHours() + 1, 0, 0, 0)
  } else {
    next.setMinutes(rounded, 0, 0)
  }
  return {
    date: todayInput(next),
    time: `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`,
  }
}

export function toIso(date: string, time: string): string {
  if (!date) return ''
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = (time || '00:00').split(':').map(Number)
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0)
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString()
}

export function formatDateTimeBr(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function isFutureIso(iso: string, slackMs = 15_000): boolean {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return false
  return t >= Date.now() - slackMs
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SearchableSelect } from '../components/ui/SearchableSelect'
import { useApp } from '../context/AppContext'
import { asList, helm, pickId, pickName } from '../lib/helm'
import {
  defaultFutureSlot,
  formatDateTimeBr,
  isFutureIso,
  todayInput,
  toIso,
} from '../lib/schedule'
import { WEEKDAY_LABELS, WEEKDAY_ORDER, type WarmupEngineState, type WarmupProfile } from '../lib/types'
import {
  actionConfig,
  defaultWarmupActions,
  enabledActionCount,
  normalizeActions,
  WARMUP_ACTIONS,
} from '../lib/warmup'

type TargetMode = 'tag' | 'profile'
type ScheduleKind = 'immediate' | 'once' | 'daily' | 'interval'

interface ScheduleForm {
  kind: ScheduleKind
  date: string
  time: string
  weekdays: number[]
  intervalMinutes: number
  endDate: string
}

const emptySchedule = (): ScheduleForm => {
  const slot = defaultFutureSlot()
  return {
    kind: 'once',
    date: slot.date,
    time: slot.time,
    weekdays: [],
    intervalMinutes: 120,
    endDate: '',
  }
}

function formatTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function WarmupPage() {
  const { toast, connection } = useApp()
  const [mode, setMode] = useState<TargetMode>('tag')
  const [tags, setTags] = useState<any[]>([])
  const [profiles, setProfiles] = useState<WarmupProfile[]>([])
  const [selectedTag, setSelectedTag] = useState('')
  const [selectedProfile, setSelectedProfile] = useState('')
  const [actions, setActions] = useState(defaultWarmupActions)
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentsText, setCommentsText] = useState('')
  const [schedule, setSchedule] = useState<ScheduleForm>(emptySchedule)
  const [engine, setEngine] = useState<WarmupEngineState | null>(null)
  const [tagProfileCount, setTagProfileCount] = useState<number | null>(null)
  const pollRef = useRef<number | null>(null)

  const loadEngine = useCallback(async () => {
    try {
      const state = await helm().warmup.getState()
      setEngine(state)
    } catch {
      /* ignora falhas de polling */
    }
  }, [])

  const loadTags = useCallback(async () => {
    if (!connection?.ok) return
    const res = await helm().api.call('getTag', {})
    if (!res.ok) {
      toast('Erro ao listar tags', res.error.message, 'error')
      return
    }
    setTags(asList(res.data))
  }, [connection?.ok, toast])

  const loadProfiles = useCallback(async () => {
    if (!connection?.ok) return
    setLoadingProfiles(true)
    try {
      const list = await helm().warmup.listProfiles()
      setProfiles(Array.isArray(list) ? list : [])
    } catch (err) {
      toast('Erro ao listar perfis', err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setLoadingProfiles(false)
    }
  }, [connection?.ok, toast])

  useEffect(() => {
    loadTags().catch(() => undefined)
    loadProfiles().catch(() => undefined)
    loadEngine().catch(() => undefined)
  }, [loadTags, loadProfiles, loadEngine])

  useEffect(() => {
    pollRef.current = window.setInterval(() => {
      loadEngine().catch(() => undefined)
    }, 2500)
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current)
    }
  }, [loadEngine])

  useEffect(() => {
    if (mode !== 'tag' || !selectedTag || !connection?.ok) {
      setTagProfileCount(null)
      return
    }
    let cancelled = false
    const tag = tags.find((t) => pickId(t) === selectedTag)
    helm()
      .warmup.listProfilesByTag(selectedTag, tag ? pickName(tag) : '')
      .then((list) => {
        if (!cancelled) setTagProfileCount(Array.isArray(list) ? list.length : 0)
      })
      .catch(() => {
        if (!cancelled) setTagProfileCount(null)
      })
    return () => {
      cancelled = true
    }
  }, [mode, selectedTag, tags, connection?.ok])

  const tagOptions = useMemo(
    () => tags.map((t) => ({ value: pickId(t), label: pickName(t) })),
    [tags],
  )

  const profileOptions = useMemo(
    () =>
      profiles.map((p) => ({
        value: p.profile_id,
        label: p.profile_name || p.profile_id,
        hint: p.profile_id,
      })),
    [profiles],
  )

  const selectedTagRow = tags.find((t) => pickId(t) === selectedTag)
  const selectedProfileRow = profiles.find((p) => p.profile_id === selectedProfile)
  const enabledCount = enabledActionCount(actions)
  const canStart = connection?.ok && enabledCount > 0 && (mode === 'tag' ? Boolean(selectedTag) : Boolean(selectedProfile))

  function toggleAction(key: string) {
    setActions((prev) => ({
      ...prev,
      [key]: { ...prev[key], enabled: !prev[key]?.enabled },
    }))
  }

  function setRange(key: string, field: 'min' | 'max', value: number) {
    setActions((prev) => {
      const current = actionConfig(prev, key)
      const min = field === 'min' ? Math.max(0, value) : current.min
      const max = field === 'max' ? Math.max(0, value) : current.max
      return {
        ...prev,
        [key]: {
          enabled: current.enabled,
          min: Math.min(min, max),
          max: Math.max(min, max),
        },
      }
    })
  }

  function buildPayload(kind: ScheduleKind, form: ScheduleForm) {
    const base = {
      name:
        mode === 'tag'
          ? `Aquecimento — ${selectedTagRow ? pickName(selectedTagRow) : selectedTag}`
          : `Aquecimento — ${selectedProfileRow?.profile_name || selectedProfile}`,
      target_type: mode,
      target_tag_id: mode === 'tag' ? selectedTag : '',
      target_tag_name: mode === 'tag' && selectedTagRow ? pickName(selectedTagRow) : '',
      target_profile_id: mode === 'profile' ? selectedProfile : '',
      target_profile_name: mode === 'profile' ? selectedProfileRow?.profile_name ?? '' : '',
      actions: normalizeActions(actions),
      schedule_kind: kind,
    }

    if (kind === 'immediate') {
      return { ...base, scheduled_at: new Date().toISOString(), weekdays: [], interval_minutes: 0, end_date: '' }
    }
    if (kind === 'once') {
      return { ...base, scheduled_at: toIso(form.date, form.time), weekdays: [], interval_minutes: 0, end_date: '' }
    }
    if (kind === 'daily') {
      return {
        ...base,
        scheduled_at: toIso(form.date, form.time),
        weekdays: form.weekdays,
        interval_minutes: 0,
        end_date: form.endDate ? toIso(form.endDate, '23:59') : '',
      }
    }
    return {
      ...base,
      scheduled_at: toIso(form.date, form.time),
      weekdays: form.weekdays,
      interval_minutes: Math.max(1, form.intervalMinutes),
      end_date: form.endDate ? toIso(form.endDate, '23:59') : '',
    }
  }

  async function startNow() {
    if (!canStart) {
      toast('Configuração incompleta', 'Escolha o alvo e pelo menos uma ação.', 'warning')
      return
    }
    const payload = buildPayload('immediate', schedule)
    const res = await helm().warmup.createCampaign(payload)
    if (!res.ok) {
      toast('Não foi possível iniciar', res.message, 'error')
      return
    }
    toast('Aquecimento iniciado', 'Acompanhe a lista de conclusões abaixo.')
    await loadEngine()
  }

  function openSchedule() {
    if (!canStart) {
      toast('Configuração incompleta', 'Escolha o alvo e pelo menos uma ação.', 'warning')
      return
    }
    setSchedule(emptySchedule())
    setScheduleOpen(true)
  }

  async function confirmSchedule() {
    const kind = schedule.kind === 'immediate' ? 'once' : schedule.kind
    if (!schedule.date || !schedule.time) {
      toast('Data e hora', 'Informe a data e a hora do agendamento.', 'warning')
      return
    }
    if (kind === 'interval' && schedule.intervalMinutes < 1) {
      toast('Intervalo inválido', 'Informe o intervalo em minutos.', 'warning')
      return
    }
    const scheduledAt = toIso(schedule.date, schedule.time)
    if (!scheduledAt || !isFutureIso(scheduledAt)) {
      toast(
        'Horário já passou',
        'Escolha uma data e hora futuras. O agendamento não dispara na hora se o horário já passou.',
        'warning',
      )
      return
    }
    if (schedule.endDate && schedule.endDate < schedule.date) {
      toast('Data de término', 'A data de término é anterior à primeira execução.', 'warning')
      return
    }
    const payload = buildPayload(kind, schedule)
    const res = await helm().warmup.createCampaign(payload)
    if (!res.ok) {
      toast('Falha ao agendar', res.message, 'error')
      return
    }
    toast('Agendamento criado', res.message || `Primeira execução: ${formatDateTimeBr(scheduledAt)}`)
    setScheduleOpen(false)
    setSchedule(emptySchedule())
    await loadEngine()
  }

  const currentRun = engine?.run ?? null
  const results = engine?.results ?? []
  const running = Boolean(engine?.busy)

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Aquecimento</div>
          <h1>Aquecer perfis</h1>
          <p>Configure e inicie uma sessão de aquecimento.</p>
        </div>
        <div className="actions">
          <button
            className="btn btn-secondary"
            onClick={async () => {
              const list = await helm().warmup.getComments()
              setCommentsText((Array.isArray(list) ? list : []).join('\n'))
              setCommentsOpen(true)
            }}
          >
            Comentários
          </button>
          <button
            className="btn btn-secondary"
            onClick={openSchedule}
            disabled={!connection?.ok}
          >
            Agendar
          </button>
          <button className="btn btn-primary" onClick={startNow} disabled={!canStart || running}>
            {running ? 'Em andamento…' : 'Iniciar aquecimento'}
          </button>
        </div>
      </div>

      {!connection?.ok ? (
        <div className="panel empty">Conecte o ixBrowser em Configurações para aquecer perfis.</div>
      ) : null}

      {running && currentRun ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Sessão em andamento</h2>
              <p className="panel-sub">
                {currentRun.current_profile_name || 'Preparando fila'} · {currentRun.done}/
                {currentRun.total || '?'} perfis
              </p>
            </div>
            <span className="status status-pending">Executando</span>
          </div>
          <div className="warmup-progress">
            <div
              className="warmup-progress-bar"
              style={{
                width: `${currentRun.total ? Math.min(100, (currentRun.done / currentRun.total) * 100) : 6}%`,
              }}
            />
          </div>
        </section>
      ) : null}

      <section className="panel">
        <div className="warmup-tabs">
          <button
            className={`warmup-tab ${mode === 'tag' ? 'active' : ''}`}
            onClick={() => setMode('tag')}
          >
            Por tag
          </button>
          <button
            className={`warmup-tab ${mode === 'profile' ? 'active' : ''}`}
            onClick={() => setMode('profile')}
          >
            Por perfil individual
          </button>
        </div>

        <div className="warmup-target">
          {mode === 'tag' ? (
            <div className="form-field">
              <label>Selecionar tag</label>
              <SearchableSelect
                value={selectedTag}
                options={tagOptions}
                placeholder="Escolha uma tag do ixBrowser"
                searchPlaceholder="Pesquisar tag…"
                onChange={setSelectedTag}
                disabled={!connection?.ok}
              />
              <p className="field-hint">
                {selectedTag
                  ? tagProfileCount == null
                    ? 'Contando perfis da tag…'
                    : `${tagProfileCount} perfil(is) nessa tag entram na fila.`
                  : 'Todos os perfis da tag serão aquecidos, um de cada vez.'}
              </p>
            </div>
          ) : (
            <div className="form-field">
              <label>Selecionar perfil</label>
              <SearchableSelect
                value={selectedProfile}
                options={profileOptions}
                placeholder={loadingProfiles ? 'Carregando perfis…' : 'Escolha um perfil do ixBrowser'}
                searchPlaceholder="Pesquisar perfil…"
                loading={loadingProfiles}
                onChange={setSelectedProfile}
                disabled={!connection?.ok}
              />
              <p className="field-hint">Apenas o perfil escolhido será aquecido.</p>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Ações de aquecimento</h2>
            <p className="panel-sub">
              {enabledCount} de {WARMUP_ACTIONS.length} ações ligadas
            </p>
          </div>
        </div>

        <div className="action-grid">
          {WARMUP_ACTIONS.map((def) => {
            const config = actionConfig(actions, def.key)
            return (
              <article key={def.key} className={`action-card ${config.enabled ? 'on' : 'off'}`}>
                <div className="action-card-head">
                  <div>
                    <h3>{def.label}</h3>
                    <p>{def.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={config.enabled}
                    aria-label={`Ativar ${def.label}`}
                    className={`toggle ${config.enabled ? 'on' : ''}`}
                    onClick={() => toggleAction(def.key)}
                  >
                    <span className="toggle-knob" />
                  </button>
                </div>

                <div className="action-card-range">
                  <span className="action-range-label">
                    {def.kind === 'duration' ? 'Duração' : 'Quantidade'}
                  </span>
                  <div className="range-inputs">
                    <input
                      className="field range-field"
                      type="number"
                      min={0}
                      value={config.min}
                      disabled={!config.enabled}
                      onChange={(e) => setRange(def.key, 'min', Number(e.target.value))}
                    />
                    <span className="range-sep">a</span>
                    <input
                      className="field range-field"
                      type="number"
                      min={0}
                      value={config.max}
                      disabled={!config.enabled}
                      onChange={(e) => setRange(def.key, 'max', Number(e.target.value))}
                    />
                    {def.unit ? <span className="range-unit">{def.unit}</span> : null}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Lista de conclusões</h2>
            <p className="panel-sub">
              {results.length} resultado(s) · {engine?.campaign?.name ?? 'nenhuma campanha ativa'}
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => loadEngine()}>
            Atualizar
          </button>
        </div>
        <div className="table-wrap">
          {results.length === 0 ? (
            <div className="empty">Nenhum perfil concluído ainda.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Horário</th>
                  <th>Perfil</th>
                  <th>Status</th>
                  <th>O que foi feito</th>
                  <th>Falhas</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{formatTime(r.finished_at)}</td>
                    <td>
                      <strong>{r.profile_name}</strong>
                      <div className="muted-line mono">{r.profile_id}</div>
                    </td>
                    <td>
                      <span
                        className={`status ${
                          r.status === 'sucesso'
                            ? 'status-active'
                            : r.status === 'interrompido'
                              ? 'status-review'
                              : 'status-error'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="warmup-cell-actions">
                      {r.actions_done.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        r.actions_done.map((a, i) => <div key={i}>{a}</div>)
                      )}
                    </td>
                    <td className="warmup-cell-failures">
                      {r.failures.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        r.failures.map((f, i) => <div key={i}>{f}</div>)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {commentsOpen ? (
        <Modal
          title="Lista de comentários"
          onClose={() => setCommentsOpen(false)}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setCommentsOpen(false)}>
                Cancelar
              </button>
              <button
                className="btn btn-primary"
                onClick={async () => {
                  const list = commentsText
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean)
                  const saved = await helm().warmup.setComments(list)
                  toast('Comentários salvos', `${saved.length} frase(s) na lista.`)
                  setCommentsOpen(false)
                }}
              >
                Salvar
              </button>
            </>
          }
        >
          <div className="form-field">
            <label>Uma frase por linha</label>
            <textarea
              className="textarea"
              style={{ minHeight: 260 }}
              value={commentsText}
              onChange={(e) => setCommentsText(e.target.value)}
            />
            <p className="field-hint">
              A ação Comentar sorteia uma frase diferente desta lista em cada post.
            </p>
          </div>
        </Modal>
      ) : null}

      {scheduleOpen ? (
        <Modal
          title="Agendar aquecimento"
          onClose={() => setScheduleOpen(false)}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setScheduleOpen(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={confirmSchedule}>
                Confirmar agendamento
              </button>
            </>
          }
        >
          <div className="form-grid">
            <div className="form-field full">
              <label>Tipo de agendamento</label>
              <select
                className="field"
                value={schedule.kind}
                onChange={(e) =>
                  setSchedule((prev) => ({ ...prev, kind: e.target.value as ScheduleKind }))
                }
              >
                <option value="once">Uma vez</option>
                <option value="daily">Diariamente</option>
                <option value="interval">Por intervalo</option>
              </select>
            </div>

            <div className="form-field">
              <label>{schedule.kind === 'interval' ? 'Primeira execução — data' : 'Data'}</label>
              <input
                className="field"
                type="date"
                min={todayInput()}
                value={schedule.date}
                onChange={(e) => setSchedule((prev) => ({ ...prev, date: e.target.value }))}
              />
            </div>
            <div className="form-field">
              <label>{schedule.kind === 'interval' ? 'Primeira execução — hora' : 'Hora'}</label>
              <input
                className="field"
                type="time"
                value={schedule.time}
                onChange={(e) => setSchedule((prev) => ({ ...prev, time: e.target.value }))}
              />
            </div>

            {schedule.kind === 'interval' ? (
              <div className="form-field full">
                <label>Intervalo (minutos)</label>
                <input
                  className="field"
                  type="number"
                  min={1}
                  value={schedule.intervalMinutes}
                  onChange={(e) =>
                    setSchedule((prev) => ({ ...prev, intervalMinutes: Number(e.target.value) }))
                  }
                />
                <p className="field-hint">
                  A primeira execução espera a data e a hora acima. Depois, repete a cada intervalo.
                </p>
              </div>
            ) : null}

            <div className="form-field full">
              <p className="field-hint">
                Primeira execução:{' '}
                <strong>
                  {formatDateTimeBr(toIso(schedule.date, schedule.time))}
                </strong>
                {schedule.kind === 'daily'
                  ? ' e depois todos os dias neste horário.'
                  : schedule.kind === 'interval'
                    ? ` e depois a cada ${Math.max(1, schedule.intervalMinutes)} minuto(s).`
                    : '.'}
              </p>
            </div>

            {schedule.kind === 'daily' || schedule.kind === 'interval' ? (
              <div className="form-field full">
                <label>Dias da semana</label>
                <div className="weekday-row">
                  {WEEKDAY_ORDER.map((day) => {
                    const active = schedule.weekdays.includes(day)
                    return (
                      <button
                        key={day}
                        type="button"
                        className={`weekday-chip ${active ? 'active' : ''}`}
                        onClick={() =>
                          setSchedule((prev) => ({
                            ...prev,
                            weekdays: active
                              ? prev.weekdays.filter((d) => d !== day)
                              : [...prev.weekdays, day],
                          }))
                        }
                      >
                        {WEEKDAY_LABELS[day]}
                      </button>
                    )
                  })}
                </div>
                <p className="field-hint">
                  {schedule.weekdays.length === 0
                    ? 'Nenhum dia marcado: vale todos os dias.'
                    : 'A campanha roda só nos dias marcados.'}
                </p>
              </div>
            ) : null}

            {schedule.kind === 'daily' || schedule.kind === 'interval' ? (
              <div className="form-field full">
                <label>Data de término (opcional)</label>
                <input
                  className="field"
                  type="date"
                  value={schedule.endDate}
                  onChange={(e) => setSchedule((prev) => ({ ...prev, endDate: e.target.value }))}
                />
                <p className="field-hint">
                  Sem data de término, a campanha segue até ser pausada ou excluída.
                </p>
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </>
  )
}

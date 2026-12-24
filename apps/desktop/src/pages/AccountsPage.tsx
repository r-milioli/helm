import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SearchableSelect } from '../components/ui/SearchableSelect'
import { useApp } from '../context/AppContext'
import { helm } from '../lib/helm'
import type {
  Account,
  AccountOverview,
  AccountsDashboard,
  Client,
  LinkSuggestion,
  Persona,
} from '../lib/types'

const DEFAULT_WARMUP_TARGET = 30

const STATUS_OPTIONS: Array<{ value: string; label: string; tone: string }> = [
  { value: 'pendente_criacao', label: 'Pendente de criação', tone: 'status-pending' },
  { value: 'aguardando_dados', label: 'Aguardando dados', tone: 'status-pending' },
  { value: 'ativa', label: 'Ativa', tone: 'status-active' },
  { value: 'em_revisao', label: 'Em revisão', tone: 'status-review' },
  { value: 'restrita', label: 'Restrita', tone: 'status-review' },
  { value: 'suspensa', label: 'Suspensa', tone: 'status-error' },
  { value: 'encerrada', label: 'Encerrada', tone: 'status-error' },
]

function statusMeta(value: string) {
  return (
    STATUS_OPTIONS.find((s) => s.value === value) ?? {
      value,
      label: value || '—',
      tone: 'status-pending',
    }
  )
}

const emptyForm = {
  id: '',
  client_id: '',
  persona_id: '',
  platform: 'Instagram',
  username: '',
  email: '',
  phone: '',
  password: '',
  warmup_base_days: 0,
  warmup_target: DEFAULT_WARMUP_TARGET,
  cookies: '',
  status: 'ativa',
  ix_profile_id: '',
  proxy_note: '',
  tags: '',
  notes: '',
  created_date: '',
}

function personaLabel(p: Persona) {
  const name = p.full_name?.trim()
  const user = p.username?.trim()
  if (name && user) return `${name} (@${user.replace(/^@/, '')})`
  if (name) return name
  if (user) return `@${user.replace(/^@/, '')}`
  return `Persona ${p.id.slice(0, 8)}`
}

function todayDateInput() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

function toDateInput(iso: string) {
  if (!iso) return todayDateInput()
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

function fromDateInput(date: string) {
  if (!date) return new Date().toISOString()
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return new Date().toISOString()
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

function formatDateBr(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return d.toLocaleDateString('pt-BR')
}

function formatDateTimeBr(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function relativeDay(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diff = Math.round((start - target) / 86400000)
  if (diff === 0) return 'hoje'
  if (diff === 1) return 'ontem'
  if (diff > 1 && diff < 30) return `há ${diff} dias`
  return formatDateBr(iso)
}

export function AccountsPage() {
  const { toast, connection } = useApp()
  const [dashboard, setDashboard] = useState<AccountsDashboard | null>(null)
  const [clients, setClients] = useState<Client[]>([])
  const [personas, setPersonas] = useState<Persona[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'todas' | 'vinculadas' | 'sem_vinculo' | 'aquecendo'>('todas')
  const [expanded, setExpanded] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [showPassword, setShowPassword] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [detail, setDetail] = useState<AccountOverview | null>(null)

  const accounts = useMemo(() => dashboard?.accounts ?? [], [dashboard])
  const profiles = useMemo(() => dashboard?.profiles ?? [], [dashboard])
  const overviews = useMemo(() => dashboard?.overviews ?? [], [dashboard])
  const suggestions = useMemo(() => dashboard?.suggestions ?? [], [dashboard])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [data, c, p] = await Promise.all([
        helm().accounts.dashboard(),
        helm().db.listClients(),
        helm().db.listPersonas(),
      ])
      setDashboard(data)
      setClients(c)
      setPersonas(p)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load().catch((err) => toast('Erro ao carregar contas', String(err), 'error'))
  }, [load, toast])

  const clientName = useCallback(
    (id: string) => clients.find((c) => c.id === id)?.name ?? '—',
    [clients],
  )
  const personaById = (id: string) => personas.find((p) => p.id === id)

  const personaOptions = useMemo(
    () =>
      personas.map((p) => ({
        value: p.id,
        label: personaLabel(p),
        hint: p.phone || p.email || undefined,
      })),
    [personas],
  )

  const profileOptions = useMemo(
    () =>
      profiles.map((p) => ({
        value: p.profile_id,
        label: p.name,
        hint: [
          `#${p.profile_id}`,
          p.tag_name,
          p.group_name,
          p.last_open_at ? `últ. acesso ${relativeDay(p.last_open_at)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    [profiles],
  )

  const accountDisplayName = useCallback(
    (a: Account) => {
      const persona = personaById(a.persona_id)
      return persona ? personaLabel(persona) : a.username || '—'
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [personas],
  )

  const overviewById = useMemo(() => {
    const map = new Map<string, AccountOverview>()
    for (const o of overviews) map.set(o.account.id, o)
    return map
  }, [overviews])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return accounts.filter((a) => {
      const overview = overviewById.get(a.id)
      const hay = [
        accountDisplayName(a),
        a.phone,
        a.platform,
        a.ix_profile_id,
        overview?.profile?.name,
        overview?.profile?.tag_name,
        overview?.profile?.group_name,
        clientName(a.client_id),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (q && !hay.includes(q)) return false
      if (filter === 'vinculadas' && !a.ix_profile_id) return false
      if (filter === 'sem_vinculo' && a.ix_profile_id) return false
      if (filter === 'aquecendo' && !(a.warmup_days > 0 && a.warmup_days < a.warmup_target)) {
        return false
      }
      return true
    })
  }, [accounts, query, filter, overviewById, clientName, accountDisplayName])

  const stats = useMemo(() => {
    const total = accounts.length
    const linked = accounts.filter((a) => a.ix_profile_id).length
    const opened = overviews.filter((o) => o.profileOpen).length
    const doneToday = overviews.filter((o) => o.warmup.todayDone).length
    const ready = accounts.filter((a) => a.warmup_days >= (a.warmup_target || 1)).length
    const withCookies = accounts.filter((a) => (a.cookies_count || 0) > 0).length
    const loggedIn = accounts.filter((a) => a.session_ok).length
    return { total, linked, opened, doneToday, ready, withCookies, loggedIn }
  }, [accounts, overviews])

  function applyPersona(personaId: string) {
    const persona = personaById(personaId)
    setForm((prev) => ({
      ...prev,
      persona_id: personaId,
      username: persona ? personaLabel(persona) : prev.username,
      phone: persona?.phone?.trim() ? persona.phone : prev.phone,
      email: persona?.email?.trim() ? persona.email : prev.email,
    }))
  }

  function startCreate() {
    setForm({
      ...emptyForm,
      client_id: clients[0]?.id ?? '',
      created_date: todayDateInput(),
      warmup_target: DEFAULT_WARMUP_TARGET,
      warmup_base_days: 0,
    })
    setShowPassword(false)
    setOpen(true)
  }

  function startEdit(a: Account) {
    const overview = overviewById.get(a.id)
    const derived = overview?.warmup.successDays.length ?? 0
    setForm({
      id: a.id,
      client_id: a.client_id,
      persona_id: a.persona_id || '',
      platform: a.platform || 'Instagram',
      username: a.username,
      email: a.email || '',
      phone: a.phone || '',
      password: a.password || '',
      warmup_base_days: Math.max(
        0,
        a.warmup_base_days || Math.max(0, (a.warmup_days || 0) - derived),
      ),
      warmup_target: a.warmup_target || DEFAULT_WARMUP_TARGET,
      cookies: a.cookies || '',
      status: a.status || 'ativa',
      ix_profile_id: a.ix_profile_id || '',
      proxy_note: a.proxy_note || '',
      tags: a.tags || '',
      notes: a.notes || '',
      created_date: toDateInput(a.created_at),
    })
    setShowPassword(false)
    setOpen(true)
  }

  async function ensureClientId(preferredId: string) {
    if (preferredId && clients.some((c) => c.id === preferredId)) return preferredId
    if (clients[0]?.id) return clients[0].id
    const created = await helm().db.upsertClient({
      name: 'Geral',
      company: '',
      contact: '',
      status: 'ativo',
      notes: 'Cliente padrão criado automaticamente.',
    })
    return created.id as string
  }

  async function save() {
    if (!form.persona_id) {
      toast('Campo obrigatório', 'Selecione uma persona para vincular à conta.', 'warning')
      return
    }
    const persona = personaById(form.persona_id)
    const displayName = persona ? personaLabel(persona) : form.username.trim()
    if (!displayName) {
      toast('Campo obrigatório', 'Selecione uma persona válida.', 'warning')
      return
    }

    if (form.ix_profile_id) {
      const duplicate = accounts.find(
        (a) => a.id !== form.id && String(a.ix_profile_id || '') === form.ix_profile_id,
      )
      if (duplicate) {
        toast(
          'Perfil já vinculado',
          `O perfil ${form.ix_profile_id} já pertence a "${duplicate.username}".`,
          'error',
        )
        return
      }
    }

    const clientId = await ensureClientId(form.client_id)
    const target = Math.max(1, Number(form.warmup_target) || DEFAULT_WARMUP_TARGET)
    const base = Math.max(0, Math.floor(Number(form.warmup_base_days) || 0))
    const derived = overviewById.get(form.id)?.warmup.successDays.length ?? 0
    const days = Math.min(target, base + derived)

    await helm().db.upsertAccount({
      id: form.id || undefined,
      client_id: clientId,
      persona_id: form.persona_id,
      platform: form.platform,
      username: displayName,
      email: form.email,
      phone: form.phone.trim(),
      password: form.password,
      warmup_days: days,
      warmup_target: target,
      warmup_base_days: base,
      cookies: form.cookies,
      status: form.status,
      ix_profile_id: form.ix_profile_id,
      proxy_note: form.proxy_note,
      tags: form.tags,
      notes: form.notes,
      created_at: fromDateInput(form.created_date),
    })
    toast('Conta salva', displayName)
    setOpen(false)
    await load()
  }

  async function remove(id: string, username: string) {
    if (!confirm(`Excluir conta "${username}"?`)) return
    await helm().db.deleteAccount(id)
    toast('Conta excluída', username, 'warning')
    await load()
  }

  async function runAction(
    id: string,
    label: string,
    fn: () => Promise<{ ok: boolean; message: string }>,
  ) {
    setBusyId(id)
    try {
      const res = await fn()
      toast(
        res.ok ? label : `Falha em ${label.toLowerCase()}`,
        res.message,
        res.ok ? 'success' : 'error',
      )
      await load()
    } catch (err) {
      toast('Erro', err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusyId('')
    }
  }

  async function openProfile(a: Account) {
    if (!a.ix_profile_id) {
      toast('Sem vínculo', 'Vincule um perfil do ixBrowser antes de abrir.', 'warning')
      return
    }
    await runAction(a.id, 'Perfil aberto', () => helm().accounts.openProfile(a.id))
  }

  async function closeProfile(a: Account) {
    await runAction(a.id, 'Perfil fechado', () => helm().accounts.closeProfile(a.id))
  }

  async function syncCookies(a: Account) {
    if (!a.ix_profile_id) {
      toast('Sem vínculo', 'Vincule um perfil do ixBrowser antes de extrair cookies.', 'warning')
      return
    }
    await runAction(a.id, 'Cookies atualizados', () => helm().accounts.syncCookies(a.id))
  }

  async function applySuggestion(s: LinkSuggestion) {
    const res = await helm().accounts.linkProfile(s.account_id, s.profile_id, {
      profileName: s.profile_name,
    })
    toast(res.ok ? 'Vínculo criado' : 'Falha no vínculo', res.message, res.ok ? 'success' : 'error')
    await load()
  }

  async function applyAllSuggestions() {
    if (suggestions.length === 0) return
    const res = await helm().accounts.applySuggestions(suggestions)
    toast(
      'Vínculos aplicados',
      `${res.applied} criado(s), ${res.skipped} ignorado(s).`,
      res.applied > 0 ? 'success' : 'warning',
    )
    await load()
  }

  async function pullCookiesIntoForm() {
    if (!form.ix_profile_id) {
      toast('Sem vínculo', 'Escolha um perfil do ixBrowser para extrair os cookies.', 'warning')
      return
    }
    if (!form.id) {
      toast(
        'Salve primeiro',
        'Salve a conta para poder extrair os cookies do perfil vinculado.',
        'warning',
      )
      return
    }
    setBusyId(form.id)
    try {
      const res = await helm().accounts.syncCookies(form.id)
      if (!res.ok) {
        toast('Falha ao extrair cookies', res.message, 'error')
        return
      }
      const updated = await helm().db.listAccounts()
      const fresh = updated.find((a: Account) => a.id === form.id)
      setForm((prev) => ({ ...prev, cookies: fresh?.cookies || prev.cookies }))
      toast('Cookies extraídos', res.message, 'success')
      await load()
    } finally {
      setBusyId('')
    }
  }

  const cookieCountInForm = useMemo(() => {
    if (!form.cookies.trim()) return 0
    try {
      const parsed = JSON.parse(form.cookies)
      return Array.isArray(parsed) ? parsed.length : 0
    } catch {
      return form.cookies.split('\n').filter((l) => l.trim()).length
    }
  }, [form.cookies])

  const formDerivedDays = overviewById.get(form.id)?.warmup.successDays.length ?? 0
  const formTarget = Math.max(1, Number(form.warmup_target) || DEFAULT_WARMUP_TARGET)
  const formTotalDays = Math.min(
    formTarget,
    Math.max(0, Number(form.warmup_base_days) || 0) + formDerivedDays,
  )
  const formProgress = Math.min(100, Math.round((formTotalDays / formTarget) * 100))

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Vínculos Helm ↔ ixBrowser</div>
          <h1>Contas</h1>
          <p>
            Cadastro, vínculo com o perfil do ixBrowser, cookies e aquecimento contabilizado
            automaticamente pelo histórico.
          </p>
        </div>
        <div className="actions">
          <button className="btn btn-secondary" onClick={() => load()} disabled={loading}>
            {loading ? 'Atualizando…' : 'Atualizar'}
          </button>
          <button className="btn btn-primary" onClick={startCreate}>
            Nova conta
          </button>
        </div>
      </div>

      <div className="stats">
        <div className="stat-card">
          <div className="stat-top">
            <span>Contas vinculadas</span>
            <span className="tag">{stats.total}</span>
          </div>
          <div className="stat-value">{stats.linked}</div>
          <div className="stat-foot">{stats.total - stats.linked} sem vínculo com o ixBrowser</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Perfis abertos</span>
            <span className="tag">ix</span>
          </div>
          <div className="stat-value">{stats.opened}</div>
          <div className="stat-foot">Abertos agora no ixBrowser</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Aquecidos hoje</span>
            <span className="tag">dia</span>
          </div>
          <div className="stat-value">{stats.doneToday}</div>
          <div className="stat-foot">Com aquecimento concluído hoje</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Prontas</span>
            <span className="tag">meta</span>
          </div>
          <div className="stat-value">{stats.ready}</div>
          <div className="stat-foot">
            {stats.loggedIn}/{stats.withCookies} com sessão válida
          </div>
        </div>
      </div>

      {dashboard && !dashboard.ok && dashboard.message ? (
        <section className="panel alert-panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">ixBrowser indisponível</h2>
              <p className="panel-sub">{dashboard.message}</p>
            </div>
            <span className="status status-error">Offline</span>
          </div>
          <p className="field-hint">
            Os dados locais continuam disponíveis. Abra o ixBrowser com a API local habilitada
            {connection?.url ? ` (${connection.url})` : ''} e clique em Atualizar.
          </p>
        </section>
      ) : null}

      {suggestions.length > 0 ? (
        <section className="panel alert-panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Vínculos sugeridos</h2>
              <p className="panel-sub">
                {suggestions.length} conta(s) sem vínculo com perfil de nome parecido no ixBrowser.
              </p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={applyAllSuggestions}>
              Vincular todos
            </button>
          </div>
          <div className="suggestion-list">
            {suggestions.slice(0, 6).map((s) => (
              <div className="suggestion-row" key={`${s.account_id}-${s.profile_id}`}>
                <div>
                  <strong>{s.account_name}</strong>
                  <div className="muted-line">
                    → {s.profile_name} (#{s.profile_id}) · {s.reason}
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => applySuggestion(s)}>
                  Vincular
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Contas gerenciadas</h2>
            <p className="panel-sub">
              {filtered.length} de {accounts.length} registro(s)
            </p>
          </div>
          <div className="toolbar-right">
            <div className="warmup-tabs warmup-tabs-inline">
              {(
                [
                  ['todas', 'Todas'],
                  ['vinculadas', 'Vinculadas'],
                  ['sem_vinculo', 'Sem vínculo'],
                  ['aquecendo', 'Aquecendo'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  className={`warmup-tab ${filter === value ? 'active' : ''}`}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="search-wrap">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar conta, perfil, tag…"
              />
            </label>
          </div>
        </div>
        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div className="empty">Nenhuma conta encontrada.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Conta</th>
                  <th>Status</th>
                  <th>Perfil ixBrowser</th>
                  <th>Aquecimento</th>
                  <th>Cookies</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const overview = overviewById.get(a.id)
                  const target = a.warmup_target || DEFAULT_WARMUP_TARGET
                  const days = a.warmup_days || 0
                  const progress =
                    overview?.progress ?? Math.min(100, Math.round((days / target) * 100))
                  const status = statusMeta(a.status)
                  const busy = busyId === a.id
                  const isExpanded = expanded === a.id
                  return (
                    <Fragment key={a.id}>
                      <tr>
                        <td>
                          <button
                            className="link-like"
                            onClick={() => setExpanded(isExpanded ? '' : a.id)}
                            title="Ver detalhes"
                          >
                            {accountDisplayName(a)}
                          </button>
                          <div className="muted-line">
                            {clientName(a.client_id)} · {a.platform || '—'} · criada{' '}
                            {formatDateBr(a.created_at)}
                          </div>
                        </td>
                        <td>
                          <span className={`status ${status.tone}`}>{status.label}</span>
                          {overview?.linkedDuplicate ? (
                            <div className="muted-line warn-line">perfil duplicado</div>
                          ) : null}
                        </td>
                        <td>
                          {a.ix_profile_id ? (
                            <>
                              <div className="ix-profile-cell">
                                <strong>
                                  {overview?.profile?.name || `Perfil ${a.ix_profile_id}`}
                                </strong>
                                <span className="mono muted">#{a.ix_profile_id}</span>
                                {overview?.profileOpen ? (
                                  <span className="status status-active">aberto</span>
                                ) : null}
                              </div>
                              <div className="muted-line">
                                {[
                                  overview?.profile?.tag_name,
                                  overview?.profile?.group_name,
                                  overview?.profile?.proxy_type
                                    ? `proxy ${overview.profile.proxy_type}`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'sem tag/grupo'}
                              </div>
                            </>
                          ) : (
                            <div className="muted-line warn-line">sem vínculo</div>
                          )}
                        </td>
                        <td>
                          <div className="warmup-cell">
                            <span className="warmup-count">
                              {days}/{target}
                            </span>
                            {overview?.warmup.todayDone ? (
                              <span className="tag tag-ok">hoje ✓</span>
                            ) : null}
                          </div>
                          <div className="mini-bar">
                            <div className="mini-bar-fill" style={{ width: `${progress}%` }} />
                          </div>
                          <div className="muted-line">
                            {overview?.warmup.lastSuccessAt
                              ? `último: ${relativeDay(overview.warmup.lastSuccessAt)}`
                              : 'nunca aquecido'}
                            {overview &&
                            overview.warmup.successCount + overview.warmup.failureCount > 0
                              ? ` · ${overview.warmup.successCount}✓ / ${overview.warmup.failureCount}✕`
                              : ''}
                          </div>
                        </td>
                        <td>
                          {a.cookies_count ? (
                            <>
                              <span
                                className={`status ${
                                  a.session_ok ? 'status-active' : 'status-review'
                                }`}
                              >
                                {a.session_ok ? 'sessão ok' : 'sem login'}
                              </span>
                              <div className="muted-line">
                                {a.cookies_count} cookies · {relativeDay(a.cookies_updated_at)}
                              </div>
                            </>
                          ) : (
                            <span className="muted-line">sem cookies</span>
                          )}
                        </td>
                        <td>
                          <div className="row-actions">
                            {overview?.profileOpen ? (
                              <button
                                className="btn btn-secondary btn-sm"
                                disabled={busy}
                                onClick={() => closeProfile(a)}
                              >
                                Fechar
                              </button>
                            ) : (
                              <button
                                className="btn btn-secondary btn-sm"
                                disabled={busy || !a.ix_profile_id}
                                onClick={() => openProfile(a)}
                              >
                                Abrir
                              </button>
                            )}
                            <button
                              className="btn btn-secondary btn-sm"
                              disabled={busy || !a.ix_profile_id}
                              onClick={() => syncCookies(a)}
                              title="Extrair cookies do perfil do ixBrowser"
                            >
                              Cookies
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => startEdit(a)}
                            >
                              Editar
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => remove(a.id, a.username)}
                            >
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && overview ? (
                        <tr>
                          <td colSpan={6} className="detail-cell">
                            <div className="detail-grid">
                              <div>
                                <h4 className="detail-title">Perfil no ixBrowser</h4>
                                {overview.profile ? (
                                  <ul className="detail-list">
                                    <li>
                                      <span>Nome</span>
                                      <strong>{overview.profile.name}</strong>
                                    </li>
                                    <li>
                                      <span>ID</span>
                                      <strong className="mono">
                                        #{overview.profile.profile_id}
                                      </strong>
                                    </li>
                                    <li>
                                      <span>Tag / grupo</span>
                                      <strong>
                                        {[
                                          overview.profile.tag_name,
                                          overview.profile.group_name,
                                        ]
                                          .filter(Boolean)
                                          .join(' · ') || '—'}
                                      </strong>
                                    </li>
                                    <li>
                                      <span>Site</span>
                                      <strong>{overview.profile.site_url || '—'}</strong>
                                    </li>
                                    <li>
                                      <span>Proxy / IP</span>
                                      <strong>
                                        {[overview.profile.proxy_type, overview.profile.real_ip]
                                          .filter(Boolean)
                                          .join(' · ') || 'direto'}
                                      </strong>
                                    </li>
                                    <li>
                                      <span>Último acesso</span>
                                      <strong>
                                        {formatDateTimeBr(overview.profile.last_open_at)}
                                      </strong>
                                    </li>
                                  </ul>
                                ) : (
                                  <p className="field-hint">
                                    Perfil {a.ix_profile_id || '—'} não encontrado no ixBrowser.
                                  </p>
                                )}
                                <h4 className="detail-title">Aquecimento</h4>
                                <ul className="detail-list">
                                  <li>
                                    <span>Dias contabilizados</span>
                                    <strong>
                                      {days}/{target} ({progress}%)
                                    </strong>
                                  </li>
                                  <li>
                                    <span>Dias distintos com sucesso</span>
                                    <strong>{overview.warmup.successDays.length}</strong>
                                  </li>
                                  <li>
                                    <span>Base manual</span>
                                    <strong>{a.warmup_base_days || 0} dia(s)</strong>
                                  </li>
                                  <li>
                                    <span>Sucessos / falhas</span>
                                    <strong>
                                      {overview.warmup.successCount} /{' '}
                                      {overview.warmup.failureCount}
                                    </strong>
                                  </li>
                                  <li>
                                    <span>Último sucesso</span>
                                    <strong>
                                      {formatDateTimeBr(overview.warmup.lastSuccessAt)}
                                    </strong>
                                  </li>
                                </ul>
                                {a.notes ? (
                                  <>
                                    <h4 className="detail-title">Observações</h4>
                                    <p className="detail-notes">{a.notes}</p>
                                  </>
                                ) : null}
                              </div>
                              <div>
                                <h4 className="detail-title">Histórico recente</h4>
                                {overview.recentResults.length === 0 ? (
                                  <p className="field-hint">Nenhum aquecimento registrado.</p>
                                ) : (
                                  <ul className="history-list">
                                    {overview.recentResults.slice(0, 8).map((r) => (
                                      <li key={r.id}>
                                        <span
                                          className={`status ${
                                            r.status === 'sucesso'
                                              ? 'status-active'
                                              : r.status === 'falha'
                                                ? 'status-error'
                                                : 'status-review'
                                          }`}
                                        >
                                          {r.status}
                                        </span>
                                        <div>
                                          <div>{formatDateTimeBr(r.finished_at)}</div>
                                          <div className="muted-line">
                                            {r.actions_done.length} ação(ões)
                                            {r.failures.length > 0
                                              ? ` · ${r.failures.length} falha(s)`
                                              : ''}
                                            {r.duration_ms
                                              ? ` · ${Math.round(r.duration_ms / 1000)}s`
                                              : ''}
                                          </div>
                                          {r.failures.length > 0 ? (
                                            <div className="muted-line fail-line">
                                              {r.failures[0]}
                                            </div>
                                          ) : null}
                                        </div>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                <div className="detail-actions">
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setDetail(overview)}
                                  >
                                    Ficha completa
                                  </button>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => startEdit(a)}
                                  >
                                    Editar conta
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {open ? (
        <Modal
          title={form.id ? 'Editar conta' : 'Nova conta'}
          onClose={() => setOpen(false)}
          wide
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={save}>
                Salvar
              </button>
            </>
          }
        >
          <div className="form-grid">
            <div className="form-field">
              <label>Data de criação</label>
              <div className="field-row">
                <input
                  className="field"
                  type="date"
                  value={form.created_date}
                  onChange={(e) => setForm({ ...form, created_date: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setForm({ ...form, created_date: todayDateInput() })}
                >
                  Hoje
                </button>
              </div>
            </div>

            <div className="form-field">
              <label>Cliente</label>
              <select
                className="field"
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
              >
                {!clients.length ? <option value="">Geral (automático)</option> : null}
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>Persona (nome do perfil)</label>
              <SearchableSelect
                value={form.persona_id}
                options={personaOptions}
                placeholder="Selecione uma persona…"
                searchPlaceholder="Pesquisar persona…"
                emptyLabel={
                  personas.length === 0
                    ? 'Nenhuma persona cadastrada. Crie em Personas.'
                    : 'Nenhuma persona encontrada'
                }
                onChange={applyPersona}
              />
            </div>

            <div className="form-field">
              <label>Celular</label>
              <input
                className="field"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="Ex.: +55 11 99999-9999"
              />
            </div>

            <div className="form-field">
              <label>Senha do perfil</label>
              <div className="field-row">
                <input
                  className="field"
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Senha para guardar"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>

            <div className="form-field">
              <label>Status da conta</label>
              <select
                className="field"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>Plataforma</label>
              <select
                className="field"
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
              >
                <option>Instagram</option>
                <option>Facebook</option>
                <option>TikTok</option>
                <option>Google</option>
                <option>Outra</option>
              </select>
            </div>

            <div className="form-field">
              <label>Perfil ixBrowser</label>
              <SearchableSelect
                value={form.ix_profile_id}
                options={profileOptions}
                placeholder="Sem vínculo"
                searchPlaceholder="Buscar por nome, tag, grupo…"
                emptyLabel={
                  profiles.length === 0
                    ? 'Nenhum perfil encontrado. Verifique a conexão com o ixBrowser.'
                    : 'Nenhum perfil encontrado'
                }
                onChange={(value) => setForm({ ...form, ix_profile_id: value })}
              />
              <p className="field-hint">
                {form.ix_profile_id
                  ? 'Conta vinculada — o aquecimento deste perfil credita os dias automaticamente.'
                  : 'Sem vínculo o aquecimento roda, mas não conta os dias nesta conta.'}
              </p>
            </div>

            <div className="form-field full">
              <label>Aquecimento</label>
              <div className="field-row warmup-row">
                <input
                  className="field warmup-base"
                  type="number"
                  min={0}
                  value={form.warmup_base_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      warmup_base_days: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  title="Dias aquecidos antes de usar o Helm"
                />
                <span className="warmup-sep">+</span>
                <span
                  className="warmup-derived"
                  title="Dias contabilizados pelo histórico de aquecimento"
                >
                  {formDerivedDays} automático(s)
                </span>
                <span className="warmup-sep">/</span>
                <input
                  className="field warmup-target"
                  type="number"
                  min={1}
                  value={form.warmup_target}
                  onChange={(e) =>
                    setForm({ ...form, warmup_target: Math.max(1, Number(e.target.value) || 1) })
                  }
                  title="Meta de dias de aquecimento"
                />
                <span className="warmup-total">
                  = {formTotalDays}/{formTarget}
                </span>
              </div>
              <div className="mini-bar mini-bar-lg">
                <div className="mini-bar-fill" style={{ width: `${formProgress}%` }} />
              </div>
              <p className="field-hint">
                Os dias sobem sozinhos a cada aquecimento concluído com sucesso (um dia por data). O
                campo manual serve apenas para dias anteriores ao Helm.
              </p>
            </div>

            <div className="form-field">
              <label>Tags</label>
              <input
                className="field"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder="Ex.: aquecimento, cliente-x"
              />
            </div>

            <div className="form-field">
              <label>Observação de proxy</label>
              <input
                className="field"
                value={form.proxy_note}
                onChange={(e) => setForm({ ...form, proxy_note: e.target.value })}
                placeholder="Ex.: proxy residencial BR"
              />
            </div>

            <div className="form-field full">
              <label>Observações</label>
              <textarea
                className="textarea"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Texto livre"
              />
            </div>

            <div className="form-field full">
              <div className="field-row field-row-between">
                <label className="label-inline">
                  Cookies {cookieCountInForm > 0 ? `(${cookieCountInForm})` : ''}
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={pullCookiesIntoForm}
                  disabled={!form.ix_profile_id || busyId === form.id}
                >
                  {busyId === form.id ? 'Extraindo…' : 'Puxar do ixBrowser'}
                </button>
              </div>
              <textarea
                className="textarea cookie-area"
                value={form.cookies}
                onChange={(e) => setForm({ ...form, cookies: e.target.value })}
                placeholder="Vazio — use “Puxar do ixBrowser” para extrair automaticamente do perfil vinculado"
              />
              <p className="field-hint">
                A extração usa a API local do ixBrowser e grava o JSON completo de cookies na conta.
              </p>
            </div>
          </div>
        </Modal>
      ) : null}

      {detail ? (
        <Modal
          title={`Ficha — ${accountDisplayName(detail.account)}`}
          onClose={() => setDetail(null)}
          wide
          footer={
            <button className="btn btn-secondary" onClick={() => setDetail(null)}>
              Fechar
            </button>
          }
        >
          <div className="detail-grid">
            <div>
              <h4 className="detail-title">Conta</h4>
              <ul className="detail-list">
                <li>
                  <span>Cliente</span>
                  <strong>{clientName(detail.account.client_id)}</strong>
                </li>
                <li>
                  <span>Plataforma</span>
                  <strong>{detail.account.platform || '—'}</strong>
                </li>
                <li>
                  <span>Status</span>
                  <strong>{statusMeta(detail.account.status).label}</strong>
                </li>
                <li>
                  <span>Celular</span>
                  <strong className="mono">{detail.account.phone || '—'}</strong>
                </li>
                <li>
                  <span>E-mail</span>
                  <strong>{detail.account.email || '—'}</strong>
                </li>
                <li>
                  <span>Criada em</span>
                  <strong>{formatDateBr(detail.account.created_at)}</strong>
                </li>
                <li>
                  <span>Atualizada em</span>
                  <strong>{formatDateTimeBr(detail.account.updated_at)}</strong>
                </li>
                <li>
                  <span>Tags</span>
                  <strong>{detail.account.tags || '—'}</strong>
                </li>
                <li>
                  <span>Proxy</span>
                  <strong>{detail.account.proxy_note || '—'}</strong>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="detail-title">Aquecimento</h4>
              <ul className="detail-list">
                <li>
                  <span>Progresso</span>
                  <strong>
                    {detail.account.warmup_days}/{detail.account.warmup_target} ({detail.progress}%)
                  </strong>
                </li>
                <li>
                  <span>Hoje</span>
                  <strong>{detail.warmup.todayDone ? 'aquecido ✓' : 'pendente'}</strong>
                </li>
                <li>
                  <span>Dias distintos</span>
                  <strong>{detail.warmup.successDays.join(', ') || '—'}</strong>
                </li>
                <li>
                  <span>Sucessos / falhas</span>
                  <strong>
                    {detail.warmup.successCount} / {detail.warmup.failureCount}
                  </strong>
                </li>
                <li>
                  <span>Cookies</span>
                  <strong>
                    {detail.account.cookies_count || 0} ·{' '}
                    {detail.account.session_ok ? 'sessão válida' : 'sem login'}
                  </strong>
                </li>
                <li>
                  <span>Cookies atualizados</span>
                  <strong>{formatDateTimeBr(detail.account.cookies_updated_at)}</strong>
                </li>
              </ul>
              {detail.account.notes ? (
                <>
                  <h4 className="detail-title">Observações</h4>
                  <p className="detail-notes">{detail.account.notes}</p>
                </>
              ) : null}
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../components/ui/Modal'
import { SearchableSelect } from '../components/ui/SearchableSelect'
import { useApp } from '../context/AppContext'
import { asList, helm, pickId, pickName } from '../lib/helm'
import type { Account, Client, Persona } from '../lib/types'

const DEFAULT_WARMUP_TARGET = 30

const emptyForm = {
  id: '',
  client_id: '',
  persona_id: '',
  platform: 'Instagram',
  username: '',
  email: '',
  phone: '',
  password: '',
  warmup_days: 0,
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
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function toDateInput(iso: string) {
  if (!iso) return todayDateInput()
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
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

export function AccountsPage() {
  const { toast, connection } = useApp()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [personas, setPersonas] = useState<Persona[]>([])
  const [profiles, setProfiles] = useState<any[]>([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [showPassword, setShowPassword] = useState(false)
  const [debugInfo, setDebugInfo] = useState('')

  async function load() {
    const [a, c, p] = await Promise.all([
      helm().db.listAccounts(),
      helm().db.listClients(),
      helm().db.listPersonas(),
    ])
    setAccounts(a)
    setClients(c)
    setPersonas(p)
    if (connection?.ok) {
      const res = await helm().api.call('getProfileList', {})
      setProfiles(asList(res.data))
    }
  }

  useEffect(() => {
    load().catch((err) => toast('Erro', String(err), 'error'))
  }, [connection?.ok, toast])

  const clientName = (id: string) => clients.find((c) => c.id === id)?.name ?? '—'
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

  const accountDisplayName = (a: Account) => {
    const persona = personaById(a.persona_id)
    return persona ? personaLabel(persona) : a.username || '—'
  }

  const filtered = accounts.filter((a) =>
    `${accountDisplayName(a)} ${a.phone} ${a.platform} ${a.ix_profile_id} ${clientName(a.client_id)}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )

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
      warmup_days: 0,
    })
    setShowPassword(false)
    setOpen(true)
  }

  function startEdit(a: Account) {
    setForm({
      id: a.id,
      client_id: a.client_id,
      persona_id: a.persona_id || '',
      platform: a.platform || 'Instagram',
      username: a.username,
      email: a.email || '',
      phone: a.phone || '',
      password: a.password || '',
      warmup_days: a.warmup_days ?? 0,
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

  function bumpWarmup() {
    setForm((prev) => {
      const target = Math.max(1, Number(prev.warmup_target) || DEFAULT_WARMUP_TARGET)
      const next = Math.min(target, (Number(prev.warmup_days) || 0) + 1)
      return { ...prev, warmup_days: next, warmup_target: target }
    })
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
    const clientId = await ensureClientId(form.client_id)
    const target = Math.max(1, Number(form.warmup_target) || DEFAULT_WARMUP_TARGET)
    const days = Math.min(target, Math.max(0, Number(form.warmup_days) || 0))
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

  async function openLinkedProfile(a: Account) {
    if (!a.ix_profile_id) {
      toast('Sem vínculo', 'Vincule um perfil ixBrowser antes.', 'warning')
      return
    }
    const res = await helm().api.call('openProfile', {
      profile_id: Number(a.ix_profile_id) || a.ix_profile_id,
    })
    if (!res.ok) {
      toast('Falha ao abrir', res.error.message, 'error')
      return
    }
    const data = res.data as any
    const debug = data?.debugging_address || data?.debuggingAddress || data?.ws?.debugger_address
    const webdriver = data?.webdriver
    const info = [debug && `CDP: ${debug}`, webdriver && `WebDriver: ${webdriver}`]
      .filter(Boolean)
      .join('\n')
    setDebugInfo(info)
    if (debug) {
      await navigator.clipboard.writeText(String(debug))
      toast('Perfil aberto', 'debugging_address copiado.')
    } else {
      toast('Perfil aberto', 'Sem debugging_address no retorno.')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Vínculos Helm ↔ ixBrowser</div>
          <h1>Contas</h1>
          <p>Cadastre contas, guarde senha/cookies e vincule ao profile_id do ixBrowser.</p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={startCreate}>
            Nova conta
          </button>
        </div>
      </div>

      {debugInfo ? (
        <div className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Último endpoint de debug</h2>
            <button className="btn btn-ghost btn-sm" onClick={() => setDebugInfo('')}>
              Limpar
            </button>
          </div>
          <pre className="mono" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
            {debugInfo}
          </pre>
        </div>
      ) : null}

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Contas gerenciadas</h2>
            <p className="panel-sub">{filtered.length} registro(s)</p>
          </div>
          <label className="search-wrap">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar conta..."
            />
          </label>
        </div>
        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div className="empty">Nenhuma conta encontrada.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Criada em</th>
                  <th>Perfil</th>
                  <th>Celular</th>
                  <th>Aquecimento</th>
                  <th>Perfil ix</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id}>
                    <td>{formatDateBr(a.created_at)}</td>
                    <td>
                      <strong>{accountDisplayName(a)}</strong>
                      <div className="muted-line">{clientName(a.client_id)}</div>
                    </td>
                    <td className="mono">{a.phone || '—'}</td>
                    <td>
                      {a.warmup_days ?? 0}/{a.warmup_target || DEFAULT_WARMUP_TARGET}
                    </td>
                    <td className="mono">{a.ix_profile_id || '—'}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn btn-secondary btn-sm" onClick={() => openLinkedProfile(a)}>
                          Abrir
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => startEdit(a)}>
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
                ))}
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
              <label>Aquecimento (dias)</label>
              <div className="field-row warmup-row">
                <input
                  className="field"
                  type="number"
                  min={0}
                  max={Math.max(1, Number(form.warmup_target) || DEFAULT_WARMUP_TARGET)}
                  value={form.warmup_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      warmup_days: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                />
                <span className="warmup-sep">/</span>
                <input
                  className="field warmup-target"
                  type="number"
                  min={1}
                  value={form.warmup_target}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      warmup_target: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  title="Meta de dias de aquecimento"
                />
                <button type="button" className="btn btn-secondary" onClick={bumpWarmup}>
                  +1 dia
                </button>
              </div>
              <p className="field-hint">Atual / meta. Use +1 dia a cada aquecimento.</p>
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
              <select
                className="field"
                value={form.ix_profile_id}
                onChange={(e) => setForm({ ...form, ix_profile_id: e.target.value })}
              >
                <option value="">Sem vínculo</option>
                {profiles.map((p) => {
                  const id = pickId(p)
                  return (
                    <option key={id} value={id}>
                      {pickName(p)} ({id})
                    </option>
                  )
                })}
              </select>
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
              <label>Cookies</label>
              <textarea
                className="textarea"
                value={form.cookies}
                onChange={(e) => setForm({ ...form, cookies: e.target.value })}
                placeholder="Cole aqui os cookies, se tiver"
              />
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

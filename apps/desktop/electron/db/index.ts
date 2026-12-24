import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { randomUUID } from 'node:crypto'

export type ClientStatus = 'ativo' | 'pausado' | 'encerrado'
export type AccountStatus =
  | 'pendente_criacao'
  | 'aguardando_dados'
  | 'ativa'
  | 'em_revisao'
  | 'restrita'
  | 'suspensa'
  | 'encerrada'

export interface ClientRow {
  id: string
  name: string
  company: string
  contact: string
  status: ClientStatus
  notes: string
  created_at: string
  updated_at: string
}

export interface AccountRow {
  id: string
  client_id: string
  persona_id: string
  platform: string
  username: string
  email: string
  phone: string
  password: string
  warmup_days: number
  warmup_target: number
  warmup_base_days: number
  cookies: string
  cookies_updated_at: string
  cookies_count: number
  session_ok: boolean
  status: AccountStatus
  ix_profile_id: string
  proxy_note: string
  tags: string
  notes: string
  created_at: string
  updated_at: string
}

export interface JobRow {
  id: string
  type: string
  payload: string
  status: 'pending' | 'running' | 'done' | 'failed'
  result: string
  created_at: string
  updated_at: string
}

/* ------------------------------------------------------------------ */
/* Aquecimento de perfis                                               */
/* ------------------------------------------------------------------ */

export type WarmupActionKind = 'count' | 'duration'

export interface WarmupActionDef {
  key: string
  label: string
  description: string
  kind: WarmupActionKind
  unit: string
  defaultEnabled: boolean
  defaultMin: number
  defaultMax: number
}

export interface WarmupActionConfig {
  enabled: boolean
  min: number
  max: number
}

export type WarmupActionsMap = Record<string, WarmupActionConfig>

export type WarmupTargetType = 'tag' | 'profile'

export type WarmupScheduleKind = 'immediate' | 'once' | 'daily' | 'interval'

export type WarmupCampaignStatus =
  | 'agendada'
  | 'em_execucao'
  | 'pausada'
  | 'concluida'
  | 'cancelada'

export interface WarmupCampaignRow {
  id: string
  name: string
  target_type: WarmupTargetType
  target_tag_id: string
  target_tag_name: string
  target_profile_id: string
  target_profile_name: string
  actions: WarmupActionsMap
  schedule_kind: WarmupScheduleKind
  /** ISO do primeiro disparo (once/daily). */
  scheduled_at: string
  /** 0 = domingo ... 6 = sábado. Vazio = todos os dias. */
  weekdays: number[]
  interval_minutes: number
  /** ISO de término opcional. */
  end_date: string
  status: WarmupCampaignStatus
  next_run_at: string
  last_run_at: string
  /** Perfil interrompido por pausa, devolvido à fila ao retomar. */
  interrupted_profile_id: string
  progress_total: number
  progress_done: number
  created_at: string
  updated_at: string
}

export type WarmupRunStatus =
  | 'em_execucao'
  | 'concluida'
  | 'pausada'
  | 'cancelada'
  | 'falha'

export interface WarmupRunRow {
  id: string
  campaign_id: string
  campaign_name: string
  status: WarmupRunStatus
  started_at: string
  finished_at: string
  current_profile_id: string
  current_profile_name: string
  total: number
  done: number
}

export type WarmupResultStatus = 'sucesso' | 'falha' | 'interrompido'

export interface WarmupResultRow {
  id: string
  campaign_id: string
  campaign_name: string
  run_id: string
  profile_id: string
  profile_name: string
  status: WarmupResultStatus
  actions_done: string[]
  failures: string[]
  started_at: string
  finished_at: string
  duration_ms: number
}

export const DEFAULT_WARMUP_COMMENTS: string[] = [
  'Muito bom!',
  'Que legal, parabéns!',
  'Top demais',
  'Adorei isso',
  'Show de bola',
  'Boa!',
  'Excelente conteúdo',
  'Gostei bastante',
  'Que demais',
  'Sensacional',
  'Muito interessante',
  'Concordo totalmente',
  'Boa dica',
  'Parabéns pelo post',
  'Muito bacana',
]

/** Catálogo das ações de aquecimento, na ordem em que aparecem na tela. */
export const WARMUP_ACTION_DEFS: WarmupActionDef[] = [
  {
    key: 'scroll',
    label: 'Scroll no feed',
    description: 'Rolar o feed simulando leitura.',
    kind: 'duration',
    unit: 'seg',
    defaultEnabled: true,
    defaultMin: 20,
    defaultMax: 40,
  },
  {
    key: 'like',
    label: 'Curtir posts',
    description: 'Curtir posts no feed.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 3,
    defaultMax: 15,
  },
  {
    key: 'react',
    label: 'Reagir a posts',
    description: 'Usar reações variadas.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 2,
  },
  {
    key: 'stories',
    label: 'Assistir stories',
    description: 'Visualizar stories de amigos.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 3,
    defaultMax: 8,
  },
  {
    key: 'visit',
    label: 'Visitar perfis',
    description: 'Acessar perfis de amigos.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 3,
  },
  {
    key: 'accept_friends',
    label: 'Aceitar amizades',
    description: 'Aceita todas as solicitações pendentes.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 20,
  },
  {
    key: 'follow_pages',
    label: 'Seguir páginas',
    description: 'Seguir páginas sugeridas.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 2,
  },
  {
    key: 'marketplace',
    label: 'Marketplace',
    description: 'Explorar itens à venda.',
    kind: 'duration',
    unit: 'seg',
    defaultEnabled: false,
    defaultMin: 30,
    defaultMax: 60,
  },
  {
    key: 'comment',
    label: 'Comentar',
    description: 'Deixar comentários em posts.',
    kind: 'count',
    unit: '',
    defaultEnabled: false,
    defaultMin: 1,
    defaultMax: 3,
  },
  {
    key: 'add_friends',
    label: 'Adicionar amigos',
    description: 'Enviar solicitações de amizade.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 20,
  },
  {
    key: 'share',
    label: 'Compartilhar',
    description: 'Compartilhar publicações no feed.',
    kind: 'count',
    unit: '',
    defaultEnabled: false,
    defaultMin: 1,
    defaultMax: 2,
  },
]

export function defaultWarmupActions(): WarmupActionsMap {
  const map: WarmupActionsMap = {}
  for (const def of WARMUP_ACTION_DEFS) {
    map[def.key] = {
      enabled: def.defaultEnabled,
      min: def.defaultMin,
      max: def.defaultMax,
    }
  }
  return map
}

/** Dados opcionais de um Perssona (checklist de perfil pessoal). */
export interface PersonaProfile {
  full_name: string
  username: string
  profile_photo: string
  cover_photo: string
  bio: string
  birth_date: string
  gender: string
  languages: string
  hometown: string
  current_city: string
  marital_status: string
  nationality: string
  current_job: string
  role: string
  company: string
  work_period: string
  previous_experience: string
  work_description: string
  elementary_school: string
  high_school: string
  university: string
  technical_courses: string
  postgraduate: string
  specializations: string
  education_institutions: string
  spouse: string
  children: string
  parents: string
  siblings: string
  other_family: string
  important_people: string
  email: string
  phone: string
  personal_site: string
  instagram: string
  other_social: string
  external_links: string
  other_contact: string
  favorite_music: string
  favorite_artists: string
  favorite_movies: string
  favorite_series: string
  favorite_books: string
  favorite_authors: string
  sports: string
  physical_activities: string
  hobbies: string
  travel: string
  photography: string
  technology: string
  games: string
  other_interests: string
  about_you: string
  favorite_quotes: string
  personal_citations: string
  interest_pages: string
  relevant_groups: string
  life_events: string
  privacy_notes: string
  image_prompt: string
}

export interface PersonaRow extends PersonaProfile {
  id: string
  created_at: string
  updated_at: string
}

export type SettingsMap = Record<string, string>

interface DbShape {
  settings: SettingsMap
  clients: ClientRow[]
  accounts: AccountRow[]
  personas: PersonaRow[]
  job_queue: JobRow[]
  warmup_campaigns: WarmupCampaignRow[]
  warmup_runs: WarmupRunRow[]
  warmup_results: WarmupResultRow[]
  warmup_comments: string[]
}

export const EMPTY_PERSONA_PROFILE: PersonaProfile = {
  full_name: '',
  username: '',
  profile_photo: '',
  cover_photo: '',
  bio: '',
  birth_date: '',
  gender: '',
  languages: '',
  hometown: '',
  current_city: '',
  marital_status: '',
  nationality: '',
  current_job: '',
  role: '',
  company: '',
  work_period: '',
  previous_experience: '',
  work_description: '',
  elementary_school: '',
  high_school: '',
  university: '',
  technical_courses: '',
  postgraduate: '',
  specializations: '',
  education_institutions: '',
  spouse: '',
  children: '',
  parents: '',
  siblings: '',
  other_family: '',
  important_people: '',
  email: '',
  phone: '',
  personal_site: '',
  instagram: '',
  other_social: '',
  external_links: '',
  other_contact: '',
  favorite_music: '',
  favorite_artists: '',
  favorite_movies: '',
  favorite_series: '',
  favorite_books: '',
  favorite_authors: '',
  sports: '',
  physical_activities: '',
  hobbies: '',
  travel: '',
  photography: '',
  technology: '',
  games: '',
  other_interests: '',
  about_you: '',
  favorite_quotes: '',
  personal_citations: '',
  interest_pages: '',
  relevant_groups: '',
  life_events: '',
  privacy_notes: '',
  image_prompt: '',
}

const DEFAULT_SETTINGS: SettingsMap = {
  host: '127.0.0.1',
  port: '53200',
  basePath: '/api/v2',
  theme: 'light',
  language: 'pt-BR',
  llm_provider: 'openai',
  llm_openai_api_key: '',
  llm_openrouter_api_key: '',
  llm_openai_model: '',
  llm_openrouter_model: '',
  llm_openai_connected: 'false',
  llm_openrouter_connected: 'false',
  llm_connected: 'false',
}

let dbPath = ''
let state: DbShape = {
  settings: { ...DEFAULT_SETTINGS },
  clients: [],
  accounts: [],
  personas: [],
  job_queue: [],
  warmup_campaigns: [],
  warmup_runs: [],
  warmup_results: [],
  warmup_comments: [...DEFAULT_WARMUP_COMMENTS],
}

function nowIso() {
  return new Date().toISOString()
}

function persist() {
  if (!dbPath) return
  fs.writeFileSync(dbPath, JSON.stringify(state, null, 2), 'utf-8')
}

const DEFAULT_WARMUP_TARGET = 30

function clampWarmup(days: number, target: number): number {
  const max = Math.max(0, Math.floor(target))
  const value = Number.isFinite(days) ? Math.floor(days) : 0
  return Math.min(Math.max(0, value), max || DEFAULT_WARMUP_TARGET)
}

function normalizeAccount(row: Partial<AccountRow> & { id: string }): AccountRow {
  const warmupTarget =
    typeof row.warmup_target === 'number' && row.warmup_target > 0
      ? Math.floor(row.warmup_target)
      : DEFAULT_WARMUP_TARGET
  return {
    id: row.id,
    client_id: row.client_id ?? '',
    persona_id: row.persona_id ?? '',
    platform: row.platform ?? '',
    username: row.username ?? '',
    email: row.email ?? '',
    phone: row.phone ?? '',
    password: row.password ?? '',
    warmup_days: clampWarmup(Number(row.warmup_days ?? 0), warmupTarget),
    warmup_target: warmupTarget,
    warmup_base_days: Math.max(0, Math.floor(Number(row.warmup_base_days ?? 0))),
    cookies: row.cookies ?? '',
    cookies_updated_at: row.cookies_updated_at ?? '',
    cookies_count: Math.max(0, Math.floor(Number(row.cookies_count ?? 0))),
    session_ok: Boolean(row.session_ok),
    status: (row.status as AccountStatus) ?? 'ativa',
    ix_profile_id: row.ix_profile_id ?? '',
    proxy_note: row.proxy_note ?? '',
    tags: row.tags ?? '',
    notes: row.notes ?? '',
    created_at: row.created_at ?? nowIso(),
    updated_at: row.updated_at ?? nowIso(),
  }
}

export async function initDatabase() {
  const userData = app.getPath('userData')
  dbPath = path.join(userData, 'helm-db.json')

  if (fs.existsSync(dbPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf-8')) as Partial<DbShape>
      const parsedSettings = parsed.settings || {}
      const settings: SettingsMap = { ...DEFAULT_SETTINGS, ...parsedSettings }

      // Migra llm_connected legado para flags por provedor.
      if (
        parsedSettings.llm_connected === 'true' &&
        parsedSettings.llm_openai_connected === undefined &&
        parsedSettings.llm_openrouter_connected === undefined
      ) {
        if (settings.llm_provider === 'openrouter') {
          settings.llm_openrouter_connected = 'true'
        } else {
          settings.llm_openai_connected = 'true'
        }
      }

      state = {
        settings,
        clients: parsed.clients || [],
        accounts: (parsed.accounts || []).map((a) => normalizeAccount(a)),
        personas: parsed.personas || [],
        job_queue: parsed.job_queue || [],
        warmup_campaigns: parsed.warmup_campaigns || [],
        warmup_runs: parsed.warmup_runs || [],
        warmup_results: parsed.warmup_results || [],
        warmup_comments:
          Array.isArray(parsed.warmup_comments) && parsed.warmup_comments.length > 0
            ? parsed.warmup_comments
            : [...DEFAULT_WARMUP_COMMENTS],
      }
    } catch {
      state = {
        settings: { ...DEFAULT_SETTINGS },
        clients: [],
        accounts: [],
        personas: [],
        job_queue: [],
        warmup_campaigns: [],
        warmup_runs: [],
        warmup_results: [],
        warmup_comments: [...DEFAULT_WARMUP_COMMENTS],
      }
      persist()
    }
  } else {
    persist()
  }

  return state
}

export function getSettings(): SettingsMap {
  return { ...state.settings }
}

export function setSettings(partial: SettingsMap) {
  state.settings = { ...state.settings, ...partial }
  persist()
  return getSettings()
}

export function listClients(): ClientRow[] {
  return [...state.clients].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export function getClient(id: string): ClientRow | null {
  return state.clients.find((c) => c.id === id) ?? null
}

export function upsertClient(input: Partial<ClientRow> & { name: string }): ClientRow {
  const id = input.id || randomUUID()
  const existing = getClient(id)
  const ts = nowIso()
  const row: ClientRow = {
    id,
    name: input.name,
    company: input.company ?? existing?.company ?? '',
    contact: input.contact ?? existing?.contact ?? '',
    status: (input.status as ClientStatus) ?? existing?.status ?? 'ativo',
    notes: input.notes ?? existing?.notes ?? '',
    created_at: existing?.created_at ?? ts,
    updated_at: ts,
  }
  if (existing) {
    state.clients = state.clients.map((c) => (c.id === id ? row : c))
  } else {
    state.clients.push(row)
  }
  persist()
  return row
}

export function deleteClient(id: string) {
  state.accounts = state.accounts.filter((a) => a.client_id !== id)
  state.clients = state.clients.filter((c) => c.id !== id)
  persist()
}

export function listAccounts(clientId?: string): AccountRow[] {
  const rows = clientId
    ? state.accounts.filter((a) => a.client_id === clientId)
    : [...state.accounts]
  return rows.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export function getAccount(id: string): AccountRow | null {
  return state.accounts.find((a) => a.id === id) ?? null
}

export function upsertAccount(
  input: Partial<AccountRow> & { client_id: string; username: string },
): AccountRow {
  const id = input.id || randomUUID()
  const existing = getAccount(id)
  const ts = nowIso()
  const warmupTarget =
    typeof input.warmup_target === 'number' && input.warmup_target > 0
      ? Math.floor(input.warmup_target)
      : existing?.warmup_target ?? DEFAULT_WARMUP_TARGET
  const warmupDays = clampWarmup(
    input.warmup_days !== undefined ? Number(input.warmup_days) : existing?.warmup_days ?? 0,
    warmupTarget,
  )
  const createdAt = input.created_at || existing?.created_at || ts
  const row = normalizeAccount({
    id,
    client_id: input.client_id,
    persona_id: input.persona_id ?? existing?.persona_id ?? '',
    platform: input.platform ?? existing?.platform ?? '',
    username: input.username,
    email: input.email ?? existing?.email ?? '',
    phone: input.phone ?? existing?.phone ?? '',
    password: input.password ?? existing?.password ?? '',
    warmup_days: warmupDays,
    warmup_target: warmupTarget,
    warmup_base_days:
      input.warmup_base_days !== undefined
        ? Math.max(0, Math.floor(Number(input.warmup_base_days) || 0))
        : existing?.warmup_base_days ?? 0,
    cookies: input.cookies ?? existing?.cookies ?? '',
    cookies_updated_at: input.cookies_updated_at ?? existing?.cookies_updated_at ?? '',
    cookies_count:
      input.cookies_count !== undefined
        ? Math.max(0, Math.floor(Number(input.cookies_count) || 0))
        : existing?.cookies_count ?? 0,
    session_ok: input.session_ok !== undefined ? Boolean(input.session_ok) : existing?.session_ok ?? false,
    status: (input.status as AccountStatus) ?? existing?.status ?? 'ativa',
    ix_profile_id: input.ix_profile_id ?? existing?.ix_profile_id ?? '',
    proxy_note: input.proxy_note ?? existing?.proxy_note ?? '',
    tags: input.tags ?? existing?.tags ?? '',
    notes: input.notes ?? existing?.notes ?? '',
    created_at: createdAt,
    updated_at: ts,
  })
  if (existing) {
    state.accounts = state.accounts.map((a) => (a.id === id ? row : a))
  } else {
    state.accounts.push(row)
  }
  persist()
  return row
}

export function deleteAccount(id: string) {
  state.accounts = state.accounts.filter((a) => a.id !== id)
  persist()
}

export function listPersonas(): PersonaRow[] {
  return [...state.personas].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export function getPersona(id: string): PersonaRow | null {
  return state.personas.find((p) => p.id === id) ?? null
}

export function upsertPersona(input: Partial<PersonaRow> & { full_name?: string }): PersonaRow {
  const id = input.id || randomUUID()
  const existing = getPersona(id)
  const ts = nowIso()
  const merged: PersonaRow = {
    ...EMPTY_PERSONA_PROFILE,
    ...existing,
    ...input,
    id,
    full_name: (input.full_name ?? existing?.full_name ?? '').trim(),
    created_at: existing?.created_at ?? ts,
    updated_at: ts,
  }
  if (existing) {
    state.personas = state.personas.map((p) => (p.id === id ? merged : p))
  } else {
    state.personas.push(merged)
  }
  persist()
  return merged
}

export function deletePersona(id: string) {
  state.personas = state.personas.filter((p) => p.id !== id)
  persist()
}

export function enqueueJob(type: string, payload: Record<string, unknown> = {}): JobRow {
  const ts = nowIso()
  const row: JobRow = {
    id: randomUUID(),
    type,
    payload: JSON.stringify(payload),
    status: 'pending',
    result: '',
    created_at: ts,
    updated_at: ts,
  }
  state.job_queue.unshift(row)
  persist()
  return row
}

export function listJobs(): JobRow[] {
  return state.job_queue.slice(0, 100)
}

export function updateJob(id: string, patch: Partial<Pick<JobRow, 'status' | 'result'>>) {
  const current = state.job_queue.find((j) => j.id === id)
  if (!current) return null
  current.status = patch.status ?? current.status
  current.result = patch.result ?? current.result
  current.updated_at = nowIso()
  persist()
  return { ...current }
}

/* ------------------------------------------------------------------ */
/* Aquecimento de perfis: persistência                                 */
/* ------------------------------------------------------------------ */

export function normalizeWarmupActions(input?: Partial<WarmupActionsMap> | null): WarmupActionsMap {
  const base = defaultWarmupActions()
  if (!input) return base
  const next: WarmupActionsMap = { ...base }
  for (const def of WARMUP_ACTION_DEFS) {
    const raw = (input as WarmupActionsMap)[def.key]
    if (!raw) continue
    const min = Math.max(0, Math.floor(Number(raw.min)))
    const max = Math.max(0, Math.floor(Number(raw.max)))
    next[def.key] = {
      enabled: Boolean(raw.enabled),
      min: Number.isFinite(min) ? min : def.defaultMin,
      max: Number.isFinite(max) ? Math.max(max, Number.isFinite(min) ? min : 0) : def.defaultMax,
    }
  }
  return next
}

function normalizeWeekdays(input?: number[] | null): number[] {
  if (!Array.isArray(input)) return []
  const unique = new Set<number>()
  for (const value of input) {
    const day = Math.floor(Number(value))
    if (day >= 0 && day <= 6) unique.add(day)
  }
  return [...unique].sort((a, b) => a - b)
}

function normalizeCampaign(row: Partial<WarmupCampaignRow> & { id: string }): WarmupCampaignRow {
  const ts = nowIso()
  const kind = (row.schedule_kind as WarmupScheduleKind) ?? 'immediate'
  return {
    id: row.id,
    name: row.name ?? 'Aquecimento',
    target_type: (row.target_type as WarmupTargetType) ?? 'tag',
    target_tag_id: row.target_tag_id ?? '',
    target_tag_name: row.target_tag_name ?? '',
    target_profile_id: row.target_profile_id ?? '',
    target_profile_name: row.target_profile_name ?? '',
    actions: normalizeWarmupActions(row.actions),
    schedule_kind: kind,
    scheduled_at: row.scheduled_at ?? '',
    weekdays: normalizeWeekdays(row.weekdays),
    interval_minutes: Math.max(0, Math.floor(Number(row.interval_minutes) || 0)),
    end_date: row.end_date ?? '',
    status: (row.status as WarmupCampaignStatus) ?? 'agendada',
    next_run_at: row.next_run_at ?? '',
    last_run_at: row.last_run_at ?? '',
    interrupted_profile_id: row.interrupted_profile_id ?? '',
    progress_total: Math.max(0, Math.floor(Number(row.progress_total) || 0)),
    progress_done: Math.max(0, Math.floor(Number(row.progress_done) || 0)),
    created_at: row.created_at ?? ts,
    updated_at: row.updated_at ?? ts,
  }
}

export function listWarmupCampaigns(): WarmupCampaignRow[] {
  return [...state.warmup_campaigns].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export function getWarmupCampaign(id: string): WarmupCampaignRow | null {
  return state.warmup_campaigns.find((c) => c.id === id) ?? null
}

export function upsertWarmupCampaign(
  input: Partial<WarmupCampaignRow> & { id?: string },
): WarmupCampaignRow {
  const id = input.id || randomUUID()
  const existing = getWarmupCampaign(id)
  const ts = nowIso()
  const row = normalizeCampaign({
    ...existing,
    ...input,
    id,
    created_at: existing?.created_at ?? ts,
    updated_at: ts,
  })
  if (existing) {
    state.warmup_campaigns = state.warmup_campaigns.map((c) => (c.id === id ? row : c))
  } else {
    state.warmup_campaigns.push(row)
  }
  persist()
  return row
}

export function updateWarmupCampaign(
  id: string,
  patch: Partial<WarmupCampaignRow>,
): WarmupCampaignRow | null {
  const existing = getWarmupCampaign(id)
  if (!existing) return null
  const row = normalizeCampaign({
    ...existing,
    ...patch,
    id,
    created_at: existing.created_at,
    updated_at: nowIso(),
  })
  state.warmup_campaigns = state.warmup_campaigns.map((c) => (c.id === id ? row : c))
  persist()
  return row
}

export function deleteWarmupCampaign(id: string) {
  state.warmup_campaigns = state.warmup_campaigns.filter((c) => c.id !== id)
  state.warmup_runs = state.warmup_runs.filter((r) => r.campaign_id !== id)
  persist()
}

export function listWarmupRuns(campaignId?: string): WarmupRunRow[] {
  const rows = campaignId
    ? state.warmup_runs.filter((r) => r.campaign_id === campaignId)
    : [...state.warmup_runs]
  return rows.sort((a, b) => b.started_at.localeCompare(a.started_at))
}

export function getWarmupRun(id: string): WarmupRunRow | null {
  return state.warmup_runs.find((r) => r.id === id) ?? null
}

export function createWarmupRun(
  input: Partial<WarmupRunRow> & { campaign_id: string },
): WarmupRunRow {
  const ts = nowIso()
  const row: WarmupRunRow = {
    id: input.id || randomUUID(),
    campaign_id: input.campaign_id,
    campaign_name: input.campaign_name ?? '',
    status: (input.status as WarmupRunStatus) ?? 'em_execucao',
    started_at: input.started_at ?? ts,
    finished_at: input.finished_at ?? '',
    current_profile_id: input.current_profile_id ?? '',
    current_profile_name: input.current_profile_name ?? '',
    total: Math.max(0, Math.floor(Number(input.total) || 0)),
    done: Math.max(0, Math.floor(Number(input.done) || 0)),
  }
  state.warmup_runs.unshift(row)
  state.warmup_runs = state.warmup_runs.slice(0, 200)
  persist()
  return row
}

export function updateWarmupRun(id: string, patch: Partial<WarmupRunRow>): WarmupRunRow | null {
  const current = getWarmupRun(id)
  if (!current) return null
  const next: WarmupRunRow = { ...current, ...patch, id: current.id }
  state.warmup_runs = state.warmup_runs.map((r) => (r.id === id ? next : r))
  persist()
  return next
}

export function listWarmupResults(campaignId?: string, limit = 200): WarmupResultRow[] {
  const rows = campaignId
    ? state.warmup_results.filter((r) => r.campaign_id === campaignId)
    : [...state.warmup_results]
  return rows.sort((a, b) => b.finished_at.localeCompare(a.finished_at)).slice(0, limit)
}

export function addWarmupResult(
  input: Omit<WarmupResultRow, 'id'> & { id?: string },
): WarmupResultRow {
  const row: WarmupResultRow = { ...input, id: input.id || randomUUID() }
  state.warmup_results.unshift(row)
  state.warmup_results = state.warmup_results.slice(0, 2000)
  persist()
  return row
}

/** Atualiza um resultado já gravado (usado para anexar o aviso de contabilização). */
export function updateWarmupResult(
  id: string,
  patch: Partial<WarmupResultRow>,
): WarmupResultRow | null {
  const current = state.warmup_results.find((r) => r.id === id)
  if (!current) return null
  const next: WarmupResultRow = { ...current, ...patch, id: current.id }
  state.warmup_results = state.warmup_results.map((r) => (r.id === id ? next : r))
  persist()
  return next
}

export function clearWarmupResults(campaignId?: string) {
  state.warmup_results = campaignId
    ? state.warmup_results.filter((r) => r.campaign_id !== campaignId)
    : []
  persist()
}

export function getWarmupComments(): string[] {
  return [...state.warmup_comments]
}

export function setWarmupComments(comments: string[]): string[] {
  const cleaned = comments.map((c) => String(c).trim()).filter(Boolean)
  state.warmup_comments = cleaned.length > 0 ? cleaned : [...DEFAULT_WARMUP_COMMENTS]
  persist()
  return getWarmupComments()
}

/**
 * Dias distintos (no fuso local) em que o perfil concluiu um aquecimento com sucesso.
 * É a fonte de verdade da contabilização automática.
 */
export function warmupSuccessDaysForProfile(profileId: string): string[] {
  const target = String(profileId || '').trim()
  if (!target) return []
  const days = new Set<string>()
  for (const row of state.warmup_results) {
    if (row.status !== 'sucesso') continue
    if (String(row.profile_id || '').trim() !== target) continue
    const when = row.finished_at || row.started_at
    if (!when) continue
    const date = new Date(when)
    if (Number.isNaN(date.getTime())) continue
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`
    days.add(key)
  }
  return [...days].sort()
}

function localDayKey(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

/**
 * Recalcula `warmup_days` da conta a partir do histórico real de aquecimentos.
 * `warmup_base_days` guarda dias aquecidos antes de usar o Helm (fora do histórico),
 * então o total nunca regride quando o histórico é limpo.
 */
export function recomputeWarmupForAccount(accountId: string): AccountRow | null {
  const account = getAccount(accountId)
  if (!account) return null
  const profileId = String(account.ix_profile_id || '').trim()
  const target = Math.max(1, account.warmup_target || DEFAULT_WARMUP_TARGET)
  const base = Math.max(0, Math.floor(Number(account.warmup_base_days) || 0))
  const derived = profileId ? warmupSuccessDaysForProfile(profileId).length : 0
  const next = clampWarmup(base + derived, target)
  if (next === account.warmup_days && target === account.warmup_target) return account
  return upsertAccount({ ...account, warmup_days: next, warmup_target: target })
}

/** Recalcula todas as contas vinculadas. Útil ao abrir a página e após cada execução. */
export function recomputeAllWarmups(): AccountRow[] {
  const updated: AccountRow[] = []
  for (const account of [...state.accounts]) {
    const row = recomputeWarmupForAccount(account.id)
    if (row) updated.push(row)
  }
  return updated
}

/**
 * Contabiliza o aquecimento concluído do perfil do ixBrowser.
 * Retorna a conta atualizada e quantos dias foram creditados, ou null sem vínculo.
 */
export function bumpWarmupForProfile(profileId: string): {
  account: AccountRow
  daysBefore: number
  daysAfter: number
  credited: boolean
} | null {
  const target = String(profileId || '').trim()
  if (!target) return null
  const account = state.accounts.find((a) => String(a.ix_profile_id || '').trim() === target)
  if (!account) return null
  const daysBefore = account.warmup_days || 0
  const updated = recomputeWarmupForAccount(account.id)
  if (!updated) return null
  return {
    account: updated,
    daysBefore,
    daysAfter: updated.warmup_days,
    credited: updated.warmup_days > daysBefore,
  }
}

/** Contas que apontam para o mesmo perfil ixBrowser (vínculo duplicado). */
export function accountsSharingIxProfile(profileId: string, exceptAccountId = ''): AccountRow[] {
  const target = String(profileId || '').trim()
  if (!target) return []
  return state.accounts.filter(
    (a) => a.id !== exceptAccountId && String(a.ix_profile_id || '').trim() === target,
  )
}

/** Última data (ISO) em que o perfil concluiu um aquecimento com sucesso. */
export function lastWarmupSuccessForProfile(profileId: string): string {
  const target = String(profileId || '').trim()
  if (!target) return ''
  let last = ''
  for (const row of state.warmup_results) {
    if (row.status !== 'sucesso') continue
    if (String(row.profile_id || '').trim() !== target) continue
    const when = row.finished_at || row.started_at
    if (when > last) last = when
  }
  return last
}

/** Resumo de aquecimento por perfil, para a listagem de contas. */
export interface AccountWarmupSummary {
  successDays: string[]
  lastSuccessAt: string
  lastResult: WarmupResultRow | null
  successCount: number
  failureCount: number
  todayDone: boolean
}

export function getAccountWarmupSummary(profileId: string): AccountWarmupSummary {
  const target = String(profileId || '').trim()
  const empty: AccountWarmupSummary = {
    successDays: [],
    lastSuccessAt: '',
    lastResult: null,
    successCount: 0,
    failureCount: 0,
    todayDone: false,
  }
  if (!target) return empty

  const rows = state.warmup_results
    .filter((r) => String(r.profile_id || '').trim() === target)
    .sort((a, b) => (b.finished_at || '').localeCompare(a.finished_at || ''))

  const successDays = warmupSuccessDaysForProfile(target)
  const today = localDayKey(nowIso())

  return {
    successDays,
    lastSuccessAt: lastWarmupSuccessForProfile(target),
    lastResult: rows[0] ?? null,
    successCount: rows.filter((r) => r.status === 'sucesso').length,
    failureCount: rows.filter((r) => r.status === 'falha').length,
    todayDone: successDays.includes(today),
  }
}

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
  cookies: string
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
    cookies: row.cookies ?? '',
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
      }
    } catch {
      state = {
        settings: { ...DEFAULT_SETTINGS },
        clients: [],
        accounts: [],
        personas: [],
        job_queue: [],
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
    cookies: input.cookies ?? existing?.cookies ?? '',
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

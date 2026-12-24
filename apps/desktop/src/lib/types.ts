export interface Client {
  id: string
  name: string
  company: string
  contact: string
  status: string
  notes: string
  created_at: string
  updated_at: string
}

export interface Account {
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
  status: string
  ix_profile_id: string
  proxy_note: string
  tags: string
  notes: string
  created_at: string
  updated_at: string
}

export interface IxProfileRich {
  profile_id: string
  name: string
  group_name: string
  tag_name: string
  site_url: string
  proxy_type: string
  proxy_mode: number
  real_ip: string
  note: string
  color: string
  username: string
  password: string
  last_open_time: number
  last_open_at: string
  cache_path: string
}

export interface LinkSuggestion {
  account_id: string
  account_name: string
  profile_id: string
  profile_name: string
  score: number
  reason: string
}

export interface AccountWarmupSummary {
  successDays: string[]
  lastSuccessAt: string
  lastResult: WarmupResult | null
  successCount: number
  failureCount: number
  todayDone: boolean
}

export interface AccountOverview {
  account: Account
  profile: IxProfileRich | null
  profileOpen: boolean
  warmup: AccountWarmupSummary
  progress: number
  linkedDuplicate: Account | null
  recentResults: WarmupResult[]
  cookieCount: number
}

export interface AccountsDashboard {
  ok: boolean
  message: string
  accounts: Account[]
  profiles: IxProfileRich[]
  openedIds: string[]
  overviews: AccountOverview[]
  suggestions: LinkSuggestion[]
}

export interface Persona {
  id: string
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
  created_at: string
  updated_at: string
}

export interface EndpointDef {
  method: string
  category: string
  label: string
  description: string
  sampleBody?: Record<string, unknown>
}

export interface IxResponse {
  error: { code: number; message: string }
  data: unknown
  raw: unknown
  ok: boolean
  url: string
  method: string
}

export interface HealthCheckResult {
  ok: boolean
  url: string
  basePath: string
  message: string
  latencyMs: number
}

export type LlmProvider = 'openai' | 'openrouter'

export interface LlmModel {
  id: string
  name: string
  ownedBy?: string
  contextLength?: number
}

/* ---------------------- aquecimento de perfis ---------------------- */

export interface WarmupActionDef {
  key: string
  label: string
  description: string
  kind: 'count' | 'duration'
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

export interface WarmupProfile {
  profile_id: string
  profile_name: string
}

export interface WarmupCampaign {
  id: string
  name: string
  target_type: 'tag' | 'profile'
  target_tag_id: string
  target_tag_name: string
  target_profile_id: string
  target_profile_name: string
  actions: WarmupActionsMap
  schedule_kind: 'immediate' | 'once' | 'daily' | 'interval'
  scheduled_at: string
  weekdays: number[]
  interval_minutes: number
  end_date: string
  status: 'agendada' | 'em_execucao' | 'pausada' | 'concluida' | 'cancelada'
  next_run_at: string
  last_run_at: string
  interrupted_profile_id: string
  progress_total: number
  progress_done: number
  created_at: string
  updated_at: string
}

export interface WarmupRun {
  id: string
  campaign_id: string
  campaign_name: string
  status: 'em_execucao' | 'concluida' | 'pausada' | 'cancelada' | 'falha'
  started_at: string
  finished_at: string
  current_profile_id: string
  current_profile_name: string
  total: number
  done: number
}

export interface WarmupResult {
  id: string
  campaign_id: string
  campaign_name: string
  run_id: string
  profile_id: string
  profile_name: string
  status: 'sucesso' | 'falha' | 'interrompido'
  actions_done: string[]
  failures: string[]
  started_at: string
  finished_at: string
  duration_ms: number
}

export interface WarmupEngineState {
  busy: boolean
  lastError: string
  run: WarmupRun | null
  campaign: WarmupCampaign | null
  results: WarmupResult[]
}

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Ordem de exibição: segunda a domingo. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

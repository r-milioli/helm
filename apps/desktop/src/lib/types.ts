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
  cookies: string
  status: string
  ix_profile_id: string
  proxy_note: string
  tags: string
  notes: string
  created_at: string
  updated_at: string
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

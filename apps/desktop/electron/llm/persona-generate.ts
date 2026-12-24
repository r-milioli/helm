import type { LlmClient } from './index'

export type PersonaGenderSeed = 'homem' | 'mulher'

export type PersonaSectionId =
  | 'identification'
  | 'personal'
  | 'work_education'
  | 'family'
  | 'contact'
  | 'interests'
  | 'life_events'
  | 'privacy'

export const PERSONA_SKIP_KEYS = ['phone', 'profile_photo', 'cover_photo'] as const

export const PERSONA_SECTION_KEYS: Record<PersonaSectionId, string[]> = {
  identification: ['full_name', 'username', 'bio'],
  personal: [
    'birth_date',
    'gender',
    'languages',
    'hometown',
    'current_city',
    'marital_status',
    'nationality',
  ],
  work_education: [
    'current_job',
    'role',
    'company',
    'work_period',
    'previous_experience',
    'work_description',
    'elementary_school',
    'high_school',
    'university',
    'technical_courses',
    'postgraduate',
    'specializations',
    'education_institutions',
  ],
  family: [
    'spouse',
    'children',
    'parents',
    'siblings',
    'other_family',
    'important_people',
  ],
  contact: [
    'email',
    'personal_site',
    'instagram',
    'other_social',
    'external_links',
    'other_contact',
  ],
  interests: [
    'favorite_music',
    'favorite_artists',
    'favorite_movies',
    'favorite_series',
    'favorite_books',
    'favorite_authors',
    'sports',
    'physical_activities',
    'hobbies',
    'travel',
    'photography',
    'technology',
    'games',
    'other_interests',
    'about_you',
    'favorite_quotes',
    'personal_citations',
    'interest_pages',
    'relevant_groups',
  ],
  life_events: ['life_events'],
  privacy: ['privacy_notes'],
}

const SECTION_LABELS: Record<PersonaSectionId, string> = {
  identification: 'Identificação',
  personal: 'Informações pessoais',
  work_education: 'Trabalho e educação',
  family: 'Família e relacionamentos',
  contact: 'Informações de contato',
  interests: 'Interesses e características',
  life_events: 'Acontecimentos importantes',
  privacy: 'Configurações complementares',
}

export interface PersonaAvoidListItem {
  full_name?: string
  username?: string
  email?: string
}

export interface GeneratePersonaInput {
  gender: PersonaGenderSeed
  age: number
  section?: PersonaSectionId
  avoid?: PersonaAvoidListItem[]
  current?: Record<string, string>
}

export interface GeneratePersonaResult {
  ok: boolean
  fields: Record<string, string>
  message: string
}

/** Data de nascimento coerente com a idade (aniversário já passou neste ano). */
export function birthDateForAge(age: number, now = new Date()): string {
  const safeAge = Math.max(1, Math.min(120, Math.round(age)))
  const offsetDays = Math.floor(Math.random() * 300)
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  d.setFullYear(d.getFullYear() - safeAge)
  d.setDate(d.getDate() - offsetDays)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function genderLabel(gender: PersonaGenderSeed) {
  return gender === 'mulher' ? 'mulher' : 'homem'
}

function keysForRequest(section?: PersonaSectionId): string[] {
  if (section) {
    return PERSONA_SECTION_KEYS[section].filter(
      (k) => !(PERSONA_SKIP_KEYS as readonly string[]).includes(k),
    )
  }
  return Object.values(PERSONA_SECTION_KEYS)
    .flat()
    .filter((k) => !(PERSONA_SKIP_KEYS as readonly string[]).includes(k))
}

export function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim()
  try {
    const direct = JSON.parse(trimmed) as unknown
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>
    }
  } catch {
    // tenta bloco ```json
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    try {
      const parsed = JSON.parse(fenced[1].trim()) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // ignore
    }
  }

  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  return null
}

function sanitizeFields(
  raw: Record<string, unknown>,
  allowedKeys: string[],
  seed: { gender: PersonaGenderSeed; age: number; birthDate: string },
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of allowedKeys) {
    if ((PERSONA_SKIP_KEYS as readonly string[]).includes(key)) continue
    const value = raw[key]
    if (value == null) continue
    const text = String(value).trim()
    if (!text) continue
    out[key] = text
  }

  // Sempre aplica sementes locais (não confiar na LLM para idade/gênero).
  if (allowedKeys.includes('gender')) {
    out.gender = genderLabel(seed.gender)
  }
  if (allowedKeys.includes('birth_date')) {
    out.birth_date = seed.birthDate
  }

  // Nunca devolver campos proibidos, mesmo se a LLM inventar.
  for (const skip of PERSONA_SKIP_KEYS) {
    delete out[skip]
  }

  return out
}

function buildPrompt(input: GeneratePersonaInput, keys: string[], birthDate: string): {
  system: string
  user: string
} {
  const avoid = (input.avoid || [])
    .map((item) => {
      const parts = [item.full_name, item.username, item.email].filter(Boolean)
      return parts.join(' / ')
    })
    .filter(Boolean)
    .slice(0, 40)

  const sectionHint = input.section
    ? `Gere APENAS a seção "${SECTION_LABELS[input.section]}".`
    : 'Gere um perfil completo e coerente para campanhas de marketing.'

  const currentBits = input.current
    ? Object.entries(input.current)
        .filter(([, v]) => String(v || '').trim())
        .slice(0, 30)
        .map(([k, v]) => `- ${k}: ${String(v).slice(0, 120)}`)
        .join('\n')
    : ''

  const system = [
    'Você cria personas brasileiras fictícias, realistas e únicas para marketing.',
    'Responda SOMENTE com um objeto JSON válido (sem markdown, sem comentários).',
    'Use português do Brasil.',
    'NÃO invente telefone, foto de perfil nem foto de capa.',
    'Não repita nomes, usernames ou e-mails da lista de exclusão.',
    'Mantenha consistência entre idade, carreira, família e interesses.',
  ].join(' ')

  const user = [
    sectionHint,
    `Sexo/gênero da persona: ${genderLabel(input.gender)}.`,
    `Idade exata: ${input.age} anos.`,
    `Data de nascimento já definida (use exatamente se o campo existir): ${birthDate}.`,
    `Campos JSON a preencher (somente estes): ${keys.join(', ')}.`,
    avoid.length
      ? `Evite repetir estes dados já usados:\n${avoid.map((a) => `- ${a}`).join('\n')}`
      : 'Não há exclusões ainda; ainda assim varie bastante.',
    currentBits
      ? `Contexto já preenchido na persona (mantenha coerência):\n${currentBits}`
      : '',
    'Preencha valores concretos e específicos (cidades brasileiras reais, empresas plausíveis, hobbies concretos).',
    'Para username, use formato @algo_unico. Para e-mail, domínio comum brasileiro.',
  ]
    .filter(Boolean)
    .join('\n\n')

  return { system, user }
}

export async function generatePersonaFields(
  client: LlmClient,
  input: GeneratePersonaInput,
): Promise<GeneratePersonaResult> {
  const age = Number(input.age)
  if (input.gender !== 'homem' && input.gender !== 'mulher') {
    return { ok: false, fields: {}, message: 'Selecione o sexo da Perssona (homem ou mulher).' }
  }
  if (!Number.isFinite(age) || age < 18 || age > 100) {
    return { ok: false, fields: {}, message: 'Informe uma idade válida entre 18 e 100.' }
  }
  if (input.section && !(input.section in PERSONA_SECTION_KEYS)) {
    return { ok: false, fields: {}, message: 'Seção inválida para geração.' }
  }

  const status = client.getPublicStatus()
  if (!status.connected || !status.hasApiKey) {
    return {
      ok: false,
      fields: {},
      message: 'Conecte uma LLM em Configurações antes de gerar.',
    }
  }
  if (!status.model) {
    return {
      ok: false,
      fields: {},
      message: 'Selecione um modelo de LLM em Configurações.',
    }
  }

  const birthDate = birthDateForAge(age)
  const keys = keysForRequest(input.section)
  const { system, user } = buildPrompt(input, keys, birthDate)

  const chat = await client.chatCompletion({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.95,
    json: true,
  })

  if (!chat.ok || !chat.content) {
    return {
      ok: false,
      fields: {},
      message: chat.message || 'A LLM não retornou conteúdo.',
    }
  }

  const parsed = extractJsonObject(chat.content)
  if (!parsed) {
    return {
      ok: false,
      fields: {},
      message: 'Não foi possível interpretar o JSON retornado pela LLM.',
    }
  }

  const fields = sanitizeFields(parsed, keys, {
    gender: input.gender,
    age,
    birthDate,
  })

  if (Object.keys(fields).length === 0) {
    return {
      ok: false,
      fields: {},
      message: 'A LLM não preencheu nenhum campo útil.',
    }
  }

  return {
    ok: true,
    fields,
    message: input.section
      ? `Seção "${SECTION_LABELS[input.section]}" gerada.`
      : 'Perssona gerada com sucesso.',
  }
}

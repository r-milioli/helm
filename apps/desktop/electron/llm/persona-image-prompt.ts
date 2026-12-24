import type { LlmClient } from './index'
import { extractJsonObject } from './persona-generate'

export type PersonaImageScenario =
  | 'aleatorio'
  | 'estudio'
  | 'urbano'
  | 'natureza'
  | 'trabalho'
  | 'casa'
  | 'viagem'
  | 'cafe'
  | 'esporte'

export const PERSONA_IMAGE_SCENARIO_LABELS: Record<PersonaImageScenario, string> = {
  aleatorio: 'Aleatório (variado)',
  estudio: 'Estúdio',
  urbano: 'Rua / cidade',
  natureza: 'Natureza / parque',
  trabalho: 'Ambiente de trabalho',
  casa: 'Casa / cotidiano',
  viagem: 'Viagem / ponto turístico',
  cafe: 'Café / restaurante',
  esporte: 'Esporte / atividade física',
}

const SCENARIO_BRIEF: Record<PersonaImageScenario, string> = {
  aleatorio:
    'Escolha você um cenário verossímil e bem diferente das variações anteriores (evite sempre o mesmo tipo de lugar).',
  estudio:
    'Estúdio fotográfico com fundo neutro (cinza ou bege), iluminação suave de softbox e leve sombra de recorte.',
  urbano:
    'Rua de cidade grande ao ar livre, pedestres e prédios desfocados ao fundo, luz natural do dia.',
  natureza:
    'Área verde ao ar livre (parque, trilha ou praia), luz natural difusa, fundo desfocado com profundidade de campo.',
  trabalho:
    'Ambiente de trabalho real e coerente com a profissão da pessoa (escritório, oficina, consultório, sala de aula, cozinha etc.).',
  casa:
    'Interior residencial aconchegante e realista, luz de janela, objetos do dia a dia ao fundo.',
  viagem:
    'Ponto turístico reconhecível em viagem, luz natural, atmosfera descontraída e espontânea.',
  cafe:
    'Café ou restaurante iluminado, mesa e ambiente ao fundo, clima casual de conversa.',
  esporte:
    'Prática esportiva ou atividade física ao ar livre, roupa esportiva, luz natural, movimento leve.',
}

const ETHNICITY_HINTS = [
  'pele clara com subtom rosado, cabelo liso castanho-claro',
  'pele morena clara (parda) com subtom oliva, cabelo ondulado castanho-escuro',
  'pele negra retinta, cabelo crespo volumoso, traços afro-brasileiros',
  'pele negra média com subtom quente, cabelo black power curto',
  'pele clara com sardas e cabelo ruivo',
  'traços leste-asiáticos, pele clara amarelada, cabelo liso preto',
  'traços indígenas brasileiros, pele morena-acobreada, cabelo liso escuro',
  'pele parda-escura, cabelo cacheado volumoso, olhos castanhos escuros',
] as const

const SKIP_KEYS = new Set([
  'id',
  'created_at',
  'updated_at',
  'phone',
  'email',
  'profile_photo',
  'cover_photo',
  'privacy_notes',
  'image_prompt',
])

const PERSONA_FIELD_LABELS: Record<string, string> = {
  full_name: 'Nome e sobrenome',
  username: 'Nome de usuário',
  bio: 'Biografia curta',
  birth_date: 'Data de nascimento',
  gender: 'Gênero',
  languages: 'Idiomas',
  hometown: 'Cidade natal',
  current_city: 'Cidade atual',
  marital_status: 'Estado civil',
  nationality: 'Nacionalidade',
  current_job: 'Emprego atual',
  role: 'Cargo ou função',
  company: 'Empresa ou instituição',
  work_period: 'Período de trabalho',
  work_description: 'Descrição das atividades profissionais',
  previous_experience: 'Experiências profissionais anteriores',
  elementary_school: 'Ensino fundamental',
  high_school: 'Ensino médio',
  university: 'Faculdade ou universidade',
  technical_courses: 'Cursos técnicos',
  postgraduate: 'Pós-graduação',
  specializations: 'Especializações',
  education_institutions: 'Instituições de ensino',
  spouse: 'Cônjuge ou parceiro(a)',
  children: 'Filhos',
  parents: 'Pais',
  siblings: 'Irmãos',
  other_family: 'Outros familiares',
  important_people: 'Pessoas importantes',
  personal_site: 'Site pessoal',
  instagram: 'Instagram',
  other_social: 'Outras redes sociais',
  external_links: 'Links externos',
  other_contact: 'Outros meios de contato',
  favorite_music: 'Músicas favoritas',
  favorite_artists: 'Artistas e bandas favoritas',
  favorite_movies: 'Filmes favoritos',
  favorite_series: 'Séries favoritas',
  favorite_books: 'Livros favoritos',
  favorite_authors: 'Autores favoritos',
  sports: 'Esportes',
  physical_activities: 'Atividades físicas',
  hobbies: 'Hobbies',
  travel: 'Viagens',
  photography: 'Fotografia',
  technology: 'Tecnologia',
  games: 'Games',
  other_interests: 'Outros interesses',
  about_you: 'Descrição sobre a pessoa',
  favorite_quotes: 'Frases favoritas',
  personal_citations: 'Citações pessoais',
  interest_pages: 'Páginas de interesse',
  relevant_groups: 'Grupos relevantes',
  life_events: 'Acontecimentos importantes',
}

export interface GeneratePersonaImagePromptInput {
  persona: Record<string, string>
  scenario?: PersonaImageScenario
  gender?: 'homem' | 'mulher' | ''
  age?: number | null
  /** Combinações (etnia / cenário) já geradas, para forçar variedade. */
  avoid?: string[]
}

export interface GeneratePersonaImagePromptResult {
  ok: boolean
  prompt: string
  negativePrompt: string
  summary: string
  ethnicity: string
  scenario: string
  aspectRatio: '4:3'
  message: string
}

function ageFromBirthDate(birthDate: string): number | null {
  if (!birthDate) return null
  const d = new Date(`${birthDate}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
  return age
}

function collapse(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function personaDigest(persona: Record<string, string>): string[] {
  const lines: string[] = []
  for (const [key, label] of Object.entries(PERSONA_FIELD_LABELS)) {
    if (SKIP_KEYS.has(key)) continue
    const value = collapse(String(persona[key] ?? ''))
    if (!value) continue
    lines.push(`- ${label}: ${value.length > 220 ? `${value.slice(0, 220)}…` : value}`)
    if (lines.length >= 45) break
  }
  return lines
}

function resolveScenario(value: unknown): PersonaImageScenario {
  const key = typeof value === 'string' ? value : ''
  return key in SCENARIO_BRIEF ? (key as PersonaImageScenario) : 'aleatorio'
}

function ensureAspectRatio(text: string): string {
  const clean = collapse(text).replace(/[\s,.;]+$/, '')
  const hasRatio = /\b4\s*[:x]\s*3\b/i.test(clean) || /4:3/.test(clean)
  const hasPhoto = /photo|photograph|photorealistic|camera|lens/i.test(clean)
  const parts = [clean]
  if (!hasPhoto) parts.push('photorealistic photograph, real camera capture, natural skin texture')
  if (!hasRatio) parts.push('4:3 aspect ratio, landscape orientation')
  return collapse(parts.join(', '))
}

const GAZE_POSITIVE =
  'looking directly at the camera, direct eye contact with the lens, face turned toward the camera'

const GAZE_NEGATIVE_PARTS = [
  'looking away',
  'averted gaze',
  'eyes looking to the side',
  'looking at the ground',
  'looking off-camera',
  'no eye contact',
] as const

/** Frases de olhar desviado que precisam ser removidas do prompt positivo. */
const OFF_CAMERA_GAZE = [
  /looking\s+(away|aside|off[- ]camera|to\s+the\s+(side|left|right)|at\s+the\s+(ground|floor|horizon|distance))/gi,
  /gazing\s+(away|off|into\s+the\s+distance|at\s+the\s+(ground|horizon))/gi,
  /eyes\s+(looking\s+)?(away|to\s+the\s+(side|left|right)|closed|downcast)/gi,
  /(averted|downcast|sideways)\s+(gaze|glance)/gi,
  /(looking|staring)\s+(into|toward)\s+the\s+distance/gi,
  /to\s+the\s+(side|left|right)/gi,
  /into\s+the\s+distance/gi,
  /at\s+the\s+(ground|floor|horizon)/gi,
]

const DANGLING_TAIL = /[\s,]*(with|and|of|the|eyes|eye|gaze|glance|head|face)\s*$/i

function hasCameraGaze(text: string): boolean {
  return /looking (directly |straight )?(at|into) the (camera|lens)|eye contact/i.test(text)
}

/** Remove qualquer menção a olhar desviado do prompt positivo, sem deixar fragmentos. */
function stripOffCameraGaze(text: string): string {
  const segments = text
    .split(',')
    .map((segment) => {
      let clean = segment
      for (const pattern of OFF_CAMERA_GAZE) clean = clean.replace(pattern, ' ')
      clean = collapse(clean).replace(/\s+,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '')
      // Remove conectores órfãos que sobraram no fim ("man with eyes" -> "man").
      for (let i = 0; i < 4; i += 1) {
        const next = clean.replace(DANGLING_TAIL, '').trim()
        if (next === clean) break
        clean = next
      }
      return clean.replace(/[\s,]+$/g, '').trim()
    })
    .filter((segment) => segment.length > 1)

  return collapse(segments.join(', '))
}

/** Reforça contato visual frontal com a câmera e o 4:3 no prompt final. */
function enforcePromptRules(prompt: string, negative: string): { prompt: string; negative: string } {
  const original = collapse(ensureAspectRatio(prompt))
  const cleaned = stripOffCameraGaze(original)
  const base = cleaned.length >= 5 ? cleaned : original
  const withGaze = hasCameraGaze(base) ? base : collapse(`${base}, ${GAZE_POSITIVE}`)

  const cleanNegative = collapse(negative)
  const lowerNegative = cleanNegative.toLowerCase()
  const missing = GAZE_NEGATIVE_PARTS.filter((part) => !lowerNegative.includes(part))
  const withNegative = collapse([cleanNegative, ...missing].filter(Boolean).join(', '))

  return { prompt: withGaze, negative: withNegative }
}

export async function generatePersonaImagePrompt(
  client: LlmClient,
  input: GeneratePersonaImagePromptInput,
): Promise<GeneratePersonaImagePromptResult> {
  const empty = (message: string): GeneratePersonaImagePromptResult => ({
    ok: false,
    prompt: '',
    negativePrompt: '',
    summary: '',
    ethnicity: '',
    scenario: '',
    aspectRatio: '4:3',
    message,
  })

  const persona = input.persona || {}
  const digest = personaDigest(persona)

  const genderFromData = collapse(String(persona.gender ?? '')).toLowerCase()
  const dataGender: 'homem' | 'mulher' | '' = genderFromData.includes('mulher') ||
    genderFromData.includes('femin')
    ? 'mulher'
    : genderFromData
      ? 'homem'
      : ''
  const gender = input.gender === 'homem' || input.gender === 'mulher' ? input.gender : dataGender

  const ageFromData = ageFromBirthDate(String(persona.birth_date ?? ''))
  const age =
    ageFromData != null && ageFromData >= 18 && ageFromData <= 100
      ? ageFromData
      : input.age != null && Number.isFinite(input.age) && input.age >= 18 && input.age <= 100
        ? Number(input.age)
        : null

  if (digest.length === 0) {
    return empty('Preencha os dados da Perssona antes de gerar o prompt de imagem.')
  }
  if (!gender) {
    return empty('Informe o sexo da Perssona (homem ou mulher) antes de gerar o prompt.')
  }
  if (age == null) {
    return empty('Informe a data de nascimento ou a idade da Perssona antes de gerar o prompt.')
  }

  const status = client.getPublicStatus()
  if (!status.connected || !status.hasApiKey) {
    return empty('Conecte uma LLM em Configurações antes de gerar o prompt.')
  }
  if (!status.model) {
    return empty('Selecione um modelo de LLM em Configurações.')
  }

  const scenario = resolveScenario(input.scenario)
  const genderLabel = gender === 'mulher' ? 'mulher' : 'homem'
  const avoid = (input.avoid || []).map(collapse).filter(Boolean).slice(0, 8)
  const ethnicityHint = ETHNICITY_HINTS[Math.floor(Math.random() * ETHNICITY_HINTS.length)]

  const system = [
    'Você é um diretor de fotografia e prompt engineer especializado em retratos fotorrealistas para bancos de imagem.',
    'Escreva o prompt final em INGLÊS, com descrição visual densa, concreta e natural.',
    'Responda SOMENTE com um objeto JSON válido (sem markdown, sem comentários, sem texto fora do JSON).',
  ].join(' ')

  const user = [
    'Crie um prompt de geração de imagem para uma FOTO REALISTA desta pessoa fictícia.',
    '',
    'DADOS DA PESSOA',
    `- Sexo: ${genderLabel} (obrigatório, aparência claramente ${genderLabel}).`,
    `- Idade: ${age} anos (obrigatório, a pessoa deve aparentar exatamente essa idade).`,
    ...digest,
    '',
    'REGRAS OBRIGATÓRIAS',
    '1. O prompt deve estar em inglês, em um único parágrafo corrido, pronto para colar em Midjourney, Flux, SDXL ou DALL·E.',
    '2. Aparência 100% coerente com o sexo e a idade acima; não troque o sexo em hipótese alguma.',
    `3. Etnia e tom de pele: escolha um recorte verossímil a partir do nome, nacionalidade, cidade natal e cidade atual. Se os dados não deixarem claro, VARIE amplamente (branca, parda, negra, amarela/leste-asiática, indígena) e escolha um tom de pele específico — não repita as combinações já usadas.`,
    `3b. Referência de aparência sorteada para esta geração (adapte ao sexo ${genderLabel}, sem trocar o sexo): ${ethnicityHint}. Descreva pele, cabelo e traços de forma explícita no prompt.`,
    `4. Cenário: ${SCENARIO_BRIEF[scenario]}`,
    '4b. DIREÇÃO DE OLHAR (obrigatório): a pessoa precisa estar OLHANDO DIRETAMENTE PARA A CÂMERA, com os olhos no eixo da lente, contato visual frontal com o observador. É proibido descrever olhar para o lado, olhos desviados, olhando para o chão, para o horizonte ou para objetos; isso deixa a foto artificial. Escreva isso explicitamente no prompt em inglês (ex.: "looking directly at the camera, direct eye contact with the lens").',
    '5. Fotorrealismo: foto de câmera real, full-frame, lente 50mm ou 85mm, f/2.8, luz natural ou de softbox, textura de pele real (poros, sardas, linhas de expressão), cabelo com fios visíveis, roupas com tecido realista; nada de aparência 3D, plástica ou de IA.',
    '6. Enquadramento: proporção 4:3 na horizontal (landscape), retrato de meio corpo ou busto, pessoa centralizada, fundo com profundidade de campo.',
    '7. Uma única pessoa na foto; sem texto, logotipo, marca d\'água, moldura, colagem ou múltiplos painéis.',
    '8. Roupa, acessórios e cenário coerentes com idade, profissão, hobbies, clima e localização da pessoa.',
    '9. Expressão natural e espontânea, com contato visual direto com a câmera; sem pose de banco de imagens exagerada e sem olhar perdido para o lado.',
    avoid.length
      ? `10. NÃO repita estas combinações já geradas (etnia / cenário): ${avoid.join(' | ')}`
      : '10. Capriche na variedade: esta é a primeira geração.',
    '',
    'FORMATO DE SAÍDA (JSON)',
    '{"prompt": "prompt final em inglês (inclua olhar direto para a câmera)", "negative_prompt": "o que evitar, em inglês", "resumo": "1-2 frases em português do Brasil descrevendo a foto", "etnia": "recorte étnico/tom de pele em português", "cenario": "cenário em português"}',
  ].join('\n')

  const chat = await client.chatCompletion({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.95,
    json: true,
  })

  if (!chat.ok || !chat.content) {
    return empty(chat.message || 'A LLM não retornou conteúdo.')
  }

  const parsed = extractJsonObject(chat.content)
  if (!parsed) {
    return empty('Não foi possível interpretar o JSON retornado pela LLM.')
  }

  const enforced = enforcePromptRules(
    String(parsed.prompt ?? ''),
    String(parsed.negative_prompt ?? ''),
  )
  const prompt = enforced.prompt
  if (prompt.length < 40) {
    return empty('A LLM não retornou um prompt de imagem válido.')
  }

  return {
    ok: true,
    prompt,
    negativePrompt: enforced.negative,
    summary: collapse(String(parsed.resumo ?? '')),
    ethnicity: collapse(String(parsed.etnia ?? '')),
    scenario: collapse(String(parsed.cenario ?? '')) || PERSONA_IMAGE_SCENARIO_LABELS[scenario],
    aspectRatio: '4:3',
    message: 'Prompt de imagem gerado.',
  }
}

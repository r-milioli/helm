import { useEffect, useState, type ChangeEvent } from 'react'
import { Modal } from '../components/ui/Modal'
import { useApp } from '../context/AppContext'
import { helm } from '../lib/helm'
import type { Persona } from '../lib/types'

type PersonaForm = Omit<Persona, 'created_at' | 'updated_at'>
type PersonaGenderSeed = 'homem' | 'mulher'
type PersonaImageScenario =
  | 'aleatorio'
  | 'estudio'
  | 'urbano'
  | 'natureza'
  | 'trabalho'
  | 'casa'
  | 'viagem'
  | 'cafe'
  | 'esporte'

const IMAGE_SCENARIOS: Array<{ value: PersonaImageScenario; label: string }> = [
  { value: 'aleatorio', label: 'Aleatório (variado)' },
  { value: 'estudio', label: 'Estúdio' },
  { value: 'urbano', label: 'Rua / cidade' },
  { value: 'natureza', label: 'Natureza / parque' },
  { value: 'trabalho', label: 'Ambiente de trabalho' },
  { value: 'casa', label: 'Casa / cotidiano' },
  { value: 'viagem', label: 'Viagem / ponto turístico' },
  { value: 'cafe', label: 'Café / restaurante' },
  { value: 'esporte', label: 'Esporte / atividade física' },
]
type PersonaSectionId =
  | 'identification'
  | 'personal'
  | 'work_education'
  | 'family'
  | 'contact'
  | 'interests'
  | 'life_events'
  | 'privacy'

const emptyForm: PersonaForm = {
  id: '',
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

type FieldDef = {
  key: keyof PersonaForm
  label: string
  full?: boolean
  multiline?: boolean
  type?: string
  placeholder?: string
}

type SectionDef = {
  id: PersonaSectionId
  title: string
  fields: FieldDef[]
}

const sections: SectionDef[] = [
  {
    id: 'identification',
    title: '1. Identificação',
    fields: [
      { key: 'full_name', label: 'Nome e sobrenome', full: true },
      { key: 'username', label: 'Nome de usuário (@)', placeholder: '@usuario' },
      { key: 'phone', label: 'Número de telefone', type: 'tel', placeholder: '+55 11 99999-9999' },
      { key: 'profile_photo', label: 'Foto de perfil (URL ou caminho)' },
      { key: 'cover_photo', label: 'Foto de capa (URL ou caminho)' },
      { key: 'bio', label: 'Biografia curta', full: true, multiline: true },
    ],
  },
  {
    id: 'personal',
    title: '2. Informações pessoais',
    fields: [
      { key: 'birth_date', label: 'Data de nascimento', type: 'date' },
      { key: 'gender', label: 'Gênero' },
      { key: 'languages', label: 'Idiomas' },
      { key: 'hometown', label: 'Cidade natal' },
      { key: 'current_city', label: 'Cidade atual' },
      { key: 'marital_status', label: 'Estado civil (opcional)' },
      { key: 'nationality', label: 'Nacionalidade', full: true },
    ],
  },
  {
    id: 'work_education',
    title: '3. Trabalho e educação',
    fields: [
      { key: 'current_job', label: 'Emprego atual' },
      { key: 'role', label: 'Cargo ou função' },
      { key: 'company', label: 'Empresa ou instituição' },
      { key: 'work_period', label: 'Período de trabalho' },
      { key: 'previous_experience', label: 'Experiências anteriores', full: true, multiline: true },
      { key: 'work_description', label: 'Descrição das atividades', full: true, multiline: true },
      { key: 'elementary_school', label: 'Ensino fundamental' },
      { key: 'high_school', label: 'Ensino médio' },
      { key: 'university', label: 'Faculdade ou universidade' },
      { key: 'technical_courses', label: 'Cursos técnicos' },
      { key: 'postgraduate', label: 'Pós-graduação' },
      { key: 'specializations', label: 'Especializações' },
      {
        key: 'education_institutions',
        label: 'Instituições de ensino',
        full: true,
        multiline: true,
      },
    ],
  },
  {
    id: 'family',
    title: '4. Família e relacionamentos',
    fields: [
      { key: 'spouse', label: 'Cônjuge ou parceiro(a)' },
      { key: 'children', label: 'Filhos (opcional)' },
      { key: 'parents', label: 'Pais (opcional)' },
      { key: 'siblings', label: 'Irmãos (opcional)' },
      { key: 'other_family', label: 'Outros familiares', full: true, multiline: true },
      { key: 'important_people', label: 'Pessoas importantes', full: true, multiline: true },
    ],
  },
  {
    id: 'contact',
    title: '5. Informações de contato',
    fields: [
      { key: 'email', label: 'E-mail', type: 'email' },
      { key: 'personal_site', label: 'Site pessoal' },
      { key: 'instagram', label: 'Instagram' },
      { key: 'other_social', label: 'Outras redes sociais', full: true, multiline: true },
      { key: 'external_links', label: 'Links externos', full: true, multiline: true },
      { key: 'other_contact', label: 'Outros meios de contato', full: true },
    ],
  },
  {
    id: 'interests',
    title: '6. Interesses e características',
    fields: [
      { key: 'favorite_music', label: 'Músicas favoritas', multiline: true },
      { key: 'favorite_artists', label: 'Artistas e bandas', multiline: true },
      { key: 'favorite_movies', label: 'Filmes favoritos', multiline: true },
      { key: 'favorite_series', label: 'Séries favoritas', multiline: true },
      { key: 'favorite_books', label: 'Livros favoritos', multiline: true },
      { key: 'favorite_authors', label: 'Autores favoritos', multiline: true },
      { key: 'sports', label: 'Esportes' },
      { key: 'physical_activities', label: 'Atividades físicas' },
      { key: 'hobbies', label: 'Hobbies' },
      { key: 'travel', label: 'Viagens' },
      { key: 'photography', label: 'Fotografia' },
      { key: 'technology', label: 'Tecnologia' },
      { key: 'games', label: 'Games' },
      { key: 'other_interests', label: 'Outros interesses' },
      { key: 'about_you', label: 'Descrição sobre você', full: true, multiline: true },
      { key: 'favorite_quotes', label: 'Frases favoritas', full: true, multiline: true },
      { key: 'personal_citations', label: 'Citações pessoais', full: true, multiline: true },
      { key: 'interest_pages', label: 'Páginas de interesse', full: true, multiline: true },
      { key: 'relevant_groups', label: 'Grupos relevantes', full: true, multiline: true },
    ],
  },
  {
    id: 'life_events',
    title: '7. Acontecimentos importantes',
    fields: [
      {
        key: 'life_events',
        label:
          'Eventos (emprego, formatura, casamento, filhos, mudanças, conquistas, viagens, projetos…)',
        full: true,
        multiline: true,
      },
    ],
  },
  {
    id: 'privacy',
    title: '8. Configurações complementares',
    fields: [
      {
        key: 'privacy_notes',
        label:
          'Notas de privacidade, visibilidade, marcações, 2FA e segurança da conta',
        full: true,
        multiline: true,
      },
    ],
  },
]

const AGE_PRESETS = [18, 20, 25, 30, 35, 40, 45, 50, 51, 55, 60]

function personaToForm(p: Persona): PersonaForm {
  return {
    ...emptyForm,
    id: p.id,
    full_name: p.full_name,
    username: p.username,
    profile_photo: p.profile_photo,
    cover_photo: p.cover_photo,
    bio: p.bio,
    birth_date: p.birth_date,
    gender: p.gender,
    languages: p.languages,
    hometown: p.hometown,
    current_city: p.current_city,
    marital_status: p.marital_status,
    nationality: p.nationality,
    current_job: p.current_job,
    role: p.role,
    company: p.company,
    work_period: p.work_period,
    previous_experience: p.previous_experience,
    work_description: p.work_description,
    elementary_school: p.elementary_school,
    high_school: p.high_school,
    university: p.university,
    technical_courses: p.technical_courses,
    postgraduate: p.postgraduate,
    specializations: p.specializations,
    education_institutions: p.education_institutions,
    spouse: p.spouse,
    children: p.children,
    parents: p.parents,
    siblings: p.siblings,
    other_family: p.other_family,
    important_people: p.important_people,
    email: p.email,
    phone: p.phone,
    personal_site: p.personal_site,
    instagram: p.instagram,
    other_social: p.other_social,
    external_links: p.external_links,
    other_contact: p.other_contact,
    favorite_music: p.favorite_music,
    favorite_artists: p.favorite_artists,
    favorite_movies: p.favorite_movies,
    favorite_series: p.favorite_series,
    favorite_books: p.favorite_books,
    favorite_authors: p.favorite_authors,
    sports: p.sports,
    physical_activities: p.physical_activities,
    hobbies: p.hobbies,
    travel: p.travel,
    photography: p.photography,
    technology: p.technology,
    games: p.games,
    other_interests: p.other_interests,
    about_you: p.about_you,
    favorite_quotes: p.favorite_quotes,
    personal_citations: p.personal_citations,
    interest_pages: p.interest_pages,
    relevant_groups: p.relevant_groups,
    life_events: p.life_events,
    privacy_notes: p.privacy_notes,
    image_prompt: p.image_prompt ?? '',
  }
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

export function PersonasPage() {
  const { toast } = useApp()
  const [personas, setPersonas] = useState<Persona[]>([])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<PersonaForm>(emptyForm)
  const [seedGender, setSeedGender] = useState<PersonaGenderSeed | ''>('')
  const [seedAge, setSeedAge] = useState('30')
  const [generating, setGenerating] = useState<null | 'all' | PersonaSectionId>(null)
  const [imageScenario, setImageScenario] = useState<PersonaImageScenario>('aleatorio')
  const [generatingImage, setGeneratingImage] = useState(false)
  const [imagePrompt, setImagePrompt] = useState('')
  const [imageNegative, setImageNegative] = useState('')
  const [imageSummary, setImageSummary] = useState('')
  const [imageMeta, setImageMeta] = useState('')
  const [imageAvoid, setImageAvoid] = useState<string[]>([])

  async function load() {
    setPersonas(await helm().db.listPersonas())
  }

  useEffect(() => {
    load().catch((err) => toast('Erro', String(err), 'error'))
  }, [toast])

  const filtered = personas.filter((p) =>
    `${p.full_name} ${p.username} ${p.email} ${p.current_city} ${p.company}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  )

  function startCreate() {
    setForm(emptyForm)
    setSeedGender('')
    setSeedAge('30')
    resetImagePrompt()
    setOpen(true)
  }

  function startEdit(p: Persona) {
    setForm(personaToForm(p))
    const g = p.gender.toLowerCase()
    setSeedGender(g.includes('mulher') || g.includes('femin') ? 'mulher' : g ? 'homem' : '')
    const age = ageFromBirthDate(p.birth_date)
    setSeedAge(age ? String(age) : '30')
    resetImagePrompt(p.image_prompt ?? '')
    setOpen(true)
  }

  function resetImagePrompt(savedPrompt = '') {
    setImagePrompt(savedPrompt)
    setImageNegative('')
    setImageSummary('')
    setImageMeta('')
    setImageAvoid([])
    setImageScenario('aleatorio')
  }

  function setField(key: keyof PersonaForm, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function onFieldChange(key: keyof PersonaForm) {
    return (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setField(key, e.target.value)
    }
  }

  function applyGeneratedFields(fields: Record<string, string>) {
    setForm((prev) => {
      const next = { ...prev }
      for (const [key, value] of Object.entries(fields)) {
        if (key === 'phone' || key === 'profile_photo' || key === 'cover_photo') continue
        if (key in next) {
          ;(next as Record<string, string>)[key] = value
        }
      }
      return next
    })
  }

  async function runGenerate(section?: PersonaSectionId) {
    if (!seedGender) {
      toast('Sexo obrigatório', 'Escolha homem ou mulher antes de gerar com IA.', 'warning')
      return
    }
    const age = Number(seedAge)
    if (!Number.isFinite(age) || age < 18 || age > 100) {
      toast('Idade inválida', 'Informe uma idade entre 18 e 100.', 'warning')
      return
    }

    setGenerating(section || 'all')
    try {
      const current: Record<string, string> = {}
      for (const [k, v] of Object.entries(form)) {
        if (k === 'id') continue
        if (String(v || '').trim()) current[k] = String(v)
      }

      const result = await helm().llm.generatePersona({
        gender: seedGender,
        age,
        section,
        current,
      })

      if (!result.ok) {
        toast('Falha na geração', result.message, 'error')
        return
      }

      applyGeneratedFields(result.fields)
      toast('IA', result.message)
    } catch (err) {
      toast('Erro na IA', String(err), 'error')
    } finally {
      setGenerating(null)
    }
  }

  async function runGenerateImagePrompt() {
    if (generatingImage || busy) return
    const filled = Object.entries(form).filter(
      ([key, value]) => key !== 'id' && String(value || '').trim(),
    )
    if (filled.length === 0) {
      toast(
        'Dados insuficientes',
        'Preencha alguns campos da Perssona antes de gerar o prompt de imagem.',
        'warning',
      )
      return
    }

    setGeneratingImage(true)
    try {
      const persona: Record<string, string> = {}
      for (const [key, value] of Object.entries(form)) {
        if (key === 'id') continue
        persona[key] = String(value ?? '')
      }

      const result = await helm().llm.generatePersonaImagePrompt({
        persona,
        scenario: imageScenario,
        gender: effectiveGender,
        age: effectiveAge,
        avoid: imageAvoid,
      })

      if (!result.ok) {
        toast('Falha ao gerar prompt', result.message, 'error')
        return
      }

      setImagePrompt(result.prompt)
      setImageNegative(result.negativePrompt)
      setImageSummary(result.summary)
      setImageMeta(
        [result.ethnicity, result.scenario].filter(Boolean).join(' · ') +
          (result.aspectRatio ? ` · ${result.aspectRatio}` : ''),
      )
      const combo = [result.ethnicity, result.scenario].filter(Boolean).join(' / ')
      if (combo) setImageAvoid((prev) => [...prev.slice(-7), combo])
      toast('Prompt gerado', result.summary || 'Prompt de imagem pronto para copiar.')
    } catch (err) {
      toast('Erro na IA', String(err), 'error')
    } finally {
      setGeneratingImage(false)
    }
  }

  async function copyImagePrompt() {
    if (!imagePrompt) return
    try {
      await navigator.clipboard.writeText(imagePrompt)
      toast('Prompt copiado', 'Apenas o prompt positivo foi copiado.')
    } catch {
      toast('Não foi possível copiar', 'Selecione o texto e copie manualmente.', 'error')
    }
  }

  async function copyImageNegativePrompt() {
    if (!imageNegative) return
    try {
      await navigator.clipboard.writeText(imageNegative)
      toast('Prompt negativo copiado', 'Cole no campo de negative prompt do gerador.')
    } catch {
      toast('Não foi possível copiar', 'Selecione o texto e copie manualmente.', 'error')
    }
  }

  async function saveImagePrompt() {
    if (!imagePrompt.trim()) return
    const label = form.full_name.trim() || form.username.trim()
    if (!label) {
      toast(
        'Salve a Perssona primeiro',
        'Informe ao menos o nome ou o @ antes de gravar o prompt.',
        'warning',
      )
      return
    }
    try {
      const saved = await helm().db.upsertPersona({ ...form, image_prompt: imagePrompt })
      if (saved?.id) setForm((prev) => ({ ...prev, id: saved.id, image_prompt: imagePrompt }))
      else setForm((prev) => ({ ...prev, image_prompt: imagePrompt }))
      toast('Prompt salvo', 'O prompt de imagem foi gravado na Perssona.')
      await load()
    } catch (err) {
      toast('Erro ao salvar prompt', String(err), 'error')
    }
  }

  async function save() {
    const label = form.full_name.trim() || form.username.trim()
    if (!label) {
      toast('Campo recomendado', 'Informe ao menos o nome ou o @ da Perssona.', 'warning')
      return
    }
    await helm().db.upsertPersona({
      ...form,
      image_prompt: imagePrompt.trim() || form.image_prompt,
    })
    toast('Perssona salva', label)
    setOpen(false)
    await load()
  }

  async function remove(id: string, name: string) {
    if (!confirm(`Excluir Perssona "${name}"?`)) return
    await helm().db.deletePersona(id)
    toast('Perssona excluída', name, 'warning')
    await load()
  }

  const busy = generating !== null
  const formGenderRaw = String(form.gender ?? '').toLowerCase()
  const effectiveGender: 'homem' | 'mulher' | '' =
    formGenderRaw.includes('mulher') || formGenderRaw.includes('femin')
      ? 'mulher'
      : formGenderRaw
        ? 'homem'
        : seedGender
  const effectiveAge = ageFromBirthDate(String(form.birth_date ?? '')) ?? (seedAge ? Number(seedAge) : null)

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Cadastro local</div>
          <h1>Perssonas</h1>
          <p>Perfis pessoais completos usados pela organização — todos os campos são opcionais.</p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={startCreate}>
            Nova Perssona
          </button>
        </div>
      </div>

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Lista de Perssonas</h2>
            <p className="panel-sub">{filtered.length} registro(s)</p>
          </div>
          <label className="search-wrap">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar Perssona..."
            />
          </label>
        </div>
        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div className="empty">Nenhuma Perssona encontrada.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Idade</th>
                  <th>Gênero</th>
                  <th>Cidade</th>
                  <th>Contato</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const label = p.full_name || p.username || 'Sem nome'
                  const age = ageFromBirthDate(p.birth_date)
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{label}</strong>
                        {p.bio ? <div className="muted tiny">{p.bio}</div> : null}
                      </td>
                      <td>{age != null ? `${age} anos` : '—'}</td>
                      <td>{p.gender || '—'}</td>
                      <td>{p.current_city || '—'}</td>
                      <td>{p.email || p.phone || p.instagram || '—'}</td>
                      <td>
                        <div className="row-actions">
                          <button className="btn btn-secondary btn-sm" onClick={() => startEdit(p)}>
                            Editar
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => remove(p.id, label)}
                          >
                            Excluir
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {open ? (
        <Modal
          title={form.id ? 'Editar Perssona' : 'Nova Perssona'}
          wide
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={save} disabled={busy}>
                Salvar
              </button>
            </>
          }
        >
          <div className="persona-form">
            <div className="ai-seed-bar">
              <div className="ai-seed-copy">
                <strong>Gerar com IA</strong>
                <span className="muted">
                  Escolha sexo e idade. Telefone e fotos ficam vazios. Demais campos são preenchidos
                  de forma única.
                </span>
              </div>
              <div className="ai-seed-controls">
                <div className="form-field">
                  <label>Sexo</label>
                  <select
                    className="field"
                    value={seedGender}
                    disabled={busy}
                    onChange={(e) => setSeedGender(e.target.value as PersonaGenderSeed | '')}
                  >
                    <option value="">Selecionar…</option>
                    <option value="homem">Homem</option>
                    <option value="mulher">Mulher</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>Idade</label>
                  <div className="age-row">
                    <select
                      className="field"
                      value={AGE_PRESETS.includes(Number(seedAge)) ? seedAge : ''}
                      disabled={busy}
                      onChange={(e) => {
                        if (e.target.value) setSeedAge(e.target.value)
                      }}
                    >
                      <option value="">Custom</option>
                      {AGE_PRESETS.map((age) => (
                        <option key={age} value={String(age)}>
                          {age} anos
                        </option>
                      ))}
                    </select>
                    <input
                      className="field age-input"
                      type="number"
                      min={18}
                      max={100}
                      value={seedAge}
                      disabled={busy}
                      onChange={(e) => setSeedAge(e.target.value)}
                      aria-label="Idade em anos"
                    />
                  </div>
                </div>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void runGenerate()}
                >
                  {generating === 'all' ? 'Gerando…' : 'Gerar Perssona completa'}
                </button>
              </div>
            </div>

            {sections.map((section) => (
              <section key={section.id} className="form-section">
                <div className="form-section-head">
                  <h4 className="form-section-title">{section.title}</h4>
                  <button
                    type="button"
                    className="icon-btn section-ai-btn"
                    title={`Gerar seção: ${section.title}`}
                    disabled={busy}
                    onClick={() => void runGenerate(section.id)}
                  >
                    {generating === section.id ? '…' : '◎'}
                  </button>
                </div>
                <div className="form-grid">
                  {section.fields.map((field) => (
                    <div
                      key={field.key}
                      className={`form-field${field.full ? ' full' : ''}`}
                    >
                      <label>{field.label}</label>
                      {field.multiline ? (
                        <textarea
                          className="textarea"
                          value={String(form[field.key] ?? '')}
                          onChange={onFieldChange(field.key)}
                          placeholder={field.placeholder}
                          rows={3}
                          disabled={busy}
                        />
                      ) : (
                        <input
                          className="field"
                          type={field.type || 'text'}
                          value={String(form[field.key] ?? '')}
                          onChange={onFieldChange(field.key)}
                          placeholder={field.placeholder}
                          disabled={busy}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}

            <section className="form-section image-prompt-section">
              <div className="form-section-head">
                <div>
                  <h4 className="form-section-title">9. Prompt de imagem (foto realista 4:3)</h4>
                  <p className="panel-sub" style={{ margin: 0 }}>
                    A IA lê todos os dados desta Perssona e escreve um prompt de foto realista,
                    respeitando sexo e idade.
                  </p>
                </div>
              </div>

              <div className="image-prompt-controls">
                <div className="form-field">
                  <label>Cenário</label>
                  <select
                    className="field"
                    value={imageScenario}
                    disabled={generatingImage || busy}
                    onChange={(e) => setImageScenario(e.target.value as PersonaImageScenario)}
                  >
                    {IMAGE_SCENARIOS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={generatingImage || busy}
                  onClick={() => void runGenerateImagePrompt()}
                >
                  {generatingImage ? 'Gerando…' : 'Gerar prompt de imagem'}
                </button>
              </div>

              <p className="field-hint">
                Sexo: {effectiveGender || 'não informado'} · Idade:{' '}
                {effectiveAge ?? 'não informada'} · Etnia e cenário variam a cada geração. A IA
                sempre pede <strong>contato visual direto com a câmera</strong>, foto realista e
                proporção 4:3. O prompt sai em inglês, pronto para colar no gerador de imagens.
              </p>

              <div className="form-field" style={{ marginTop: 12 }}>
                <label>Prompt gerado</label>
                <textarea
                  className="textarea image-prompt-text"
                  readOnly
                  value={imagePrompt}
                  placeholder="Clique em “Gerar prompt de imagem” para criar o prompt com base nos dados da Perssona."
                />
              </div>

              {imageMeta ? <p className="field-hint">{imageMeta}</p> : null}
              {imageSummary ? <p className="field-hint">{imageSummary}</p> : null}

              {imageNegative ? (
                <div className="form-field" style={{ marginTop: 10 }}>
                  <label>Prompt negativo (opcional)</label>
                  <textarea className="textarea image-prompt-negative" readOnly value={imageNegative} />
                  <div className="image-prompt-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void copyImageNegativePrompt()}
                    >
                      Copiar prompt negativo
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="image-prompt-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!imagePrompt}
                  onClick={() => void copyImagePrompt()}
                >
                  Copiar prompt
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!imagePrompt || generatingImage}
                  onClick={() => void saveImagePrompt()}
                >
                  Salvar prompt na Perssona
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={!imagePrompt || generatingImage}
                  onClick={() => void runGenerateImagePrompt()}
                >
                  Gerar outra variação
                </button>
                {imagePrompt ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setImagePrompt('')
                      setImageNegative('')
                      setImageSummary('')
                      setImageMeta('')
                      setForm((prev) => ({ ...prev, image_prompt: '' }))
                    }}
                  >
                    Limpar
                  </button>
                ) : null}
              </div>
            </section>
          </div>
        </Modal>
      ) : null}
    </>
  )
}

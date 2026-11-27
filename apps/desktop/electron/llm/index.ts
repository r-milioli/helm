export type LlmProvider = 'openai' | 'openrouter'

export interface LlmModel {
  id: string
  name: string
  ownedBy?: string
  contextLength?: number
}

export interface LlmConfig {
  provider: LlmProvider
  openaiApiKey: string
  openrouterApiKey: string
  openaiModel: string
  openrouterModel: string
  openaiConnected: boolean
  openrouterConnected: boolean
}

export interface LlmTestResult {
  ok: boolean
  provider: LlmProvider
  message: string
  modelCount: number
  latencyMs: number
}

export interface LlmListModelsResult {
  ok: boolean
  provider: LlmProvider
  models: LlmModel[]
  message: string
}

export interface LlmChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LlmChatResult {
  ok: boolean
  provider: LlmProvider
  model: string
  content: string
  message: string
}

const OPENAI_BASE = 'https://api.openai.com/v1'
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'

const DEFAULT_CONFIG: LlmConfig = {
  provider: 'openai',
  openaiApiKey: '',
  openrouterApiKey: '',
  openaiModel: '',
  openrouterModel: '',
  openaiConnected: false,
  openrouterConnected: false,
}

function asProvider(value: unknown): LlmProvider {
  return value === 'openrouter' ? 'openrouter' : 'openai'
}

function asBool(value: unknown): boolean {
  return value === true || value === 'true'
}

export function configFromSettings(settings: Record<string, string>): LlmConfig {
  const provider = asProvider(settings.llm_provider)
  const legacyConnected = asBool(settings.llm_connected)
  const openaiConnected =
    settings.llm_openai_connected !== undefined
      ? asBool(settings.llm_openai_connected)
      : provider === 'openai' && legacyConnected
  const openrouterConnected =
    settings.llm_openrouter_connected !== undefined
      ? asBool(settings.llm_openrouter_connected)
      : provider === 'openrouter' && legacyConnected

  return {
    provider,
    openaiApiKey: settings.llm_openai_api_key || '',
    openrouterApiKey: settings.llm_openrouter_api_key || '',
    openaiModel: settings.llm_openai_model || '',
    openrouterModel: settings.llm_openrouter_model || '',
    openaiConnected,
    openrouterConnected,
  }
}

export function settingsFromConfig(cfg: Partial<LlmConfig>): Record<string, string> {
  const out: Record<string, string> = {}
  if (cfg.provider !== undefined) out.llm_provider = cfg.provider
  if (cfg.openaiApiKey !== undefined) out.llm_openai_api_key = cfg.openaiApiKey
  if (cfg.openrouterApiKey !== undefined) out.llm_openrouter_api_key = cfg.openrouterApiKey
  if (cfg.openaiModel !== undefined) out.llm_openai_model = cfg.openaiModel
  if (cfg.openrouterModel !== undefined) out.llm_openrouter_model = cfg.openrouterModel
  if (cfg.openaiConnected !== undefined) {
    out.llm_openai_connected = cfg.openaiConnected ? 'true' : 'false'
  }
  if (cfg.openrouterConnected !== undefined) {
    out.llm_openrouter_connected = cfg.openrouterConnected ? 'true' : 'false'
  }
  // Compatibilidade: llm_connected reflete o provedor ativo.
  if (
    cfg.provider !== undefined &&
    cfg.openaiConnected !== undefined &&
    cfg.openrouterConnected !== undefined
  ) {
    const activeConnected =
      cfg.provider === 'openrouter' ? cfg.openrouterConnected : cfg.openaiConnected
    out.llm_connected = activeConnected ? 'true' : 'false'
  }
  return out
}

export function connectedForProvider(cfg: LlmConfig, provider = cfg.provider): boolean {
  return provider === 'openrouter' ? cfg.openrouterConnected : cfg.openaiConnected
}

function apiKeyFor(cfg: LlmConfig, provider = cfg.provider): string {
  return provider === 'openrouter' ? cfg.openrouterApiKey.trim() : cfg.openaiApiKey.trim()
}

function baseUrlFor(provider: LlmProvider): string {
  return provider === 'openrouter' ? OPENROUTER_BASE : OPENAI_BASE
}

function headersFor(provider: LlmProvider, apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  }
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://helm.local'
    headers['X-Title'] = 'Helm'
  }
  return headers
}

function normalizeOpenAiModels(payload: unknown): LlmModel[] {
  const data = (payload as { data?: unknown })?.data
  if (!Array.isArray(data)) return []
  const models: LlmModel[] = []
  for (const item of data) {
    const row = item as { id?: string; owned_by?: string }
    const id = String(row.id || '').trim()
    if (!id) continue
    models.push({
      id,
      name: id,
      ownedBy: row.owned_by ? String(row.owned_by) : undefined,
    })
  }
  return models.sort((a, b) => a.id.localeCompare(b.id))
}

function normalizeOpenRouterModels(payload: unknown): LlmModel[] {
  const data = (payload as { data?: unknown })?.data
  if (!Array.isArray(data)) return []
  const models: LlmModel[] = []
  for (const item of data) {
    const row = item as {
      id?: string
      name?: string
      context_length?: number
    }
    const id = String(row.id || '').trim()
    if (!id) continue
    models.push({
      id,
      name: String(row.name || id).trim() || id,
      contextLength:
        typeof row.context_length === 'number' ? row.context_length : undefined,
    })
  }
  return models.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

async function fetchModels(provider: LlmProvider, apiKey: string): Promise<LlmListModelsResult> {
  if (!apiKey) {
    return {
      ok: false,
      provider,
      models: [],
      message: 'Informe a chave de API para continuar.',
    }
  }

  try {
    const res = await fetch(`${baseUrlFor(provider)}/models`, {
      method: 'GET',
      headers: headersFor(provider, apiKey),
    })
    const text = await res.text()
    let parsed: unknown = null
    try {
      parsed = text ? JSON.parse(text) : null
    } catch {
      parsed = null
    }

    if (!res.ok) {
      const errObj = parsed as { error?: { message?: string }; message?: string } | null
      const detail =
        errObj?.error?.message || errObj?.message || text.slice(0, 180) || res.statusText
      return {
        ok: false,
        provider,
        models: [],
        message: `Falha ao listar modelos (${res.status}): ${detail}`,
      }
    }

    const models =
      provider === 'openrouter'
        ? normalizeOpenRouterModels(parsed)
        : normalizeOpenAiModels(parsed)

    return {
      ok: true,
      provider,
      models,
      message:
        models.length > 0
          ? `${models.length} modelos disponíveis`
          : 'Conectado, mas nenhum modelo foi retornado.',
    }
  } catch (err) {
    return {
      ok: false,
      provider,
      models: [],
      message: err instanceof Error ? err.message : String(err),
    }
  }
}

export class LlmClient {
  private config: LlmConfig = { ...DEFAULT_CONFIG }

  setConfig(partial: Partial<LlmConfig>) {
    this.config = { ...this.config, ...partial }
  }

  loadFromSettings(settings: Record<string, string>) {
    this.config = configFromSettings(settings)
  }

  getConfig(): LlmConfig {
    return { ...this.config }
  }

  getPublicStatus() {
    const cfg = this.getConfig()
    const key = apiKeyFor(cfg)
    return {
      provider: cfg.provider,
      hasApiKey: Boolean(key),
      connected: connectedForProvider(cfg),
      openaiConnected: cfg.openaiConnected,
      openrouterConnected: cfg.openrouterConnected,
      model: cfg.provider === 'openrouter' ? cfg.openrouterModel : cfg.openaiModel,
      openaiModel: cfg.openaiModel,
      openrouterModel: cfg.openrouterModel,
    }
  }

  async testConnection(override?: {
    provider?: LlmProvider
    apiKey?: string
  }): Promise<LlmTestResult> {
    const provider = override?.provider ?? this.config.provider
    const apiKey = (override?.apiKey ?? apiKeyFor(this.config, provider)).trim()
    const started = Date.now()
    const listed = await fetchModels(provider, apiKey)
    return {
      ok: listed.ok,
      provider,
      message: listed.message,
      modelCount: listed.models.length,
      latencyMs: Date.now() - started,
    }
  }

  async listModels(override?: {
    provider?: LlmProvider
    apiKey?: string
  }): Promise<LlmListModelsResult> {
    const provider = override?.provider ?? this.config.provider
    const apiKey = (override?.apiKey ?? apiKeyFor(this.config, provider)).trim()
    return fetchModels(provider, apiKey)
  }

  async chatCompletion(input: {
    messages: LlmChatMessage[]
    temperature?: number
    json?: boolean
    model?: string
  }): Promise<LlmChatResult> {
    const provider = this.config.provider
    const apiKey = apiKeyFor(this.config, provider)
    const model =
      (input.model ||
        (provider === 'openrouter' ? this.config.openrouterModel : this.config.openaiModel) ||
        '').trim()

    if (!apiKey) {
      return {
        ok: false,
        provider,
        model,
        content: '',
        message: 'Informe a chave de API da LLM em Configurações.',
      }
    }
    if (!model) {
      return {
        ok: false,
        provider,
        model: '',
        content: '',
        message: 'Selecione um modelo de LLM em Configurações.',
      }
    }
    if (!connectedForProvider(this.config, provider)) {
      return {
        ok: false,
        provider,
        model,
        content: '',
        message: 'Conecte a LLM em Configurações antes de gerar.',
      }
    }

    const body: Record<string, unknown> = {
      model,
      messages: input.messages,
      temperature: input.temperature ?? 0.8,
    }
    if (input.json) {
      body.response_format = { type: 'json_object' }
    }

    try {
      const res = await fetch(`${baseUrlFor(provider)}/chat/completions`, {
        method: 'POST',
        headers: {
          ...headersFor(provider, apiKey),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })
      const text = await res.text()
      let parsed: unknown = null
      try {
        parsed = text ? JSON.parse(text) : null
      } catch {
        parsed = null
      }

      if (!res.ok) {
        // Alguns modelos OpenRouter não aceitam response_format; tenta sem.
        if (input.json && res.status === 400) {
          return this.chatCompletion({ ...input, json: false })
        }
        const errObj = parsed as { error?: { message?: string }; message?: string } | null
        const detail =
          errObj?.error?.message || errObj?.message || text.slice(0, 220) || res.statusText
        return {
          ok: false,
          provider,
          model,
          content: '',
          message: `Falha na geração (${res.status}): ${detail}`,
        }
      }

      const content = String(
        (parsed as { choices?: Array<{ message?: { content?: string } }> })?.choices?.[0]
          ?.message?.content || '',
      ).trim()

      if (!content) {
        return {
          ok: false,
          provider,
          model,
          content: '',
          message: 'A LLM respondeu sem conteúdo.',
        }
      }

      return {
        ok: true,
        provider,
        model,
        content,
        message: 'ok',
      }
    } catch (err) {
      return {
        ok: false,
        provider,
        model,
        content: '',
        message: err instanceof Error ? err.message : String(err),
      }
    }
  }
}

export const llmClient = new LlmClient()

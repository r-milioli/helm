import { useEffect, useMemo, useState } from 'react'
import { SearchableSelect } from '../components/ui/SearchableSelect'
import { useApp } from '../context/AppContext'
import { helm } from '../lib/helm'

type LlmProvider = 'openai' | 'openrouter'

interface LlmModelOption {
  id: string
  name: string
  ownedBy?: string
  contextLength?: number
}

function providerLabel(provider: LlmProvider) {
  return provider === 'openai' ? 'OpenAI' : 'OpenRouter'
}

export function SettingsPage() {
  const { toast, refreshConnection, settings, reloadSettings, theme, setTheme } = useApp()
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState('53200')
  const [basePath, setBasePath] = useState('/api/v2')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [version, setVersion] = useState('')

  const [llmProvider, setLlmProvider] = useState<LlmProvider>('openai')
  const [openaiKey, setOpenaiKey] = useState('')
  const [openrouterKey, setOpenrouterKey] = useState('')
  const [openaiModel, setOpenaiModel] = useState('')
  const [openrouterModel, setOpenrouterModel] = useState('')
  const [openaiConnected, setOpenaiConnected] = useState(false)
  const [openrouterConnected, setOpenrouterConnected] = useState(false)
  const [models, setModels] = useState<LlmModelOption[]>([])
  const [loadingModels, setLoadingModels] = useState(false)
  const [connectingLlm, setConnectingLlm] = useState(false)
  const [savingLlm, setSavingLlm] = useState(false)

  useEffect(() => {
    setHost(settings.host || '127.0.0.1')
    setPort(settings.port || '53200')
    setBasePath(settings.basePath || '/api/v2')

    const provider: LlmProvider =
      settings.llm_provider === 'openrouter' ? 'openrouter' : 'openai'
    setLlmProvider(provider)
    setOpenaiKey(settings.llm_openai_api_key || '')
    setOpenrouterKey(settings.llm_openrouter_api_key || '')
    setOpenaiModel(settings.llm_openai_model || '')
    setOpenrouterModel(settings.llm_openrouter_model || '')

    const legacy = settings.llm_connected === 'true'
    const openaiConn =
      settings.llm_openai_connected !== undefined
        ? settings.llm_openai_connected === 'true'
        : provider === 'openai' && legacy
    const openrouterConn =
      settings.llm_openrouter_connected !== undefined
        ? settings.llm_openrouter_connected === 'true'
        : provider === 'openrouter' && legacy

    setOpenaiConnected(openaiConn)
    setOpenrouterConnected(openrouterConn)
  }, [settings])

  useEffect(() => {
    ;(async () => {
      try {
        setVersion(await helm().app.getVersion())
      } catch {
        setVersion('dev')
      }
    })()
  }, [])

  const activeApiKey = llmProvider === 'openrouter' ? openrouterKey : openaiKey
  const activeModel = llmProvider === 'openrouter' ? openrouterModel : openaiModel
  const llmConnected =
    llmProvider === 'openrouter' ? openrouterConnected : openaiConnected
  const activeProvider: LlmProvider =
    settings.llm_provider === 'openrouter' ? 'openrouter' : 'openai'
  const activeProviderLabel = providerLabel(activeProvider)
  const activeProviderConnected =
    activeProvider === 'openrouter' ? openrouterConnected : openaiConnected

  const modelOptions = useMemo(
    () =>
      models.map((m) => ({
        value: m.id,
        label: m.name || m.id,
        hint:
          m.contextLength != null
            ? `${m.contextLength.toLocaleString('pt-BR')} ctx`
            : m.ownedBy || undefined,
      })),
    [models],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!llmConnected || !activeApiKey.trim()) {
        setModels([])
        return
      }
      setLoadingModels(true)
      try {
        const result = await helm().llm.listModels({
          provider: llmProvider,
          apiKey: activeApiKey.trim(),
        })
        if (cancelled) return
        if (!result.ok) {
          setModels([])
          toast('Não foi possível listar modelos', result.message, 'error')
          return
        }
        setModels(result.models)
      } catch (err) {
        if (!cancelled) {
          setModels([])
          toast('Erro ao listar modelos', String(err), 'error')
        }
      } finally {
        if (!cancelled) setLoadingModels(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [llmConnected, llmProvider, activeApiKey, toast])

  async function save() {
    setSaving(true)
    try {
      await helm().api.setConfig({
        host,
        port: Number(port),
        basePath,
      })
      await helm().db.setSettings({
        host,
        port: String(port),
        basePath,
        language: 'pt-BR',
      })
      await reloadSettings()
      toast('Configurações salvas', `${host}:${port}${basePath}`)
    } catch (err) {
      toast('Erro ao salvar', String(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  async function test() {
    setTesting(true)
    try {
      await helm().api.setConfig({
        host,
        port: Number(port),
        basePath,
      })
      const result = await refreshConnection()
      toast(
        result.ok ? 'Conexão OK' : 'Falha na conexão',
        result.message,
        result.ok ? 'success' : 'error',
      )
      if (result.ok && result.basePath !== undefined) {
        setBasePath(result.basePath === '/' ? '' : result.basePath)
      }
    } finally {
      setTesting(false)
    }
  }

  async function switchProvider(next: LlmProvider) {
    if (next === llmProvider) return
    setModels([])
    setLlmProvider(next)
    try {
      // Troca o provedor ativo, mas preserva chave/modelo/conexão de cada um.
      await helm().llm.saveConfig({
        provider: next,
        openaiApiKey: openaiKey,
        openrouterApiKey: openrouterKey,
        openaiModel,
        openrouterModel,
        openaiConnected,
        openrouterConnected,
      })
      await reloadSettings()
    } catch (err) {
      toast('Erro ao trocar provedor', String(err), 'error')
    }
  }

  async function connectLlm() {
    if (!activeApiKey.trim()) {
      toast('Chave obrigatória', 'Informe a API key do provedor selecionado.', 'warning')
      return
    }
    setConnectingLlm(true)
    try {
      await helm().llm.saveConfig({
        provider: llmProvider,
        openaiApiKey: openaiKey,
        openrouterApiKey: openrouterKey,
        openaiModel,
        openrouterModel,
        openaiConnected,
        openrouterConnected,
      })

      const result = await helm().llm.testConnection({
        provider: llmProvider,
        apiKey: activeApiKey.trim(),
      })

      if (!result.ok) {
        await helm().llm.saveConfig(
          llmProvider === 'openrouter'
            ? { provider: llmProvider, openrouterConnected: false }
            : { provider: llmProvider, openaiConnected: false },
        )
        await reloadSettings()
        toast('Falha na conexão com a LLM', result.message, 'error')
        return
      }

      await helm().llm.saveConfig(
        llmProvider === 'openrouter'
          ? {
              provider: 'openrouter',
              openrouterApiKey: openrouterKey,
              openrouterConnected: true,
            }
          : {
              provider: 'openai',
              openaiApiKey: openaiKey,
              openaiConnected: true,
            },
      )
      await reloadSettings()
      toast(
        'LLM conectada',
        `${providerLabel(llmProvider)}: ${result.modelCount} modelos (${result.latencyMs} ms)`,
      )
    } catch (err) {
      toast('Erro ao conectar LLM', String(err), 'error')
    } finally {
      setConnectingLlm(false)
    }
  }

  async function disconnectLlm() {
    setModels([])
    try {
      await helm().llm.saveConfig(
        llmProvider === 'openrouter'
          ? { provider: 'openrouter', openrouterConnected: false }
          : { provider: 'openai', openaiConnected: false },
      )
      await reloadSettings()
      toast('LLM desconectada', 'A chave permanece salva; reconecte para listar modelos.')
    } catch (err) {
      toast('Erro ao desconectar', String(err), 'error')
    }
  }

  async function saveLlm() {
    setSavingLlm(true)
    try {
      await helm().llm.saveConfig({
        provider: llmProvider,
        openaiApiKey: openaiKey,
        openrouterApiKey: openrouterKey,
        openaiModel,
        openrouterModel,
        openaiConnected,
        openrouterConnected,
      })
      await reloadSettings()
      toast(
        'Configuração de IA salva',
        `${providerLabel(llmProvider)}${activeModel ? ` · ${activeModel}` : ''}`,
      )
    } catch (err) {
      toast('Erro ao salvar IA', String(err), 'error')
    } finally {
      setSavingLlm(false)
    }
  }

  async function onSelectModel(modelId: string) {
    if (llmProvider === 'openrouter') setOpenrouterModel(modelId)
    else setOpenaiModel(modelId)
    try {
      await helm().llm.saveConfig(
        llmProvider === 'openrouter'
          ? {
              provider: 'openrouter',
              openrouterModel: modelId,
              openrouterConnected: true,
            }
          : {
              provider: 'openai',
              openaiModel: modelId,
              openaiConnected: true,
            },
      )
      await reloadSettings()
    } catch (err) {
      toast('Erro ao salvar modelo', String(err), 'error')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Preferências</div>
          <h1>Configurações</h1>
          <p>Conexão com a API local do ixBrowser, inteligência artificial, tema e idioma.</p>
        </div>
        <div className="actions">
          <button className="btn btn-secondary" onClick={test} disabled={testing}>
            {testing ? 'Testando...' : 'Testar conexão'}
          </button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">API ixBrowser</h2>
            <p className="panel-sub">Default: http://127.0.0.1:53200/api/v2</p>
          </div>
        </div>
        <div className="form-grid">
          <div className="form-field">
            <label>Host</label>
            <input className="field" value={host} onChange={(e) => setHost(e.target.value)} />
          </div>
          <div className="form-field">
            <label>Porta</label>
            <input className="field" value={port} onChange={(e) => setPort(e.target.value)} />
          </div>
          <div className="form-field full">
            <label>Base path</label>
            <input
              className="field"
              value={basePath}
              onChange={(e) => setBasePath(e.target.value)}
              placeholder="/api/v2"
            />
            <p className="muted" style={{ margin: '6px 0 0' }}>
              No teste de conexão, o Helm lista os perfis em `/api/v2/profile-list` e tenta a raiz se a rota configurada falhar.
            </p>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Inteligência artificial</h2>
            <p className="panel-sub">
              Só um provedor fica ativo no sistema. Os dois podem permanecer conectados.
            </p>
          </div>
          <span
            className={`status ${activeProviderConnected ? 'status-active' : 'status-pending'}`}
          >
            Ativo: {activeProviderLabel}
            {activeProviderConnected ? ' · conectado' : ' · desconectado'}
          </span>
        </div>

        <div className="form-grid">
          <div className="form-field full">
            <label>Provedor ativo do sistema</label>
            <div className="provider-toggle" role="radiogroup" aria-label="Provedor ativo de LLM">
              <button
                type="button"
                role="radio"
                aria-checked={llmProvider === 'openai'}
                className={`provider-toggle-btn ${llmProvider === 'openai' ? 'active' : ''}`}
                onClick={() => void switchProvider('openai')}
              >
                <span>OpenAI</span>
                {llmProvider === 'openai' ? (
                  <span className="provider-badge">Ativo</span>
                ) : openaiConnected ? (
                  <span className="provider-badge muted">Conectado</span>
                ) : null}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={llmProvider === 'openrouter'}
                className={`provider-toggle-btn ${llmProvider === 'openrouter' ? 'active' : ''}`}
                onClick={() => void switchProvider('openrouter')}
              >
                <span>OpenRouter</span>
                {llmProvider === 'openrouter' ? (
                  <span className="provider-badge">Ativo</span>
                ) : openrouterConnected ? (
                  <span className="provider-badge muted">Conectado</span>
                ) : null}
              </button>
            </div>
            <p className="muted" style={{ margin: '6px 0 0' }}>
              Ao selecionar um provedor, ele vira o único ativo. A chave e o modelo do outro
              continuam salvos.
            </p>
          </div>

          <div className="form-field full">
            <label>API key {providerLabel(llmProvider)}</label>
            <input
              className="field"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={activeApiKey}
              onChange={(e) => {
                const value = e.target.value
                if (llmProvider === 'openrouter') {
                  setOpenrouterKey(value)
                  setOpenrouterConnected(false)
                } else {
                  setOpenaiKey(value)
                  setOpenaiConnected(false)
                }
              }}
              placeholder={llmProvider === 'openai' ? 'sk-...' : 'sk-or-v1-...'}
            />
          </div>

          <div className="form-field full">
            <div className="actions" style={{ justifyContent: 'flex-start', margin: 0 }}>
              <button
                className="btn btn-primary"
                onClick={() => void connectLlm()}
                disabled={connectingLlm || !activeApiKey.trim()}
              >
                {connectingLlm ? 'Conectando…' : llmConnected ? 'Reconectar' : 'Conectar'}
              </button>
              {llmConnected && (
                <button className="btn btn-secondary" onClick={() => void disconnectLlm()}>
                  Desconectar
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => void saveLlm()}
                disabled={savingLlm}
              >
                {savingLlm ? 'Salvando…' : 'Salvar IA'}
              </button>
            </div>
          </div>

          {llmConnected && (
            <div className="form-field full">
              <label>Modelo</label>
              <SearchableSelect
                value={activeModel}
                options={modelOptions}
                loading={loadingModels}
                disabled={loadingModels || models.length === 0}
                placeholder="Selecione um modelo"
                searchPlaceholder="Pesquisar modelo…"
                emptyLabel="Nenhum modelo encontrado para essa pesquisa"
                onChange={onSelectModel}
              />
              <p className="muted" style={{ margin: '6px 0 0' }}>
                {loadingModels
                  ? 'Buscando modelos na API…'
                  : models.length > 0
                    ? `${models.length} modelos carregados de ${providerLabel(llmProvider)}.`
                    : 'Conecte-se para carregar a lista de modelos.'}
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Aparência</h2>
            <p className="panel-sub">Tema e idioma do aplicativo</p>
          </div>
        </div>
        <div className="form-grid">
          <div className="form-field">
            <label>Tema</label>
            <select
              className="field"
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
            >
              <option value="light">Claro</option>
              <option value="dark">Escuro</option>
            </select>
          </div>
          <div className="form-field">
            <label>Idioma</label>
            <input className="field" value="Português (Brasil)" disabled />
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Sobre</h2>
            <p className="panel-sub">Helm desktop fase 1</p>
          </div>
        </div>
        <p className="muted">Versão: {version || '—'}</p>
        <p className="muted">
          Banco local (JSON em userData, schema híbrido da fase 1). Sem cofre de senhas nesta fase.
        </p>
      </section>
    </>
  )
}

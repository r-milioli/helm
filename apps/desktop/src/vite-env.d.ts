/// <reference types="vite/client" />

declare module '*.png' {
  const src: string
  export default src
}

interface HelmApi {
  api: {
    healthCheck: () => Promise<{
      ok: boolean
      url: string
      basePath: string
      message: string
      latencyMs: number
    }>
    rawRequest: (method: string, body?: Record<string, unknown>) => Promise<{
      error: { code: number; message: string }
      data: unknown
      raw: unknown
      ok: boolean
      url: string
      method: string
    }>
    listEndpoints: () => Promise<
      Array<{
        method: string
        category: string
        label: string
        description: string
        sampleBody?: Record<string, unknown>
      }>
    >
    getConfig: () => Promise<{ host: string; port: number; basePath: string }>
    setConfig: (cfg: Record<string, unknown>) => Promise<{ host: string; port: number; basePath: string }>
    call: (method: string, body?: Record<string, unknown>) => Promise<{
      error: { code: number; message: string }
      data: unknown
      raw: unknown
      ok: boolean
      url: string
      method: string
    }>
  }
  db: {
    getSettings: () => Promise<Record<string, string>>
    setSettings: (partial: Record<string, string>) => Promise<Record<string, string>>
    listClients: () => Promise<any[]>
    upsertClient: (input: Record<string, unknown>) => Promise<any>
    deleteClient: (id: string) => Promise<boolean>
    listAccounts: (clientId?: string) => Promise<any[]>
    upsertAccount: (input: Record<string, unknown>) => Promise<any>
    deleteAccount: (id: string) => Promise<boolean>
    listPersonas: () => Promise<any[]>
    upsertPersona: (input: Record<string, unknown>) => Promise<any>
    deletePersona: (id: string) => Promise<boolean>
    listJobs: () => Promise<any[]>
    enqueueJob: (type: string, payload?: Record<string, unknown>) => Promise<any>
  }
  app: {
    getVersion: () => Promise<string>
    openExternal: (url: string) => Promise<boolean>
  }
  llm: {
    getStatus: () => Promise<{
      provider: 'openai' | 'openrouter'
      hasApiKey: boolean
      connected: boolean
      openaiConnected: boolean
      openrouterConnected: boolean
      model: string
      openaiModel: string
      openrouterModel: string
    }>
    saveConfig: (input: {
      provider?: 'openai' | 'openrouter'
      openaiApiKey?: string
      openrouterApiKey?: string
      openaiModel?: string
      openrouterModel?: string
      openaiConnected?: boolean
      openrouterConnected?: boolean
      connected?: boolean
    }) => Promise<{
      settings: Record<string, string>
      status: {
        provider: 'openai' | 'openrouter'
        hasApiKey: boolean
        connected: boolean
        openaiConnected: boolean
        openrouterConnected: boolean
        model: string
        openaiModel: string
        openrouterModel: string
      }
    }>
    testConnection: (input?: {
      provider?: 'openai' | 'openrouter'
      apiKey?: string
    }) => Promise<{
      ok: boolean
      provider: 'openai' | 'openrouter'
      message: string
      modelCount: number
      latencyMs: number
    }>
    listModels: (input?: {
      provider?: 'openai' | 'openrouter'
      apiKey?: string
    }) => Promise<{
      ok: boolean
      provider: 'openai' | 'openrouter'
      models: Array<{
        id: string
        name: string
        ownedBy?: string
        contextLength?: number
      }>
      message: string
    }>
    generatePersona: (input: {
      gender: 'homem' | 'mulher'
      age: number
      section?:
        | 'identification'
        | 'personal'
        | 'work_education'
        | 'family'
        | 'contact'
        | 'interests'
        | 'life_events'
        | 'privacy'
      current?: Record<string, string>
      avoid?: Array<{ full_name?: string; username?: string; email?: string }>
    }) => Promise<{
      ok: boolean
      fields: Record<string, string>
      message: string
    }>
  }
}

declare global {
  interface Window {
    helm: HelmApi
  }
}

export {}

/// <reference types="vite/client" />

import type {
  Account,
  AccountsDashboard,
  HealthCheckResult,
  IxProfileRich,
  LinkSuggestion,
  WarmupCampaign,
  WarmupEngineState,
  WarmupProfile,
  WarmupResult,
  WarmupRun,
} from './lib/types'

interface HelmApi {
  api: {
    healthCheck: () => Promise<HealthCheckResult>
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
    generatePersonaImagePrompt: (input: {
      persona: Record<string, string>
      scenario?:
        | 'aleatorio'
        | 'estudio'
        | 'urbano'
        | 'natureza'
        | 'trabalho'
        | 'casa'
        | 'viagem'
        | 'cafe'
        | 'esporte'
      gender?: 'homem' | 'mulher' | ''
      age?: number | null
      avoid?: string[]
    }) => Promise<{
      ok: boolean
      prompt: string
      negativePrompt: string
      summary: string
      ethnicity: string
      scenario: string
      aspectRatio: '4:3'
      message: string
    }>
  }
  warmup: {
    listProfiles: () => Promise<WarmupProfile[]>
    listProfilesByTag: (tagId: string, tagName?: string) => Promise<WarmupProfile[]>
    getState: () => Promise<WarmupEngineState>
    listCampaigns: () => Promise<WarmupCampaign[]>
    listRuns: (campaignId?: string) => Promise<WarmupRun[]>
    listResults: (campaignId?: string, limit?: number) => Promise<WarmupResult[]>
    createCampaign: (input: Record<string, unknown>) => Promise<{
      ok: boolean
      message: string
      campaign?: WarmupCampaign
    }>
    start: (campaignId: string) => Promise<{ ok: boolean; message: string }>
    pause: (campaignId: string) => Promise<{ ok: boolean; message: string }>
    resume: (campaignId: string) => Promise<{ ok: boolean; message: string }>
    cancel: (campaignId: string) => Promise<{ ok: boolean; message: string }>
    delete: (campaignId: string) => Promise<{ ok: boolean; message: string }>
    updateCampaign: (id: string, patch: Record<string, unknown>) => Promise<WarmupCampaign | null>
    getComments: () => Promise<string[]>
    setComments: (comments: string[]) => Promise<string[]>
    isBusy: () => Promise<boolean>
  }
  accounts: {
    dashboard: () => Promise<AccountsDashboard>
    listIxProfiles: () => Promise<IxProfileRich[]>
    listOpenedProfiles: () => Promise<string[]>
    openProfile: (accountId: string) => Promise<{
      ok: boolean
      message: string
      debuggingAddress: string
      profileId: string
    }>
    closeProfile: (accountId: string) => Promise<{ ok: boolean; message: string }>
    syncCookies: (accountId: string) => Promise<{
      ok: boolean
      message: string
      count: number
      loggedIn: boolean
      domains: Array<{ domain: string; count: number }>
    }>
    restoreCookies: (accountId: string) => Promise<{ ok: boolean; message: string }>
    linkProfile: (
      accountId: string,
      profileId: string,
      options?: { allowDuplicate?: boolean; profileName?: string },
    ) => Promise<{ ok: boolean; message: string; account: Account | null }>
    suggestLinks: () => Promise<LinkSuggestion[]>
    applySuggestions: (
      suggestions: LinkSuggestion[],
    ) => Promise<{ applied: number; skipped: number }>
    recomputeWarmup: (accountId: string) => Promise<Account | null>
  }
}

declare global {
  interface Window {
    helm: HelmApi
  }
}

export {}

import { contextBridge, ipcRenderer } from 'electron'

const helm = {
  api: {
    healthCheck: () => ipcRenderer.invoke('ix:healthCheck'),
    rawRequest: (method: string, body?: Record<string, unknown>) =>
      ipcRenderer.invoke('ix:rawRequest', method, body ?? {}),
    listEndpoints: () => ipcRenderer.invoke('ix:listEndpoints'),
    getConfig: () => ipcRenderer.invoke('ix:getConfig'),
    setConfig: (cfg: Record<string, unknown>) => ipcRenderer.invoke('ix:setConfig', cfg),
    call: (method: string, body?: Record<string, unknown>) =>
      ipcRenderer.invoke('ix:call', method, body ?? {}),
  },
  db: {
    getSettings: () => ipcRenderer.invoke('db:getSettings'),
    setSettings: (partial: Record<string, string>) => ipcRenderer.invoke('db:setSettings', partial),
    listClients: () => ipcRenderer.invoke('db:listClients'),
    upsertClient: (input: Record<string, unknown>) => ipcRenderer.invoke('db:upsertClient', input),
    deleteClient: (id: string) => ipcRenderer.invoke('db:deleteClient', id),
    listAccounts: (clientId?: string) => ipcRenderer.invoke('db:listAccounts', clientId),
    upsertAccount: (input: Record<string, unknown>) => ipcRenderer.invoke('db:upsertAccount', input),
    deleteAccount: (id: string) => ipcRenderer.invoke('db:deleteAccount', id),
    listPersonas: () => ipcRenderer.invoke('db:listPersonas'),
    upsertPersona: (input: Record<string, unknown>) => ipcRenderer.invoke('db:upsertPersona', input),
    deletePersona: (id: string) => ipcRenderer.invoke('db:deletePersona', id),
    listJobs: () => ipcRenderer.invoke('db:listJobs'),
    enqueueJob: (type: string, payload?: Record<string, unknown>) =>
      ipcRenderer.invoke('db:enqueueJob', type, payload ?? {}),
  },
  app: {
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    openExternal: (url: string) => ipcRenderer.invoke('app:openExternal', url),
  },
  llm: {
    getStatus: () => ipcRenderer.invoke('llm:getStatus'),
    saveConfig: (input: Record<string, unknown>) =>
      ipcRenderer.invoke('llm:saveConfig', input),
    testConnection: (input?: { provider?: string; apiKey?: string }) =>
      ipcRenderer.invoke('llm:testConnection', input),
    listModels: (input?: { provider?: string; apiKey?: string }) =>
      ipcRenderer.invoke('llm:listModels', input),
    generatePersona: (input: {
      gender: 'homem' | 'mulher'
      age: number
      section?: string
      current?: Record<string, string>
      avoid?: Array<{ full_name?: string; username?: string; email?: string }>
    }) => ipcRenderer.invoke('llm:generatePersona', input),
    generatePersonaImagePrompt: (input: {
      persona: Record<string, string>
      scenario?: string
      gender?: 'homem' | 'mulher' | ''
      age?: number | null
      avoid?: string[]
    }) => ipcRenderer.invoke('llm:generatePersonaImagePrompt', input),
  },
  warmup: {
    listProfiles: () => ipcRenderer.invoke('warmup:listProfiles'),
    listProfilesByTag: (tagId: string, tagName?: string) =>
      ipcRenderer.invoke('warmup:listProfilesByTag', tagId, tagName ?? ''),
    getState: () => ipcRenderer.invoke('warmup:getState'),
    listCampaigns: () => ipcRenderer.invoke('warmup:listCampaigns'),
    listRuns: (campaignId?: string) => ipcRenderer.invoke('warmup:listRuns', campaignId),
    listResults: (campaignId?: string, limit?: number) =>
      ipcRenderer.invoke('warmup:listResults', campaignId, limit ?? 200),
    createCampaign: (input: Record<string, unknown>) =>
      ipcRenderer.invoke('warmup:createCampaign', input),
    start: (campaignId: string) => ipcRenderer.invoke('warmup:start', campaignId),
    pause: (campaignId: string) => ipcRenderer.invoke('warmup:pause', campaignId),
    resume: (campaignId: string) => ipcRenderer.invoke('warmup:resume', campaignId),
    cancel: (campaignId: string) => ipcRenderer.invoke('warmup:cancel', campaignId),
    delete: (campaignId: string) => ipcRenderer.invoke('warmup:delete', campaignId),
    updateCampaign: (id: string, patch: Record<string, unknown>) =>
      ipcRenderer.invoke('warmup:updateCampaign', id, patch),
    getComments: () => ipcRenderer.invoke('warmup:getComments'),
    setComments: (comments: string[]) => ipcRenderer.invoke('warmup:setComments', comments),
    isBusy: () => ipcRenderer.invoke('warmup:isBusy'),
  },
  accounts: {
    dashboard: () => ipcRenderer.invoke('accounts:dashboard'),
    listIxProfiles: () => ipcRenderer.invoke('accounts:listIxProfiles'),
    listOpenedProfiles: () => ipcRenderer.invoke('accounts:listOpenedProfiles'),
    openProfile: (accountId: string) => ipcRenderer.invoke('accounts:openProfile', accountId),
    closeProfile: (accountId: string) => ipcRenderer.invoke('accounts:closeProfile', accountId),
    syncCookies: (accountId: string) => ipcRenderer.invoke('accounts:syncCookies', accountId),
    restoreCookies: (accountId: string) => ipcRenderer.invoke('accounts:restoreCookies', accountId),
    linkProfile: (
      accountId: string,
      profileId: string,
      options?: { allowDuplicate?: boolean; profileName?: string },
    ) => ipcRenderer.invoke('accounts:linkProfile', accountId, profileId, options ?? {}),
    suggestLinks: () => ipcRenderer.invoke('accounts:suggestLinks'),
    applySuggestions: (suggestions: unknown[]) =>
      ipcRenderer.invoke('accounts:applySuggestions', suggestions),
    recomputeWarmup: (accountId: string) =>
      ipcRenderer.invoke('accounts:recomputeWarmup', accountId),
  },
}

contextBridge.exposeInMainWorld('helm', helm)

export type HelmApi = typeof helm

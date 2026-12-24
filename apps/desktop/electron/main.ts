import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ixClient } from './ixbrowser/client'
import {
  configFromSettings,
  llmClient,
  settingsFromConfig,
  type LlmProvider,
} from './llm/index'
import {
  generatePersonaFields,
  type GeneratePersonaInput,
} from './llm/persona-generate'
import {
  generatePersonaImagePrompt,
  type GeneratePersonaImagePromptInput,
} from './llm/persona-image-prompt'
import {
  deleteAccount,
  deleteClient,
  deletePersona,
  enqueueJob,
  getSettings,
  getWarmupComments,
  initDatabase,
  listAccounts,
  listClients,
  listJobs,
  listPersonas,
  listWarmupCampaigns,
  listWarmupResults,
  listWarmupRuns,
  setSettings,
  setWarmupComments,
  recomputeWarmupForAccount,
  updateWarmupCampaign,
  upsertAccount,
  upsertClient,
  upsertPersona,
} from './db/index'
import {
  cancelCampaign,
  createCampaignAndRun,
  deleteCampaign,
  getWarmupEngineState,
  listAllProfiles,
  listProfilesByTag,
  pauseCampaign,
  resumeCampaign,
  startCampaignNow,
  startWarmupScheduler,
  stopWarmupScheduler,
} from './warmup/index'
import {
  applyLinkSuggestions,
  closeProfileForAccount,
  getAccountsDashboard,
  linkAccountProfile,
  listOpenedProfileIds,
  listRichProfiles,
  openProfileForAccount,
  restoreCookiesForAccount,
  syncCookiesForAccount,
} from './ixbrowser/index'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.DIST = path.join(__dirname, '../dist')
process.env.VITE_PUBLIC = app.isPackaged
  ? process.env.DIST
  : path.join(process.env.DIST, '../public')

let win: BrowserWindow | null = null
let splashWin: BrowserWindow | null = null
let splashStartedAt = 0
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL
const SPLASH_MIN_MS = 1400
const SPLASH_EXIT_MS = 180

function firstExisting(candidates: string[]) {
  return candidates.find((file) => file && fs.existsSync(file))
}

function resolveAppIcon() {
  const names = process.platform === 'win32' ? ['icon.ico', 'icon.png'] : ['icon.png', 'icon.ico']
  const dirs = [
    process.resourcesPath,
    __dirname,
    path.join(__dirname, '..', 'build'),
    path.join(process.cwd(), 'build'),
    path.join(app.getAppPath(), 'build'),
    path.join(app.getAppPath(), 'dist-electron'),
  ]
  return firstExisting(dirs.flatMap((dir) => names.map((name) => path.join(dir, name))))
}

function resolveSplashHtml() {
  return firstExisting([
    path.join(__dirname, 'splash.html'),
    path.join(process.cwd(), 'electron', 'splash.html'),
    path.join(app.getAppPath(), 'electron', 'splash.html'),
    path.join(app.getAppPath(), 'dist-electron', 'splash.html'),
  ])
}

function resolveSplashLogo() {
  return firstExisting([
    path.join(__dirname, 'helm-logo.png'),
    path.join(process.cwd(), 'src', 'assets', 'helm-logo.png'),
    path.join(__dirname, '../src/assets/helm-logo.png'),
    path.join(app.getAppPath(), 'src', 'assets', 'helm-logo.png'),
    path.join(process.cwd(), 'public', 'helm-logo.png'),
    path.join(process.env.DIST || '', 'helm-logo.png'),
    resolveAppIcon() || '',
  ])
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function createSplash() {
  const splashHtml = resolveSplashHtml()
  if (!splashHtml) return

  const icon = resolveAppIcon()
  const logo = resolveSplashLogo()
  splashWin = new BrowserWindow({
    width: 392,
    height: 292,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    frame: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    center: true,
    title: 'Helm',
    backgroundColor: '#F5F7FB',
    ...(icon ? { icon } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  splashWin.setMenuBarVisibility(false)
  splashWin.removeMenu()

  await splashWin.loadFile(
    splashHtml,
    logo ? { query: { logo: pathToFileURL(logo).href } } : undefined,
  )
  if (!splashWin.isDestroyed()) {
    splashWin.show()
    splashStartedAt = Date.now()
  }
}

async function closeSplash() {
  if (!splashWin || splashWin.isDestroyed()) {
    splashWin = null
    return
  }

  const elapsed = Date.now() - splashStartedAt
  if (splashStartedAt && elapsed < SPLASH_MIN_MS) {
    await delay(SPLASH_MIN_MS - elapsed)
  }

  if (!splashWin || splashWin.isDestroyed()) {
    splashWin = null
    return
  }

  try {
    await splashWin.webContents.executeJavaScript(
      "document.documentElement.classList.add('leaving')",
    )
    await delay(SPLASH_EXIT_MS)
  } catch {
    // A janela pode ter sido fechada durante a saída.
  }

  if (splashWin && !splashWin.isDestroyed()) splashWin.close()
  splashWin = null
}

async function createWindow(options?: { reveal?: boolean }) {
  const icon = resolveAppIcon()
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: 'Helm',
    backgroundColor: '#F5F7FB',
    autoHideMenuBar: true,
    show: false,
    ...(icon ? { icon } : {}),
    webPreferences: {
      preload: (() => {
        const candidates = ['preload.cjs', 'preload.js', 'preload.mjs']
        const file = candidates.find((name) => fs.existsSync(path.join(__dirname, name)))
        return path.join(__dirname, file || 'preload.cjs')
      })(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  win.setMenuBarVisibility(false)

  const ready = new Promise<void>((resolve) => {
    win?.once('ready-to-show', () => resolve())
  })

  if (VITE_DEV_SERVER_URL) {
    await win.loadURL(VITE_DEV_SERVER_URL)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    await win.loadFile(path.join(process.env.DIST!, 'index.html'))
  }

  await ready

  if (options?.reveal !== false) {
    await closeSplash()
    if (win && !win.isDestroyed()) {
      win.show()
      win.focus()
    }
  }
}

function registerIpc() {
  ipcMain.handle('ix:healthCheck', async () => ixClient.healthCheck())
  ipcMain.handle('ix:rawRequest', async (_e, method: string, body: Record<string, unknown>) =>
    ixClient.rawRequest(method, body),
  )
  ipcMain.handle('ix:call', async (_e, method: string, body: Record<string, unknown>) =>
    ixClient.rawRequest(method, body),
  )
  ipcMain.handle('ix:listEndpoints', async () => ixClient.listEndpoints())
  ipcMain.handle('ix:getConfig', async () => ixClient.getConfig())
  ipcMain.handle('ix:setConfig', async (_e, cfg: Record<string, unknown>) => {
    ixClient.setConfig({
      host: String(cfg.host ?? '127.0.0.1'),
      port: Number(cfg.port ?? 53200),
      basePath: String(cfg.basePath ?? '/api/v2'),
    })
    setSettings({
      host: String(cfg.host ?? '127.0.0.1'),
      port: String(cfg.port ?? 53200),
      basePath: String(cfg.basePath ?? '/api/v2'),
    })
    return ixClient.getConfig()
  })

  ipcMain.handle('db:getSettings', async () => getSettings())
  ipcMain.handle('db:setSettings', async (_e, partial: Record<string, string>) => {
    const settings = setSettings(partial)
    if (partial.host || partial.port || partial.basePath) {
      ixClient.setConfig({
        host: settings.host,
        port: Number(settings.port),
        basePath: settings.basePath,
      })
    }
    return settings
  })
  ipcMain.handle('db:listClients', async () => listClients())
  ipcMain.handle('db:upsertClient', async (_e, input) => upsertClient(input))
  ipcMain.handle('db:deleteClient', async (_e, id: string) => {
    deleteClient(id)
    return true
  })
  ipcMain.handle('db:listAccounts', async (_e, clientId?: string) => listAccounts(clientId))
  ipcMain.handle('db:upsertAccount', async (_e, input) => upsertAccount(input))
  ipcMain.handle('db:deleteAccount', async (_e, id: string) => {
    deleteAccount(id)
    return true
  })
  ipcMain.handle('db:listPersonas', async () => listPersonas())
  ipcMain.handle('db:upsertPersona', async (_e, input) => upsertPersona(input))
  ipcMain.handle('db:deletePersona', async (_e, id: string) => {
    deletePersona(id)
    return true
  })
  ipcMain.handle('db:listJobs', async () => listJobs())
  ipcMain.handle('db:enqueueJob', async (_e, type: string, payload: Record<string, unknown>) =>
    enqueueJob(type, payload),
  )

  ipcMain.handle('app:getVersion', async () => app.getVersion())
  ipcMain.handle('app:openExternal', async (_e, url: string) => {
    await shell.openExternal(url)
    return true
  })

  /* ----------------------- aquecimento de perfis ----------------------- */

  ipcMain.handle('warmup:listProfiles', async () => listAllProfiles())
  ipcMain.handle('warmup:listProfilesByTag', async (_e, tagId: string, tagName?: string) =>
    listProfilesByTag(tagId, tagName ?? ''),
  )
  ipcMain.handle('warmup:getState', async () => getWarmupEngineState())
  ipcMain.handle('warmup:listCampaigns', async () => listWarmupCampaigns())
  ipcMain.handle('warmup:listRuns', async (_e, campaignId?: string) => listWarmupRuns(campaignId))
  ipcMain.handle('warmup:listResults', async (_e, campaignId?: string, limit?: number) =>
    listWarmupResults(campaignId, limit ?? 200),
  )
  ipcMain.handle('warmup:createCampaign', async (_e, input) => createCampaignAndRun(input))
  ipcMain.handle('warmup:start', async (_e, campaignId: string) => startCampaignNow(campaignId))
  ipcMain.handle('warmup:pause', async (_e, campaignId: string) => pauseCampaign(campaignId))
  ipcMain.handle('warmup:resume', async (_e, campaignId: string) => resumeCampaign(campaignId))
  ipcMain.handle('warmup:cancel', async (_e, campaignId: string) => cancelCampaign(campaignId))
  ipcMain.handle('warmup:delete', async (_e, campaignId: string) => deleteCampaign(campaignId))
  ipcMain.handle('warmup:updateCampaign', async (_e, id: string, patch) =>
    updateWarmupCampaign(id, patch ?? {}),
  )
  ipcMain.handle('warmup:getComments', async () => getWarmupComments())
  ipcMain.handle('warmup:setComments', async (_e, comments: string[]) => setWarmupComments(comments))
  ipcMain.handle('warmup:isBusy', async () => getWarmupEngineState().busy)

  /* -------------------- contas × ixBrowser -------------------- */

  ipcMain.handle('accounts:dashboard', async () => getAccountsDashboard())
  ipcMain.handle('accounts:listIxProfiles', async () => listRichProfiles())
  ipcMain.handle('accounts:listOpenedProfiles', async () => listOpenedProfileIds())
  ipcMain.handle('accounts:openProfile', async (_e, accountId: string) =>
    openProfileForAccount(accountId),
  )
  ipcMain.handle('accounts:closeProfile', async (_e, accountId: string) =>
    closeProfileForAccount(accountId),
  )
  ipcMain.handle('accounts:syncCookies', async (_e, accountId: string) =>
    syncCookiesForAccount(accountId),
  )
  ipcMain.handle('accounts:restoreCookies', async (_e, accountId: string) =>
    restoreCookiesForAccount(accountId),
  )
  ipcMain.handle(
    'accounts:linkProfile',
    async (
      _e,
      accountId: string,
      profileId: string,
      options?: { allowDuplicate?: boolean; profileName?: string },
    ) => linkAccountProfile(accountId, profileId, options ?? {}),
  )
  ipcMain.handle('accounts:suggestLinks', async () => {
    const dashboard = await getAccountsDashboard()
    return dashboard.suggestions
  })
  ipcMain.handle('accounts:applySuggestions', async (_e, suggestions) =>
    applyLinkSuggestions(suggestions ?? []),
  )
  ipcMain.handle('accounts:recomputeWarmup', async (_e, accountId: string) => {
    const updated = recomputeWarmupForAccount(accountId)
    return updated
  })

  ipcMain.handle('llm:getStatus', async () => {
    llmClient.loadFromSettings(getSettings())
    return llmClient.getPublicStatus()
  })

  ipcMain.handle(
    'llm:saveConfig',
    async (
      _e,
      input: {
        provider?: LlmProvider
        openaiApiKey?: string
        openrouterApiKey?: string
        openaiModel?: string
        openrouterModel?: string
        openaiConnected?: boolean
        openrouterConnected?: boolean
        connected?: boolean
      },
    ) => {
      const current = configFromSettings(getSettings())
      const provider = input.provider ?? current.provider
      let openaiConnected = current.openaiConnected
      let openrouterConnected = current.openrouterConnected

      if (input.openaiConnected !== undefined) openaiConnected = input.openaiConnected
      if (input.openrouterConnected !== undefined) openrouterConnected = input.openrouterConnected

      // Atalho: `connected` aplica só ao provedor alvo desta gravação.
      if (input.connected !== undefined) {
        if (provider === 'openrouter') openrouterConnected = input.connected
        else openaiConnected = input.connected
      }

      const next = {
        provider,
        openaiApiKey:
          input.openaiApiKey !== undefined ? input.openaiApiKey : current.openaiApiKey,
        openrouterApiKey:
          input.openrouterApiKey !== undefined
            ? input.openrouterApiKey
            : current.openrouterApiKey,
        openaiModel:
          input.openaiModel !== undefined ? input.openaiModel : current.openaiModel,
        openrouterModel:
          input.openrouterModel !== undefined
            ? input.openrouterModel
            : current.openrouterModel,
        openaiConnected,
        openrouterConnected,
      }
      llmClient.setConfig(next)
      const settings = setSettings(settingsFromConfig(next))
      return {
        settings,
        status: llmClient.getPublicStatus(),
      }
    },
  )

  ipcMain.handle(
    'llm:testConnection',
    async (
      _e,
      input?: {
        provider?: LlmProvider
        apiKey?: string
      },
    ) => {
      llmClient.loadFromSettings(getSettings())
      const result = await llmClient.testConnection(input)
      if (result.ok) {
        const patch: Record<string, string> =
          result.provider === 'openrouter'
            ? {
                llm_openrouter_connected: 'true',
                llm_connected: 'true',
              }
            : {
                llm_openai_connected: 'true',
                llm_connected: 'true',
              }
        setSettings(patch)
        llmClient.loadFromSettings(getSettings())
      }
      return result
    },
  )

  ipcMain.handle(
    'llm:listModels',
    async (
      _e,
      input?: {
        provider?: LlmProvider
        apiKey?: string
      },
    ) => {
      llmClient.loadFromSettings(getSettings())
      return llmClient.listModels(input)
    },
  )

  ipcMain.handle('llm:generatePersona', async (_e, input: GeneratePersonaInput) => {
    llmClient.loadFromSettings(getSettings())
    const existing = listPersonas().map((p) => ({
      full_name: p.full_name,
      username: p.username,
      email: p.email,
    }))
    return generatePersonaFields(llmClient, {
      ...input,
      avoid: [...(input.avoid || []), ...existing],
    })
  })

  ipcMain.handle(
    'llm:generatePersonaImagePrompt',
    async (_e, input: GeneratePersonaImagePromptInput) => {
      llmClient.loadFromSettings(getSettings())
      return generatePersonaImagePrompt(llmClient, input)
    },
  )
}

app.whenReady().then(async () => {
  try {
    app.setName('Helm')
    if (process.platform === 'win32') {
      app.setAppUserModelId('com.helm.desktop')
    }
    Menu.setApplicationMenu(null)
    await createSplash()
    await initDatabase()
    const settings = getSettings()
    ixClient.setConfig({
      host: settings.host || '127.0.0.1',
      port: Number(settings.port || 53200),
      basePath: settings.basePath || '/api/v2',
    })
    llmClient.loadFromSettings(settings)
    registerIpc()
    startWarmupScheduler()
    await createWindow()
  } catch (err) {
    console.error('Falha ao iniciar o Helm:', err)
    await closeSplash()
    app.quit()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  stopWarmupScheduler()
})

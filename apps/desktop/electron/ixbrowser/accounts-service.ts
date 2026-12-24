/**
 * Serviço de contas: une o cadastro local (Helm) aos dados reais do ixBrowser.
 *
 * Responsabilidades:
 * - listar perfis do ixBrowser enriquecidos (nome, grupo, tag, proxy, último acesso);
 * - sugerir vínculo automático entre conta e perfil (por nome/persona);
 * - extrair cookies do perfil vinculado e gravar na conta;
 * - abrir/fechar o perfil e informar o estado aberto/fechado;
 * - recalcular os dias de aquecimento a partir do histórico.
 */

import { ixClient } from './client'
import { extractProfileCookies, pushProfileCookies } from './cookies'
import {
  accountsSharingIxProfile,
  getAccount,
  getAccountWarmupSummary,
  listAccounts,
  listWarmupResults,
  recomputeAllWarmups,
  recomputeWarmupForAccount,
  upsertAccount,
  type AccountRow,
} from '../db/index'

export interface IxProfileRich {
  profile_id: string
  name: string
  group_name: string
  tag_name: string
  site_url: string
  proxy_type: string
  proxy_mode: number
  real_ip: string
  note: string
  color: string
  username: string
  password: string
  last_open_time: number
  last_open_at: string
  cache_path: string
}

function asArray(data: unknown): any[] {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>
    for (const key of ['data', 'list', 'rows', 'profiles', 'items', 'result']) {
      if (Array.isArray(obj[key])) return obj[key] as any[]
    }
  }
  return []
}

function epochToIso(seconds: number): string {
  if (!seconds) return ''
  const ms = seconds > 1e12 ? seconds : seconds * 1000
  const date = new Date(ms)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function toRichProfile(row: any): IxProfileRich {
  const id = String(row?.profile_id ?? row?.id ?? row?.profileId ?? '').trim()
  const lastOpen = Number(row?.last_open_time ?? row?.lastOpenTime ?? 0) || 0
  return {
    profile_id: id,
    name: String(row?.name ?? row?.profile_name ?? row?.title ?? id),
    group_name: String(row?.group_name ?? ''),
    tag_name: String(row?.tag_name ?? ''),
    site_url: String(row?.site_url ?? ''),
    proxy_type: String(row?.proxy_type ?? ''),
    proxy_mode: Number(row?.proxy_mode ?? 0) || 0,
    real_ip: String(row?.real_ip ?? ''),
    note: String(row?.note ?? ''),
    color: String(row?.color ?? ''),
    username: String(row?.username ?? ''),
    password: String(row?.password ?? ''),
    last_open_time: lastOpen,
    last_open_at: epochToIso(lastOpen),
    cache_path: String(row?.cache_path ?? ''),
  }
}

/** Lista todos os perfis do ixBrowser com os campos que a página de Contas usa. */
export async function listRichProfiles(): Promise<IxProfileRich[]> {
  const collected = new Map<string, IxProfileRich>()
  for (let page = 1; page <= 50; page += 1) {
    const res = await ixClient.getProfileList({ page, limit: 100 })
    if (!res.ok) {
      if (page === 1) {
        throw new Error(res.error?.message || 'Falha ao listar perfis do ixBrowser')
      }
      break
    }
    const rows = asArray(res.data)
    if (rows.length === 0) break
    let added = 0
    for (const row of rows) {
      const rich = toRichProfile(row)
      if (!rich.profile_id) continue
      if (!collected.has(rich.profile_id)) {
        collected.set(rich.profile_id, rich)
        added += 1
      }
    }
    if (added === 0) break
    if (rows.length < 100) break
  }
  return [...collected.values()].sort((a, b) =>
    a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }),
  )
}

/** IDs dos perfis abertos agora no ixBrowser. */
export async function listOpenedProfileIds(): Promise<string[]> {
  const res = await ixClient.getOpenedProfile({})
  if (!res.ok) return []
  return asArray(res.data)
    .map((row) => String(row?.profile_id ?? row?.id ?? '').trim())
    .filter(Boolean)
}

function normalizeName(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(@[^)]*\)/g, '')
    .replace(/@[\w.]+/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface LinkSuggestion {
  account_id: string
  account_name: string
  profile_id: string
  profile_name: string
  score: number
  reason: string
}

/**
 * Sugere vínculo conta ↔ perfil ixBrowser.
 * Compara nome da conta/persona com o nome do perfil (e com o usuário salvo no perfil).
 */
export function suggestLinks(
  accounts: AccountRow[],
  profiles: IxProfileRich[],
): LinkSuggestion[] {
  const suggestions: LinkSuggestion[] = []
  for (const account of accounts) {
    if (String(account.ix_profile_id || '').trim()) continue
    const accountName = normalizeName(account.username)
    if (!accountName) continue
    let best: LinkSuggestion | null = null
    for (const profile of profiles) {
      const profileName = normalizeName(profile.name)
      const profileUser = normalizeName(profile.username)
      let score = 0
      let reason = ''
      if (profileName && profileName === accountName) {
        score = 100
        reason = 'nome idêntico'
      } else if (profileUser && profileUser === accountName) {
        score = 95
        reason = 'usuário do perfil idêntico'
      } else if (profileName && accountName.includes(profileName)) {
        score = 80
        reason = 'nome do perfil contido na conta'
      } else if (profileName && profileName.includes(accountName)) {
        score = 70
        reason = 'nome da conta contido no perfil'
      } else {
        const tokens = accountName.split(' ').filter((t) => t.length > 3)
        if (tokens.length >= 2) {
          const hits = tokens.filter(
            (t) => profileName.includes(t) || profileUser.includes(t),
          ).length
          if (hits >= 2) {
            score = 50 + hits * 5
            reason = `${hits} termos em comum`
          }
        }
      }
      if (score > 0 && (!best || score > best.score)) {
        best = {
          account_id: account.id,
          account_name: account.username,
          profile_id: profile.profile_id,
          profile_name: profile.name,
          score,
          reason,
        }
      }
    }
    if (best) suggestions.push(best)
  }
  return suggestions.sort((a, b) => b.score - a.score)
}

export interface AccountOverview {
  account: AccountRow
  profile: IxProfileRich | null
  profileOpen: boolean
  warmup: ReturnType<typeof getAccountWarmupSummary>
  progress: number
  linkedDuplicate: AccountRow | null
  recentResults: ReturnType<typeof listWarmupResults>
  cookieCount: number
}

/** Visão completa de uma conta: cadastro + perfil ix + aquecimento + histórico. */
export function buildAccountOverview(
  account: AccountRow,
  profiles: IxProfileRich[],
  openedIds: string[],
): AccountOverview {
  const profileId = String(account.ix_profile_id || '').trim()
  const profile = profileId ? profiles.find((p) => p.profile_id === profileId) ?? null : null
  const warmup = getAccountWarmupSummary(profileId)
  const target = Math.max(1, account.warmup_target || 1)
  const progress = Math.min(100, Math.round(((account.warmup_days || 0) / target) * 100))
  const duplicate = profileId
    ? accountsSharingIxProfile(profileId, account.id)[0] ?? null
    : null
  const recentResults = profileId
    ? listWarmupResults(undefined, 500)
        .filter((r) => String(r.profile_id || '').trim() === profileId)
        .slice(0, 12)
    : []
  return {
    account,
    profile,
    profileOpen: profileId ? openedIds.includes(profileId) : false,
    warmup,
    progress,
    linkedDuplicate: duplicate,
    recentResults,
    cookieCount: Math.max(0, Number(account.cookies_count) || 0),
  }
}

/** Painel completo de contas, usado pela página. */
export async function getAccountsDashboard(): Promise<{
  ok: boolean
  message: string
  accounts: AccountRow[]
  profiles: IxProfileRich[]
  openedIds: string[]
  overviews: AccountOverview[]
  suggestions: LinkSuggestion[]
}> {
  recomputeAllWarmups()
  const accounts = listAccounts()
  let profiles: IxProfileRich[] = []
  let openedIds: string[] = []
  let message = ''
  let ok = true
  try {
    profiles = await listRichProfiles()
    openedIds = await listOpenedProfileIds()
  } catch (err) {
    ok = false
    message = err instanceof Error ? err.message : String(err)
  }
  const overviews = accounts.map((a) => buildAccountOverview(a, profiles, openedIds))
  const suggestions = ok ? suggestLinks(accounts, profiles) : []
  return { ok, message, accounts, profiles, openedIds, overviews, suggestions }
}

/** Abre o perfil e devolve o endereço de depuração. */
export async function openProfileForAccount(
  accountId: string,
): Promise<{ ok: boolean; message: string; debuggingAddress: string; profileId: string }> {
  const account = getAccount(accountId)
  if (!account) return { ok: false, message: 'Conta não encontrada.', debuggingAddress: '', profileId: '' }
  const profileId = String(account.ix_profile_id || '').trim()
  if (!profileId) {
    return {
      ok: false,
      message: 'Esta conta não está vinculada a um perfil do ixBrowser.',
      debuggingAddress: '',
      profileId: '',
    }
  }
  const res = await ixClient.openProfile({ profile_id: Number(profileId) || profileId })
  if (!res.ok) {
    return {
      ok: false,
      message: res.error?.message || 'Falha ao abrir o perfil no ixBrowser',
      debuggingAddress: '',
      profileId,
    }
  }
  const data = res.data as any
  const address =
    data?.debugging_address || data?.debuggingAddress || data?.ws?.debugger_address || ''
  return {
    ok: true,
    message: `Perfil ${profileId} aberto no ixBrowser.`,
    debuggingAddress: String(address || ''),
    profileId,
  }
}

/** Fecha o perfil vinculado à conta. */
export async function closeProfileForAccount(
  accountId: string,
): Promise<{ ok: boolean; message: string }> {
  const account = getAccount(accountId)
  if (!account) return { ok: false, message: 'Conta não encontrada.' }
  const profileId = String(account.ix_profile_id || '').trim()
  if (!profileId) return { ok: false, message: 'Esta conta não está vinculada a um perfil.' }
  const res = await ixClient.closeProfile({ profile_id: Number(profileId) || profileId })
  if (!res.ok) {
    return { ok: false, message: res.error?.message || 'Falha ao fechar o perfil' }
  }
  return { ok: true, message: `Perfil ${profileId} fechado.` }
}

/** Extrai os cookies do perfil vinculado e grava na conta. */
export async function syncCookiesForAccount(accountId: string): Promise<{
  ok: boolean
  message: string
  count: number
  loggedIn: boolean
  domains: Array<{ domain: string; count: number }>
}> {
  const account = getAccount(accountId)
  if (!account) {
    return { ok: false, message: 'Conta não encontrada.', count: 0, loggedIn: false, domains: [] }
  }
  const profileId = String(account.ix_profile_id || '').trim()
  if (!profileId) {
    return {
      ok: false,
      message: 'Vincule um perfil do ixBrowser antes de extrair cookies.',
      count: 0,
      loggedIn: false,
      domains: [],
    }
  }

  const extraction = await extractProfileCookies(profileId)
  if (!extraction.ok) {
    return {
      ok: false,
      message: extraction.message,
      count: 0,
      loggedIn: false,
      domains: [],
    }
  }

  upsertAccount({
    ...account,
    cookies: extraction.raw,
    cookies_count: extraction.count,
    cookies_updated_at: new Date().toISOString(),
    session_ok: extraction.auth.loggedIn,
  })

  const detail = extraction.auth.loggedIn
    ? `Sessão válida${extraction.auth.userCookie ? ` (c_user ${extraction.auth.userCookie})` : ''}.`
    : 'Nenhum cookie de autenticação encontrado — o perfil pode não estar logado.'

  return {
    ok: true,
    message: `${extraction.count} cookie(s) salvos. ${detail}`,
    count: extraction.count,
    loggedIn: extraction.auth.loggedIn,
    domains: extraction.domains,
  }
}

/** Restaura os cookies salvos na conta de volta para o perfil do ixBrowser. */
export async function restoreCookiesForAccount(accountId: string): Promise<{
  ok: boolean
  message: string
}> {
  const account = getAccount(accountId)
  if (!account) return { ok: false, message: 'Conta não encontrada.' }
  const profileId = String(account.ix_profile_id || '').trim()
  if (!profileId) return { ok: false, message: 'Vincule um perfil do ixBrowser antes.' }
  if (!String(account.cookies || '').trim()) {
    return { ok: false, message: 'Esta conta não tem cookies salvos.' }
  }
  const res = await pushProfileCookies(profileId, account.cookies)
  return res
}

/** Vincula um perfil do ixBrowser a uma conta (com proteção contra duplicidade). */
export function linkAccountProfile(
  accountId: string,
  profileId: string,
  options: { allowDuplicate?: boolean; profileName?: string } = {},
): { ok: boolean; message: string; account: AccountRow | null } {
  const account = getAccount(accountId)
  if (!account) return { ok: false, message: 'Conta não encontrada.', account: null }
  const target = String(profileId || '').trim()

  if (!target) {
    const updated = upsertAccount({ ...account, ix_profile_id: '' })
    return { ok: true, message: 'Vínculo removido.', account: updated }
  }

  const duplicates = accountsSharingIxProfile(target, accountId)
  if (duplicates.length > 0 && !options.allowDuplicate) {
    return {
      ok: false,
      message: `Este perfil já está vinculado a "${duplicates[0].username}". Remova o vínculo de lá primeiro.`,
      account: null,
    }
  }

  const updated = upsertAccount({ ...account, ix_profile_id: target })
  const recomputed = recomputeWarmupForAccount(updated.id) ?? updated
  return {
    ok: true,
    message: `Conta vinculada ao perfil ${options.profileName || target}.`,
    account: recomputed,
  }
}

/** Aplica todas as sugestões de vínculo de uma vez. */
export function applyLinkSuggestions(
  suggestions: LinkSuggestion[],
): { applied: number; skipped: number } {
  let applied = 0
  let skipped = 0
  for (const suggestion of suggestions) {
    const result = linkAccountProfile(suggestion.account_id, suggestion.profile_id, {
      profileName: suggestion.profile_name,
    })
    if (result.ok) applied += 1
    else skipped += 1
  }
  return { applied, skipped }
}

/**
 * Extração de cookies de um perfil do ixBrowser.
 *
 * `profile-get-cookies` devolve os cookies como string JSON (não como array),
 * por isso normalizamos os dois formatos. O resultado é gravado na conta em
 * formato de string JSON, pronto para ser reimportado no perfil.
 */

import { ixClient } from './client'

export interface ParsedCookie {
  name: string
  value: string
  domain: string
  path: string
  secure: boolean
  httpOnly: boolean
  /** epoch em segundos; 0 ou negativo = sessão */
  expiration: number
  sameSite: string
}

export interface CookieExtractionResult {
  ok: boolean
  message: string
  cookies: ParsedCookie[]
  /** string JSON pronta para salvar na conta */
  raw: string
  count: number
  domains: Array<{ domain: string; count: number }>
  /** indícios de sessão logada (cookies de autenticação encontrados) */
  auth: {
    loggedIn: boolean
    userCookie: string
    sessionCookie: string
    expiresAt: string
  }
}

const AUTH_COOKIE_NAMES = ['c_user', 'xs', 'sessionid', 'sessionid_user', 'li_at', 'auth_token']

function asArray(data: unknown): any[] {
  if (Array.isArray(data)) return data
  if (typeof data === 'string') {
    const text = data.trim()
    if (!text) return []
    try {
      const parsed = JSON.parse(text)
      return Array.isArray(parsed) ? parsed : asArray(parsed)
    } catch {
      return []
    }
  }
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>
    for (const key of ['data', 'cookies', 'list', 'items', 'result']) {
      if (obj[key] !== undefined) {
        const inner = asArray(obj[key])
        if (inner.length > 0) return inner
      }
    }
  }
  return []
}

function toNumber(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (typeof value === 'string') return value === '1' || value.toLowerCase() === 'true'
  return false
}

function normalizeCookie(row: any): ParsedCookie | null {
  if (!row || typeof row !== 'object') return null
  const name = String(row.name ?? row.Name ?? '').trim()
  if (!name) return null
  return {
    name,
    value: String(row.value ?? row.Value ?? ''),
    domain: String(row.domain ?? row.Domain ?? ''),
    path: String(row.path ?? row.Path ?? '/'),
    secure: toBool(row.secure ?? row.Secure),
    httpOnly: toBool(row.http_only ?? row.httpOnly ?? row.HttpOnly),
    expiration: toNumber(row.expiration_time ?? row.expirationDate ?? row.expires ?? row.expiration),
    sameSite: String(row.same_site ?? row.sameSite ?? ''),
  }
}

function summarizeDomains(cookies: ParsedCookie[]) {
  const map = new Map<string, number>()
  for (const c of cookies) {
    const key = c.domain || '(sem domínio)'
    map.set(key, (map.get(key) || 0) + 1)
  }
  return [...map.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count)
}

function detectAuth(cookies: ParsedCookie[]) {
  const byName = new Map(cookies.map((c) => [c.name, c]))
  const userCookie = byName.get('c_user')?.value ?? ''
  const sessionCookie =
    byName.get('xs')?.value ?? byName.get('sessionid')?.value ?? byName.get('li_at')?.value ?? ''
  const found = cookies.some((c) => AUTH_COOKIE_NAMES.includes(c.name) && c.value)
  const session = byName.get('xs') ?? byName.get('sessionid') ?? byName.get('li_at')
  let expiresAt = ''
  if (session?.expiration) {
    const ms = session.expiration > 1e12 ? session.expiration : session.expiration * 1000
    const date = new Date(ms)
    if (!Number.isNaN(date.getTime())) expiresAt = date.toISOString()
  }
  return {
    loggedIn: Boolean(found),
    userCookie,
    sessionCookie: sessionCookie ? sessionCookie.slice(0, 12) : '',
    expiresAt,
  }
}

/** Lê os cookies de um perfil do ixBrowser (funciona com o perfil fechado). */
export async function extractProfileCookies(
  profileId: string | number,
): Promise<CookieExtractionResult> {
  const id = Number(profileId) || profileId
  const res = await ixClient.getProfileCookies({ profile_id: id })

  if (!res.ok) {
    return {
      ok: false,
      message: res.error?.message || 'Falha ao ler os cookies do perfil no ixBrowser',
      cookies: [],
      raw: '',
      count: 0,
      domains: [],
      auth: { loggedIn: false, userCookie: '', sessionCookie: '', expiresAt: '' },
    }
  }

  const cookies = asArray(res.data)
    .map(normalizeCookie)
    .filter((c): c is ParsedCookie => Boolean(c))

  if (cookies.length === 0) {
    return {
      ok: false,
      message: 'O perfil não devolveu cookies. Abra o perfil, faça login e tente de novo.',
      cookies: [],
      raw: '',
      count: 0,
      domains: [],
      auth: { loggedIn: false, userCookie: '', sessionCookie: '', expiresAt: '' },
    }
  }

  const auth = detectAuth(cookies)
  return {
    ok: true,
    message: `${cookies.length} cookie(s) lidos do perfil ${id}.`,
    cookies,
    raw: JSON.stringify(cookies, null, 2),
    count: cookies.length,
    domains: summarizeDomains(cookies),
    auth,
  }
}

/** Grava cookies de volta no perfil (usado ao restaurar uma conta em outro perfil). */
export async function pushProfileCookies(
  profileId: string | number,
  cookies: ParsedCookie[] | string,
): Promise<{ ok: boolean; message: string }> {
  const id = Number(profileId) || profileId
  const list = typeof cookies === 'string' ? asArray(cookies).map(normalizeCookie) : cookies
  const clean = (list || []).filter((c): c is ParsedCookie => Boolean(c))
  if (clean.length === 0) {
    return { ok: false, message: 'Nenhum cookie válido para gravar.' }
  }
  const res = await ixClient.updateProfileCookies({ profile_id: id, cookie: clean })
  return {
    ok: res.ok,
    message: res.ok ? `${clean.length} cookie(s) gravados no perfil ${id}.` : res.error?.message || 'Falha ao gravar cookies',
  }
}

/** Conta os cookies de uma string JSON salva na conta (sem chamar a API). */
export function countCookiesInString(raw: string): number {
  return asArray(raw).length
}

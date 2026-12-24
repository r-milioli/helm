/** Resolve perfis do ixBrowser por tag, tolerando variações de formato da API. */

import { ixClient } from '../ixbrowser/client'

export interface IxProfileSummary {
  profile_id: string
  profile_name: string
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

function toSummary(row: any): IxProfileSummary {
  const id = String(
    row?.profile_id ?? row?.id ?? row?.profileId ?? '',
  ).trim()
  const name = String(
    row?.profile_name ?? row?.name ?? row?.title ?? row?.profileName ?? id,
  ).trim()
  return { profile_id: id, profile_name: name || id }
}

/** Lista todos os perfis do ixBrowser, paginando até acabar. */
export async function listAllProfiles(): Promise<IxProfileSummary[]> {
  const collected = new Map<string, IxProfileSummary>()
  const pageSize = 100

  for (let page = 1; page <= 50; page += 1) {
    const res = await ixClient.getProfileList({ page, limit: pageSize })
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
      const summary = toSummary(row)
      if (!summary.profile_id) continue
      if (!collected.has(summary.profile_id)) {
        collected.set(summary.profile_id, summary)
        added += 1
      }
    }
    if (added === 0) break
    if (rows.length < pageSize) break
  }

  return [...collected.values()]
}

function rowMatchesTag(row: any, tagId: string, tagName: string): boolean {
  const target = String(tagId).trim()
  const targetName = String(tagName || '').trim().toLowerCase()

  const rawIds = [
    row?.tag_id,
    row?.tagId,
    row?.profile_tag_id,
    ...(Array.isArray(row?.tag_ids) ? row.tag_ids : []),
    ...(Array.isArray(row?.tagIds) ? row.tagIds : []),
    ...(Array.isArray(row?.tags) ? row.tags : []),
  ]
    .filter((v) => v !== undefined && v !== null && v !== '')
    .map((v) => String(v).trim())

  if (rawIds.some((v) => v === target)) return true

  if (targetName) {
    const rawNames = [
      row?.tag_name,
      row?.tagName,
      ...(Array.isArray(row?.tags)
        ? row.tags.map((t: any) => (typeof t === 'object' ? t?.title ?? t?.name : t))
        : []),
    ]
      .filter(Boolean)
      .map((v) => String(v).trim().toLowerCase())
    if (rawNames.some((v) => v === targetName)) return true
  }

  return false
}

/** Lista os perfis pertencentes a uma tag do ixBrowser. */
export async function listProfilesByTag(
  tagId: string,
  tagName = '',
): Promise<IxProfileSummary[]> {
  // Pede a lista já filtrada pela API e confirma o vínculo localmente,
  // porque algumas versões ignoram `tag_id` e devolvem a base inteira.
  const res = await ixClient.getProfileList({
    page: 1,
    limit: 1000,
    tag_id: Number(tagId) || tagId,
  })

  const rows = res.ok ? asArray(res.data) : []
  const matched = rows.filter((row) => rowMatchesTag(row, tagId, tagName)).map(toSummary)
  if (matched.length > 0) return matched

  // Sem resultado: varre a base completa e filtra localmente.
  const allRes = await ixClient.getProfileList({ page: 1, limit: 1000 })
  const raw = allRes.ok ? asArray(allRes.data) : []
  if (raw.length === 0) return []

  return raw.filter((row) => rowMatchesTag(row, tagId, tagName)).map(toSummary)
}

/** Rotas atuais da API local do ixBrowser 2.11 (kebab-case). */
export const IX_ROUTE_ALIASES: Record<string, string> = {
  randomFingerprintConfiguration: 'profile-random-fingerprint-configuration',
  getProfileList: 'profile-list',
  createProfile: 'profile-create',
  copyProfile: 'profile-copy',
  openProfile: 'profile-open',
  getOpenedProfile: 'profile-opened-list',
  retrieveOpenedProfiles: 'native-client-profile-opened-list',
  customizeProfileLayout: 'profile-opened-list-arrange-tile',
  resetBrowserOpenStatus: 'profile-open-state-reset',
  openProfileWithRandomFingerprint: 'profile-open-with-random-fingerprint',
  closeProfile: 'profile-close',
  closeProfilesBatch: 'profile-close-in-batches',
  clearProfileCache: 'profile-clear-cache',
  clearProfileCacheAndCookies: 'profile-clear-cache-and-cookies',
  clearSavedAccountAndPassword: 'profile-clear-saved-user-password',
  updateProfile: 'profile-update',
  updateProfileProxyResidential: 'profile-update-proxy-for-purchased-traffic-package',
  updateProfileProxyStatic: 'profile-update-proxy-to-purchased-mode',
  updateProfileProxyCustom: 'profile-update-proxy-for-custom-proxy',
  updateProfileProxyAPI: 'profile-update-proxy-for-api-extraction',
  updateProfileGroupsBatch: 'profile-update-groups-in-batches',
  getProfileCookies: 'profile-get-cookies',
  updateProfileCookies: 'profile-update-cookies',
  deleteProfile: 'profile-delete',
  emptyRecycleBin: 'empty-recycle-bin',
  createProfileTransferCode: 'profile-transfer-code-create',
  cancelProfileTransferCode: 'profile-transfer-cancel',
  importProfileViaTransferCode: 'profile-transfer-code-import',
  getProfileTransferRecordsList: 'profile-transfer-record-list',
  getResidentialProxyList: 'get-dynamic-proxy-list',
  getProxyList: 'proxy-list',
  createCustomProxy: 'proxy-create',
  updateCustomProxy: 'proxy-update',
  deleteCustomProxy: 'proxy-delete',
  getProxyTag: 'proxy-tag-list',
  createProxyTag: 'proxy-tag-create',
  updateProxyTag: 'proxy-tag-update',
  deleteProxyTag: 'proxy-tag-delete',
  getGatewayList: 'gateway-list',
  switchAccessGateway: 'gateway-switch',
  getTag: 'tag-list',
  createTag: 'tag-create',
  updateTag: 'tag-update',
  deleteTag: 'tag-delete',
  getGroup: 'group-list',
  createGroup: 'group-create',
  updateGroup: 'group-update',
  deleteGroup: 'group-delete',
}

const LIST_ROUTES = new Set([
  'profile-list',
  'group-list',
  'tag-list',
  'proxy-list',
  'proxy-tag-list',
  'get-dynamic-proxy-list',
  'profile-transfer-record-list',
])

const TITLE_ROUTES = new Set([
  'group-create',
  'group-update',
  'tag-create',
  'tag-update',
  'proxy-tag-create',
  'proxy-tag-update',
])

const NUMERIC_ID_ROUTES = new Set([
  'group-update',
  'group-delete',
  'tag-update',
  'tag-delete',
  'proxy-update',
  'proxy-delete',
  'proxy-tag-update',
  'proxy-tag-delete',
  'gateway-switch',
  'profile-delete',
  'profile-open',
  'profile-close',
  'profile-copy',
  'profile-update',
  'profile-clear-cache',
  'profile-clear-cache-and-cookies',
  'profile-get-cookies',
  'profile-update-cookies',
  'profile-update-proxy-for-custom-proxy',
])

export function resolveIxRoute(method: string): string {
  return IX_ROUTE_ALIASES[method] ?? method
}

function firstNumber(value: unknown): number | unknown {
  if (Array.isArray(value)) return firstNumber(value[0])
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value)
  }
  return value
}

export function normalizeIxBody(
  route: string,
  body: Record<string, unknown> = {},
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...body }

  if (LIST_ROUTES.has(route)) {
    if (next.page == null) next.page = 1
    if (next.limit == null) next.limit = 1000
  }

  if (TITLE_ROUTES.has(route)) {
    if (next.title == null) {
      next.title = next.name ?? next.new_group_name ?? next.new_tag_name ?? next.tag_name
    }
    if (route === 'group-create' && next.sort == null) next.sort = 0
  }

  if (
    next.id == null &&
    (TITLE_ROUTES.has(route) ||
      route.endsWith('-delete') ||
      route === 'proxy-update' ||
      route === 'gateway-switch')
  ) {
    next.id = next.group_id ?? next.tag_id ?? next.proxy_id ?? next.gateway_id
  }

  if (NUMERIC_ID_ROUTES.has(route)) {
    if (next.profile_id != null) next.profile_id = firstNumber(next.profile_id)
    if (next.id != null) next.id = firstNumber(next.id)
  }

  return next
}

export function isRouteNotFound(code: number, message: string): boolean {
  return code === 1007 && /not found/i.test(message)
}

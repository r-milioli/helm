/** Catálogo completo dos endpoints da API local ixBrowser v2. */
export type EndpointCategory =
  | 'profile'
  | 'proxy'
  | 'tag'
  | 'group'
  | 'gateway'
  | 'fingerprint'
  | 'transfer'
  | 'other'

export interface EndpointDef {
  method: string
  category: EndpointCategory
  label: string
  description: string
  sampleBody?: Record<string, unknown>
}

export const IX_ENDPOINTS: EndpointDef[] = [
  {
    method: 'profile-random-fingerprint-configuration',
    category: 'fingerprint',
    label: 'Fingerprint aleatório',
    description: 'Gera configuração de fingerprint aleatória',
    sampleBody: { profile_id: 0 },
  },

  { method: 'profile-list', category: 'profile', label: 'Listar perfis', description: 'Lista todos os perfis', sampleBody: { page: 1, limit: 100 } },
  {
    method: 'profile-create',
    category: 'profile',
    label: 'Criar perfil',
    description: 'Cria um novo perfil',
    sampleBody: { name: 'Novo perfil' },
  },
  {
    method: 'profile-copy',
    category: 'profile',
    label: 'Copiar perfil',
    description: 'Copia um perfil existente',
    sampleBody: { profile_id: 0, name: 'Cópia' },
  },
  {
    method: 'profile-open',
    category: 'profile',
    label: 'Abrir perfil',
    description: 'Abre o navegador do perfil',
    sampleBody: { profile_id: 0 },
  },
  { method: 'profile-opened-list', category: 'profile', label: 'Perfis abertos', description: 'Lista perfis abertos', sampleBody: {} },
  {
    method: 'native-client-profile-opened-list',
    category: 'profile',
    label: 'Perfis abertos via API',
    description: 'Lista perfis abertos pela API local',
    sampleBody: {},
  },
  {
    method: 'profile-opened-list-arrange-tile',
    category: 'profile',
    label: 'Layout do perfil',
    description: 'Customiza layout de perfis abertos',
    sampleBody: {},
  },
  {
    method: 'profile-open-state-reset',
    category: 'profile',
    label: 'Resetar status aberto',
    description: 'Reseta o status de abertura',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-open-with-random-fingerprint',
    category: 'profile',
    label: 'Abrir com fingerprint aleatório',
    description: 'Abre perfil com fingerprint randomizado',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-close',
    category: 'profile',
    label: 'Fechar perfil',
    description: 'Fecha um perfil aberto',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-close-in-batches',
    category: 'profile',
    label: 'Fechar em lote',
    description: 'Fecha vários perfis',
    sampleBody: { profile_id: [] },
  },
  {
    method: 'profile-clear-cache',
    category: 'profile',
    label: 'Limpar cache',
    description: 'Limpa o cache do perfil',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-clear-cache-and-cookies',
    category: 'profile',
    label: 'Limpar cache e cookies',
    description: 'Limpa cache e cookies',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-clear-saved-user-password',
    category: 'profile',
    label: 'Limpar conta salva',
    description: 'Remove usuário/senha salvos no perfil',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-update',
    category: 'profile',
    label: 'Atualizar perfil',
    description: 'Atualiza configurações do perfil',
    sampleBody: { profile_id: 0, name: 'Nome atualizado' },
  },
  {
    method: 'profile-update-proxy-for-purchased-traffic-package',
    category: 'profile',
    label: 'Proxy residencial no perfil',
    description: 'Atribui proxy residencial comprado',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-update-proxy-to-purchased-mode',
    category: 'profile',
    label: 'Proxy estático no perfil',
    description: 'Atribui proxy estático comprado',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-update-proxy-for-custom-proxy',
    category: 'profile',
    label: 'Proxy custom no perfil',
    description: 'Atribui proxy customizado ao perfil',
    sampleBody: {
      profile_id: 0,
      proxy_config: {
        proxy_mode: 2,
        proxy_type: 'socks5',
        proxy_ip: '127.0.0.1',
        proxy_port: '1080',
      },
    },
  },
  {
    method: 'profile-update-proxy-for-api-extraction',
    category: 'profile',
    label: 'Proxy via API no perfil',
    description: 'Atribui proxy por extração de URL/API',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-update-groups-in-batches',
    category: 'profile',
    label: 'Mover grupo em lote',
    description: 'Atualiza grupo de vários perfis',
    sampleBody: { profile_id: [], group_id: 0 },
  },
  {
    method: 'profile-get-cookies',
    category: 'profile',
    label: 'Obter cookies',
    description: 'Lê cookies do perfil',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-update-cookies',
    category: 'profile',
    label: 'Atualizar cookies',
    description: 'Grava cookies no perfil',
    sampleBody: { profile_id: 0, cookie: [] },
  },
  {
    method: 'profile-delete',
    category: 'profile',
    label: 'Excluir perfil',
    description: 'Move perfil para a lixeira / exclui',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'empty-recycle-bin',
    category: 'profile',
    label: 'Esvaziar lixeira',
    description: 'Remove permanentemente perfis da lixeira',
    sampleBody: {},
  },

  {
    method: 'profile-transfer-code-create',
    category: 'transfer',
    label: 'Criar código de transferência',
    description: 'Gera código para transferir perfil',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-transfer-cancel',
    category: 'transfer',
    label: 'Cancelar transferência',
    description: 'Cancela código de transferência',
    sampleBody: { profile_id: 0 },
  },
  {
    method: 'profile-transfer-code-import',
    category: 'transfer',
    label: 'Importar por código',
    description: 'Importa perfil via código',
    sampleBody: { transfer_code: '' },
  },
  {
    method: 'profile-transfer-record-list',
    category: 'transfer',
    label: 'Histórico de transferências',
    description: 'Lista registros de transferência',
    sampleBody: { page: 1, limit: 100 },
  },

  {
    method: 'get-dynamic-proxy-list',
    category: 'proxy',
    label: 'Listar proxies residenciais',
    description: 'Lista proxies residenciais comprados',
    sampleBody: { page: 1, limit: 100 },
  },
  { method: 'proxy-list', category: 'proxy', label: 'Listar proxies', description: 'Lista proxies configurados', sampleBody: { page: 1, limit: 100 } },
  {
    method: 'proxy-create',
    category: 'proxy',
    label: 'Criar proxy custom',
    description: 'Cria proxy HTTP/HTTPS/SOCKS5 customizado',
    sampleBody: {
      proxy_type: 'socks5',
      proxy_ip: '127.0.0.1',
      proxy_port: '1080',
    },
  },
  {
    method: 'proxy-update',
    category: 'proxy',
    label: 'Atualizar proxy custom',
    description: 'Atualiza proxy customizado',
    sampleBody: { id: 0 },
  },
  {
    method: 'proxy-delete',
    category: 'proxy',
    label: 'Excluir proxy custom',
    description: 'Remove proxy customizado',
    sampleBody: { id: 0 },
  },
  { method: 'proxy-tag-list', category: 'proxy', label: 'Listar tags de proxy', description: 'Lista tags de proxy', sampleBody: { page: 1, limit: 100 } },
  {
    method: 'proxy-tag-create',
    category: 'proxy',
    label: 'Criar tag de proxy',
    description: 'Cria tag para proxies',
    sampleBody: { title: 'Nova tag' },
  },
  {
    method: 'proxy-tag-update',
    category: 'proxy',
    label: 'Atualizar tag de proxy',
    description: 'Atualiza tag de proxy',
    sampleBody: { id: 0, title: 'Tag' },
  },
  {
    method: 'proxy-tag-delete',
    category: 'proxy',
    label: 'Excluir tag de proxy',
    description: 'Remove tag de proxy',
    sampleBody: { id: 0 },
  },

  { method: 'gateway-list', category: 'gateway', label: 'Listar gateways', description: 'Lista gateways de acesso', sampleBody: {} },
  {
    method: 'gateway-switch',
    category: 'gateway',
    label: 'Trocar gateway',
    description: 'Alterna o gateway ativo',
    sampleBody: { id: 1 },
  },

  { method: 'tag-list', category: 'tag', label: 'Listar tags', description: 'Lista tags de perfil', sampleBody: { page: 1, limit: 100 } },
  {
    method: 'tag-create',
    category: 'tag',
    label: 'Criar tag',
    description: 'Cria tag de perfil',
    sampleBody: { title: 'Nova tag' },
  },
  {
    method: 'tag-update',
    category: 'tag',
    label: 'Atualizar tag',
    description: 'Atualiza tag de perfil',
    sampleBody: { id: 0, title: 'Tag' },
  },
  {
    method: 'tag-delete',
    category: 'tag',
    label: 'Excluir tag',
    description: 'Remove tag de perfil',
    sampleBody: { id: 0 },
  },

  { method: 'group-list', category: 'group', label: 'Listar grupos', description: 'Lista grupos de perfil', sampleBody: { page: 1, limit: 100 } },
  {
    method: 'group-create',
    category: 'group',
    label: 'Criar grupo',
    description: 'Cria grupo de perfis',
    sampleBody: { title: 'Novo grupo', sort: 0 },
  },
  {
    method: 'group-update',
    category: 'group',
    label: 'Atualizar grupo',
    description: 'Atualiza grupo',
    sampleBody: { id: 0, title: 'Grupo' },
  },
  {
    method: 'group-delete',
    category: 'group',
    label: 'Excluir grupo',
    description: 'Remove grupo',
    sampleBody: { id: 0 },
  },
]

export const ENDPOINT_METHODS = IX_ENDPOINTS.map((e) => e.method)

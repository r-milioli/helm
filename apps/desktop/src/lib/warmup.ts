import type { WarmupActionConfig, WarmupActionDef, WarmupActionsMap } from './types'

/** Espelho de WARMUP_ACTION_DEFS do processo principal. */
export const WARMUP_ACTIONS: WarmupActionDef[] = [
  {
    key: 'scroll',
    label: 'Scroll no feed',
    description: 'Rolar o feed simulando leitura.',
    kind: 'duration',
    unit: 'seg',
    defaultEnabled: true,
    defaultMin: 20,
    defaultMax: 40,
  },
  {
    key: 'like',
    label: 'Curtir posts',
    description: 'Curtir posts no feed.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 3,
    defaultMax: 15,
  },
  {
    key: 'react',
    label: 'Reagir a posts',
    description: 'Usar reações variadas.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 2,
  },
  {
    key: 'stories',
    label: 'Assistir stories',
    description: 'Visualizar stories de amigos.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 3,
    defaultMax: 8,
  },
  {
    key: 'visit',
    label: 'Visitar perfis',
    description: 'Acessar perfis de amigos.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 3,
  },
  {
    key: 'accept_friends',
    label: 'Aceitar amizades',
    description: 'Aceita todas as solicitações pendentes.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 20,
  },
  {
    key: 'follow_pages',
    label: 'Seguir páginas',
    description: 'Seguir páginas sugeridas.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 2,
  },
  {
    key: 'marketplace',
    label: 'Marketplace',
    description: 'Explorar itens à venda.',
    kind: 'duration',
    unit: 'seg',
    defaultEnabled: false,
    defaultMin: 30,
    defaultMax: 60,
  },
  {
    key: 'comment',
    label: 'Comentar',
    description: 'Deixar comentários em posts.',
    kind: 'count',
    unit: '',
    defaultEnabled: false,
    defaultMin: 1,
    defaultMax: 3,
  },
  {
    key: 'add_friends',
    label: 'Adicionar amigos',
    description: 'Enviar solicitações de amizade.',
    kind: 'count',
    unit: '',
    defaultEnabled: true,
    defaultMin: 1,
    defaultMax: 20,
  },
  {
    key: 'share',
    label: 'Compartilhar',
    description: 'Compartilhar publicações no feed.',
    kind: 'count',
    unit: '',
    defaultEnabled: false,
    defaultMin: 1,
    defaultMax: 2,
  },
]

export function defaultWarmupActions(): WarmupActionsMap {
  const map: WarmupActionsMap = {}
  for (const def of WARMUP_ACTIONS) {
    map[def.key] = {
      enabled: def.defaultEnabled,
      min: def.defaultMin,
      max: def.defaultMax,
    }
  }
  return map
}

export function normalizeActions(input?: WarmupActionsMap | null): WarmupActionsMap {
  const base = defaultWarmupActions()
  if (!input) return base
  for (const def of WARMUP_ACTIONS) {
    const raw = input[def.key]
    if (!raw) continue
    const min = Math.max(0, Math.floor(Number(raw.min)))
    const max = Math.max(min, Math.floor(Number(raw.max)))
    base[def.key] = {
      enabled: Boolean(raw.enabled),
      min: Number.isFinite(min) ? min : def.defaultMin,
      max: Number.isFinite(max) ? max : def.defaultMax,
    }
  }
  return base
}

export function enabledActionCount(actions: WarmupActionsMap): number {
  return WARMUP_ACTIONS.filter((def) => actions[def.key]?.enabled).length
}

export function actionConfig(actions: WarmupActionsMap, key: string): WarmupActionConfig {
  return actions[key] ?? { enabled: false, min: 1, max: 1 }
}

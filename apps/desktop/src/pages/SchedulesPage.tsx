import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { Pagination, type PageSize } from '../components/ui/Pagination'
import { useApp } from '../context/AppContext'
import { helm } from '../lib/helm'
import { WEEKDAY_LABELS, WEEKDAY_ORDER, type WarmupCampaign, type WarmupResult } from '../lib/types'
import { enabledActionCount, normalizeActions } from '../lib/warmup'

const KIND_LABEL: Record<string, string> = {
  immediate: 'Imediato',
  once: 'Uma vez',
  daily: 'Diariamente',
  interval: 'Por intervalo',
}

const STATUS_CLASS: Record<string, string> = {
  agendada: 'status-pending',
  em_execucao: 'status-active',
  pausada: 'status-review',
  concluida: 'status-pending',
  cancelada: 'status-error',
}

function formatDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function weekdaysLabel(days: number[]): string {
  if (!days || days.length === 0) return 'Todos os dias'
  return WEEKDAY_ORDER.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_LABELS[d])
    .join(', ')
}

export function SchedulesPage() {
  const { toast } = useApp()
  const [campaigns, setCampaigns] = useState<WarmupCampaign[]>([])
  const [results, setResults] = useState<WarmupResult[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<PageSize>(10)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [list, state, allResults] = await Promise.all([
        helm().warmup.listCampaigns(),
        helm().warmup.getState(),
        helm().warmup.listResults(undefined, 200),
      ])
      setCampaigns(Array.isArray(list) ? list : [])
      setBusy(Boolean(state?.busy))
      setResults(Array.isArray(allResults) ? allResults : [])
    } catch (err) {
      toast('Erro ao carregar', err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load().catch(() => undefined)
    const timer = window.setInterval(() => load().catch(() => undefined), 4000)
    return () => window.clearInterval(timer)
  }, [load])

  async function act(
    action: 'pause' | 'resume' | 'cancel' | 'delete' | 'start',
    campaign: WarmupCampaign,
  ) {
    const confirmations: Record<string, string> = {
      cancel: `Cancelar a campanha "${campaign.name}"? A fila restante será limpa.`,
      delete: `Excluir a campanha "${campaign.name}"? O histórico de resultados permanece.`,
    }
    if (confirmations[action] && !confirm(confirmations[action])) return

    const res = await helm().warmup[action](campaign.id)
    if (!res.ok) {
      toast('Não foi possível', res.message, 'error')
      return
    }
    toast('Pronto', res.message)
    await load()
  }

  function resultsFor(campaignId: string) {
    return results.filter((r) => r.campaign_id === campaignId).slice(0, 50)
  }

  const totalPages = Math.max(1, Math.ceil(campaigns.length / pageSize) || 1)
  const currentPage = Math.min(page, totalPages)
  const pagedCampaigns = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return campaigns.slice(start, start + pageSize)
  }, [campaigns, currentPage, pageSize])

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage)
  }, [page, currentPage])

  function changePageSize(size: PageSize) {
    setPageSize(size)
    setPage(1)
    setExpanded('')
  }

  function changePage(next: number) {
    setPage(Math.min(Math.max(1, next), totalPages))
    setExpanded('')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Aquecimento</div>
          <h1>Agendamentos</h1>
          <p>Campanhas de aquecimento, com pausa, retomada, cancelamento e exclusão.</p>
        </div>
        <div className="actions">
          <button className="btn btn-secondary" onClick={() => load()} disabled={loading}>
            Atualizar
          </button>
        </div>
      </div>

      {busy ? (
        <div className="panel">
          <p className="panel-sub" style={{ margin: 0 }}>
            Uma sessão está em andamento. Novas campanhas aguardam a fila atual terminar.
          </p>
        </div>
      ) : null}

      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2 className="panel-title">Campanhas</h2>
            <p className="panel-sub">{campaigns.length} campanha(s)</p>
          </div>
        </div>
        <div className="table-wrap">
          {campaigns.length === 0 ? (
            <div className="empty">Nenhuma campanha criada ainda.</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Campanha</th>
                  <th>Alvo</th>
                  <th>Agendamento</th>
                  <th>Status</th>
                  <th>Próxima</th>
                  <th>Andamento</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {pagedCampaigns.map((c) => {
                  const actions = normalizeActions(c.actions)
                  const progress =
                    c.progress_total > 0
                      ? `${c.progress_done}/${c.progress_total}`
                      : '—'
                  const isActive = c.status === 'em_execucao'
                  return (
                    <Fragment key={c.id}>
                      <tr>
                        <td>
                          <strong>{c.name}</strong>
                          <div className="muted-line">
                            {enabledActionCount(actions)} ação(ões) ligada(s)
                          </div>
                        </td>
                        <td>
                          {c.target_type === 'tag' ? (
                            <>
                              <span className="tag">{c.target_tag_name || c.target_tag_id}</span>
                              <div className="muted-line">tag do ixBrowser</div>
                            </>
                          ) : (
                            <>
                              <strong>{c.target_profile_name || c.target_profile_id}</strong>
                              <div className="muted-line">perfil individual</div>
                            </>
                          )}
                        </td>
                        <td>
                          {KIND_LABEL[c.schedule_kind] ?? c.schedule_kind}
                          <div className="muted-line">
                            {c.scheduled_at ? formatDateTime(c.scheduled_at) : '—'}
                          </div>
                          {c.schedule_kind === 'daily' || c.schedule_kind === 'interval' ? (
                            <div className="muted-line">{weekdaysLabel(c.weekdays)}</div>
                          ) : null}
                          {c.schedule_kind === 'interval' ? (
                            <div className="muted-line">a cada {c.interval_minutes} min</div>
                          ) : null}
                          {c.end_date ? (
                            <div className="muted-line">até {formatDateTime(c.end_date)}</div>
                          ) : null}
                        </td>
                        <td>
                          <span className={`status ${STATUS_CLASS[c.status] ?? 'status-pending'}`}>
                            {c.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="mono">{formatDateTime(c.next_run_at)}</td>
                        <td className="mono">{progress}</td>
                        <td>
                          <div className="row-actions">
                            {c.status === 'pausada' ? (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => act('resume', c)}
                              >
                                Retomar
                              </button>
                            ) : null}
                            {c.status === 'agendada' || isActive ? (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => act('pause', c)}
                              >
                                Pausar
                              </button>
                            ) : null}
                            {c.status === 'agendada' && !isActive ? (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  if (
                                    c.next_run_at &&
                                    new Date(c.next_run_at).getTime() > Date.now() &&
                                    !confirm(
                                      `Esta campanha está marcada para ${formatDateTime(c.next_run_at)}. Iniciar agora mesmo assim?`,
                                    )
                                  ) {
                                    return
                                  }
                                  void act('start', c)
                                }}
                                disabled={busy}
                              >
                                Iniciar agora
                              </button>
                            ) : null}
                            {c.status !== 'cancelada' && c.status !== 'concluida' ? (
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => act('cancel', c)}
                              >
                                Cancelar
                              </button>
                            ) : null}
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                setExpanded((prev) => (prev === c.id ? '' : c.id))
                              }
                            >
                              Resultados
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => act('delete', c)}
                            >
                              Excluir
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expanded === c.id ? (
                        <tr key={`${c.id}-results`} className="schedule-results-row">
                          <td colSpan={7} className="schedule-results-cell">
                            {resultsFor(c.id).length === 0 ? (
                              <div className="muted">Nenhum resultado registrado.</div>
                            ) : (
                              <div className="schedule-results">
                                <table>
                                  <thead>
                                    <tr>
                                      <th>Horário</th>
                                      <th>Perfil</th>
                                      <th>Status</th>
                                      <th>Feito</th>
                                      <th>Falhas</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {resultsFor(c.id).map((r) => (
                                      <tr key={r.id}>
                                        <td className="mono">{formatDateTime(r.finished_at)}</td>
                                        <td>{r.profile_name}</td>
                                        <td>{r.status}</td>
                                        <td className="warmup-cell-actions">
                                          {r.actions_done.length === 0 ? (
                                            <span className="muted">—</span>
                                          ) : (
                                            r.actions_done.map((a, i) => <div key={i}>{a}</div>)
                                          )}
                                        </td>
                                        <td className="warmup-cell-failures">
                                          {r.failures.length === 0 ? (
                                            <span className="muted">—</span>
                                          ) : (
                                            r.failures.map((f, i) => <div key={i}>{f}</div>)
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
        {campaigns.length > 0 ? (
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            totalItems={campaigns.length}
            itemLabel="campanha(s)"
            onPageChange={changePage}
            onPageSizeChange={changePageSize}
          />
        ) : null}
      </section>
    </>
  )
}

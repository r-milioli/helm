/**
 * Cliente CDP mínimo para falar com o navegador aberto pelo ixBrowser.
 *
 * O `profile-open` devolve `debugging_address` (ex.: `127.0.0.1:53421`).
 * A partir dele listamos as páginas em `/json/list` e abrimos um WebSocket
 * direto no alvo da página, sem precisar de Playwright/Puppeteer.
 */

interface PendingCall {
  resolve: (value: any) => void
  reject: (reason: unknown) => void
  timer: NodeJS.Timeout
}

interface PageTarget {
  id: string
  type: string
  url: string
  webSocketDebuggerUrl?: string
}

const DEFAULT_TIMEOUT = 30_000

function wsCtor(): new (url: string) => any {
  const ctor = (globalThis as any).WebSocket
  if (!ctor) {
    throw new Error('WebSocket indisponível neste runtime do Electron.')
  }
  return ctor
}

function normalizeAddress(raw: string): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) throw new Error('debugging_address vazio')
  const withoutScheme = trimmed.replace(/^https?:\/\//i, '').replace(/^ws:\/\//i, '')
  return withoutScheme.replace(/\/+$/, '')
}

export async function listPageTargets(address: string): Promise<PageTarget[]> {
  const base = normalizeAddress(address)
  const res = await fetch(`http://${base}/json/list`)
  if (!res.ok) throw new Error(`CDP /json/list respondeu ${res.status}`)
  const parsed = (await res.json()) as PageTarget[]
  return Array.isArray(parsed) ? parsed.filter((t) => t.type === 'page') : []
}

export function pickTarget(targets: PageTarget[], prefer = 'facebook'): PageTarget | null {
  if (targets.length === 0) return null
  const match = targets.find((t) => t.url.toLowerCase().includes(prefer))
  return match ?? targets[0]
}

export async function waitForPageTarget(
  address: string,
  prefer = 'facebook',
  timeoutMs = 20_000,
): Promise<PageTarget> {
  const started = Date.now()
  let lastError: unknown
  while (Date.now() - started < timeoutMs) {
    try {
      const targets = await listPageTargets(address)
      const target = pickTarget(targets, prefer)
      if (target?.webSocketDebuggerUrl) return target
    } catch (err) {
      lastError = err
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  const detail = lastError instanceof Error ? ` (${lastError.message})` : ''
  throw new Error(`Não foi possível acessar o navegador do perfil${detail}`)
}

export class CdpSession {
  private readonly ws: any
  private nextId = 1
  private readonly pending = new Map<number, PendingCall>()
  private closed = false

  private constructor(ws: any) {
    this.ws = ws
  }

  static async connect(webSocketDebuggerUrl: string): Promise<CdpSession> {
    const Ctor = wsCtor()
    const ws = new Ctor(webSocketDebuggerUrl)
    const session = new CdpSession(ws)

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timeout ao conectar no CDP')), 15_000)
      ws.addEventListener('open', () => {
        clearTimeout(timer)
        resolve()
      })
      ws.addEventListener('error', () => {
        clearTimeout(timer)
        reject(new Error('Falha ao abrir WebSocket do CDP'))
      })
    })

    ws.addEventListener('message', (event: any) => session.handleMessage(event.data))
    ws.addEventListener('close', () => session.handleClose())
    return session
  }

  private handleMessage(data: unknown) {
    let parsed: any
    try {
      parsed = JSON.parse(String(data))
    } catch {
      return
    }
    if (typeof parsed?.id !== 'number') return
    const call = this.pending.get(parsed.id)
    if (!call) return
    this.pending.delete(parsed.id)
    clearTimeout(call.timer)
    if (parsed.error) {
      call.reject(new Error(parsed.error.message || 'Erro CDP'))
    } else {
      call.resolve(parsed.result)
    }
  }

  private handleClose() {
    this.closed = true
    for (const [id, call] of this.pending) {
      clearTimeout(call.timer)
      call.reject(new Error('Conexão CDP encerrada'))
      this.pending.delete(id)
    }
  }

  send(method: string, params: Record<string, unknown> = {}, timeoutMs = DEFAULT_TIMEOUT): Promise<any> {
    if (this.closed) return Promise.reject(new Error('Conexão CDP encerrada'))
    const id = this.nextId++
    const payload = JSON.stringify({ id, method, params })
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Timeout CDP em ${method}`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      try {
        this.ws.send(payload)
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(err)
      }
    })
  }

  /** Executa uma expressão no contexto da página e devolve o valor. */
  async eval<T = unknown>(expression: string, timeoutMs = DEFAULT_TIMEOUT): Promise<T> {
    const result = await this.send(
      'Runtime.evaluate',
      {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true,
      },
      timeoutMs,
    )
    if (result?.exceptionDetails) {
      const message =
        result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text ||
        'Erro ao executar script na página'
      throw new Error(message)
    }
    return result?.result?.value as T
  }

  async navigate(url: string, timeoutMs = 45_000): Promise<void> {
    await this.send('Page.enable')
    await this.send('Page.navigate', { url })
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      const ready = await this.eval<string>('document.readyState').catch(() => '')
      if (ready === 'complete' || ready === 'interactive') return
      await new Promise((r) => setTimeout(r, 400))
    }
  }

  async currentUrl(): Promise<string> {
    return this.eval<string>('location.href').catch(() => '')
  }

  /**
   * Move o mouse de verdade no navegador.
   *
   * O seletor de reações do Facebook só abre com eventos de ponteiro reais,
   * então não basta disparar eventos sintéticos via JavaScript.
   */
  async moveMouse(x: number, y: number): Promise<void> {
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(x),
      y: Math.round(y),
      button: 'none',
    })
  }

  /** Move o mouse com um pequeno trajeto, como um usuário faria. */
  async hoverAt(x: number, y: number): Promise<void> {
    const steps = 4
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps
      await this.moveMouse(x - (1 - t) * 18, y - (1 - t) * 12)
      await new Promise((r) => setTimeout(r, 60))
    }
    await this.moveMouse(x, y)
  }

  /** Clica com o mouse real na posição indicada. */
  async clickAt(x: number, y: number): Promise<void> {
    const base = { x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 }
    await this.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' })
    await new Promise((r) => setTimeout(r, 60))
    await this.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' })
  }

  /**
   * Insere texto no elemento focado.
   *
   * A caixa de comentário do Facebook é um editor Lexical: atribuir
   * `textContent` às vezes só aparece depois, e eventos sintéticos de tecla
   * costumam ser ignorados. `Input.insertText` escreve como digitação real.
   */
  async insertText(text: string): Promise<void> {
    await this.send('Input.insertText', { text })
  }

  /** Pressiona Enter no elemento focado, como envio de comentário. */
  async pressEnter(): Promise<void> {
    const key = {
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    }
    await this.send('Input.dispatchKeyEvent', { ...key, type: 'rawKeyDown' })
    await this.send('Input.dispatchKeyEvent', { ...key, type: 'char', text: '\r' })
    await this.send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' })
  }

  close() {
    if (this.closed) return
    this.closed = true
    try {
      this.ws.close()
    } catch {
      /* ignora */
    }
  }
}

export async function connectToProfileBrowser(
  debuggingAddress: string,
  prefer = 'facebook',
): Promise<CdpSession> {
  const target = await waitForPageTarget(debuggingAddress, prefer)
  if (!target.webSocketDebuggerUrl) {
    throw new Error('Alvo da página sem webSocketDebuggerUrl')
  }
  return CdpSession.connect(target.webSocketDebuggerUrl)
}

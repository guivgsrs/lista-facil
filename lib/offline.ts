// Modo mercado sem internet: a lista fica guardada no aparelho e as mudanças
// entram numa fila, enviada ao servidor quando a conexão voltar.
import type { ListItem } from './types'

export type Op =
  | { action: 'update_item'; item_id: string; status: ListItem['status'] }
  | { action: 'edit_item'; item_id: string; name: string; qty: number; section: string | null }
  | { action: 'delete_item'; item_id: string }
  | { action: 'add_item'; id: string; list_id: string; name: string; qty: number; section: string; remember_section: boolean; order_index: number }

export interface CachedList { listId: string; items: ListItem[] }

const LIST_KEY = 'lista-facil:lista'
const QUEUE_KEY = 'lista-facil:fila'
const TIMEOUT = 8000

// Cópia em memória: vale mesmo se o aparelho não deixar gravar
const memory = new Map<string, unknown>()

function read<T>(key: string, fallback: T): T {
  if (memory.has(key)) return memory.get(key) as T
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  memory.set(key, value)
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch { /* sem espaço ou bloqueado: segue em memória */ }
}

export const readList = () => read<CachedList | null>(LIST_KEY, null)
export const saveList = (list: CachedList | null) => write(LIST_KEY, list)
const readQueue = () => read<Op[]>(QUEUE_KEY, [])

// Muda a cada alteração local: resposta do servidor pedida antes dela é descartada
let version = 0
let sending: Promise<boolean> | null = null

export function enqueue(op: Op) {
  version++
  write(QUEUE_KEY, [...readQueue(), op])
  flush()
}

export function timedFetch(url: string, init: RequestInit = {}) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT)
  return fetch(url, { ...init, signal: abort.signal }).finally(() => clearTimeout(timer))
}

async function send(): Promise<boolean> {
  let sent = 0
  for (let op = readQueue()[0]; op; op = readQueue()[0]) {
    try {
      const res = await timedFetch('/api/list', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) })
      // Sem servidor: tenta depois. Pedido recusado (4xx) nunca vai passar: descarta.
      if (res.status >= 500 || res.status === 408 || res.status === 429) return false
      if (!res.ok) console.error('Mudança recusada pelo servidor', res.status, op)
    } catch {
      return false
    }
    write(QUEUE_KEY, readQueue().slice(1))
    sent++
  }
  if (sent) setTimeout(() => window.dispatchEvent(new Event('lista-enviada')))
  return true
}

/** Envia o que estiver pendente. true = nada ficou na fila. */
export function flush(): Promise<boolean> {
  sending ??= send().finally(() => { sending = null })
  return sending
}

/**
 * Lista mais nova do servidor. undefined = não deu (sem internet ou mudou algo
 * aqui no meio do caminho); null = o servidor não tem lista para o mercado.
 */
export async function fetchList(): Promise<CachedList | null | undefined> {
  if (!(await flush())) return undefined
  const before = version
  try {
    const res = await timedFetch('/api/list', { cache: 'no-store' })
    if (!res.ok) return undefined
    const data = await res.json()
    if (version !== before || readQueue().length) return undefined
    if (!data.list || data.list.status === 'draft') return null
    return { listId: data.list.id, items: data.items ?? [] }
  } catch {
    return undefined
  }
}

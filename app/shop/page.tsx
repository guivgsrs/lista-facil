'use client'

import { useCallback, useEffect, useState } from 'react'
import { SearchX, ShoppingCart, Camera, Pencil, Plus, Undo2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { SECTIONS, assignSection, getSectionOrder } from '@/lib/store-map'
import type { ItemStatus, ListItem, SectionGroup } from '@/lib/types'
import ItemSheet, { type ItemDraft } from './ItemSheet'

type PageState = 'loading' | 'empty' | 'shopping'

async function patchList(body: object) {
  const res = await fetch('/api/list', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

function SegmentedControl({ active }: { active: 'edit' | 'shop' }) {
  const [pending, setPending] = useState<'edit' | 'shop' | null>(null)
  const router = useRouter()

  const effectiveActive = pending ?? active

  function handleNav(target: 'edit' | 'shop') {
    if (target === active) return
    setPending(target)
    setTimeout(() => router.push(target === 'edit' ? '/' : '/shop'), 200)
  }

  const segStyle = (tab: 'edit' | 'shop'): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 5, padding: '6px 14px',
    borderRadius: 7, fontSize: 13,
    background: effectiveActive === tab ? 'var(--bg-elevated)' : 'transparent',
    color: effectiveActive === tab ? 'var(--label-primary)' : 'var(--label-secondary)',
    fontWeight: effectiveActive === tab ? 600 : 400,
    boxShadow: effectiveActive === tab ? '0 1px 3px rgba(0,0,0,0.18)' : 'none',
    transition: 'background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease',
    border: 'none', cursor: 'pointer', fontFamily: 'inherit',
  })

  return (
    <div style={{ display: 'flex', background: 'var(--fill-tertiary)', borderRadius: 9, padding: 2, gap: 2 }}>
      <button onClick={() => handleNav('edit')} style={segStyle('edit')}>
        <Pencil size={13} aria-hidden={true} />Criar
      </button>
      <button onClick={() => handleNav('shop')} style={segStyle('shop')}>
        <ShoppingCart size={13} aria-hidden={true} />Mercado
      </button>
    </div>
  )
}

export default function ShopPage() {
  const [pageState, setPageState] = useState<PageState>('loading')
  const [allItems, setAllItems]   = useState<ListItem[]>([])
  const [updating, setUpdating]   = useState<Set<string>>(new Set())
  const [listId, setListId]       = useState('')
  const [editing, setEditing]     = useState<ListItem | 'new' | null>(null)
  const [error, setError]         = useState('')
  const closeSheet = useCallback(() => setEditing(null), [])

  const loadList = useCallback(async () => {
    setPageState('loading')
    try {
      const res  = await fetch('/api/list')
      const data = await res.json()
      if (!data.list || data.list.status === 'draft') { setPageState('empty'); return }
      setListId(data.list.id)
      setAllItems(data.items ?? [])
      setPageState('shopping')
    } catch (err) {
      console.error('Erro ao carregar lista', err)
      setPageState('empty')
    }
  }, [])

  useEffect(() => { loadList() }, [loadList])

  // Aplica a mudança na tela e grava; se falhar, volta como estava
  async function persist(item: ListItem, next: ListItem | null, body: object, failure: string) {
    setError('')
    setUpdating(p => new Set(p).add(item.id))
    setAllItems(p => next ? p.map(i => i.id === item.id ? next : i) : p.filter(i => i.id !== item.id))
    try {
      const data = await patchList(body)
      if (data.item) setAllItems(p => p.map(i => i.id === item.id ? data.item : i))
    } catch (err) {
      console.error(failure, err)
      setAllItems(p => next ? p.map(i => i.id === item.id ? item : i) : [...p, item])
      setError(failure)
    }
    setUpdating(p => { const n = new Set(p); n.delete(item.id); return n })
  }

  function setStatus(item: ListItem, status: ItemStatus) {
    persist(item, { ...item, status }, { action: 'update_item', item_id: item.id, status },
      `Não deu para atualizar "${item.name}". Tente de novo.`)
  }

  async function saveItem(draft: ItemDraft) {
    const item = editing === 'new' ? null : editing
    setEditing(null)
    if (item) {
      const moved = draft.section !== null
      if (!moved && draft.name === item.name && draft.qty === item.qty) return
      persist(item,
        { ...item, name: draft.name, qty: draft.qty, section: draft.section ?? item.section,
          status: moved && item.status === 'not_found' ? 'pending' : item.status },
        { action: 'edit_item', item_id: item.id, name: draft.name, qty: draft.qty, section: draft.section },
        `Não deu para salvar "${item.name}". Tente de novo.`)
      return
    }
    setError('')
    try {
      const data = await patchList({
        action: 'add_item', list_id: listId, name: draft.name, qty: draft.qty,
        section: draft.section ?? assignSection(draft.name), remember_section: draft.section !== null,
        order_index: Math.max(-1, ...allItems.map(i => i.order_index)) + 1,
      })
      setAllItems(p => [...p, data.item])
    } catch (err) {
      console.error('Erro ao incluir item', err)
      setError(`Não deu para incluir "${draft.name}". Tente de novo.`)
    }
  }

  function removeItem() {
    const item = editing
    setEditing(null)
    if (item && item !== 'new') {
      persist(item, null, { action: 'delete_item', item_id: item.id }, `Não deu para remover "${item.name}". Tente de novo.`)
    }
  }

  const buildSections = useCallback((items: ListItem[]): SectionGroup[] => {
    const map = new Map<string, ListItem[]>()
    for (const item of items) {
      const sec = item.status === 'not_found' ? 'covabra' : item.section
      if (!map.has(sec)) map.set(sec, [])
      map.get(sec)!.push(item)
    }
    const groups: SectionGroup[] = []
    for (const [id, sec] of map.entries()) {
      const def = SECTIONS.find(s => s.id === id)
      groups.push({
        id, name: def?.name ?? 'Sem seção', store: def?.store ?? 'assai',
        order: getSectionOrder(id),
        items: [
          ...sec.filter(i => i.status !== 'found'),
          ...sec.filter(i => i.status === 'found'),
        ],
      })
    }
    return groups.sort((a, b) => a.order - b.order)
  }, [])

  const sections      = buildSections(allItems)
  const total         = allItems.length
  const done          = allItems.filter(i => i.status === 'found').length
  const progress      = total > 0 ? done / total : 0
  const allDone       = total > 0 && done === total
  const assai         = sections.filter(s => s.store === 'assai')
  const farmacia      = sections.filter(s => s.store === 'farmacia')
  const covabra       = sections.filter(s => s.store === 'covabra')

  // ── LOADING ────────────────────────────────────────────────
  if (pageState === 'loading') return (
    <main style={{ minHeight: '100dvh', background: 'var(--bg)' }}>
      <header className="apple-header" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'center' }}>
        <div className="skeleton" style={{ height: 32, width: 160, borderRadius: 9 }} />
      </header>
      <div style={{ padding: '14px 20px 14px' }}>
        <div className="skeleton" style={{ height: 28, width: '45%', marginBottom: 6, borderRadius: 8 }} />
        <div className="skeleton" style={{ height: 14, width: '28%', marginBottom: 14 }} />
        <div className="skeleton" style={{ height: 4, marginBottom: 20, borderRadius: 2 }} />
      </div>
      <div style={{ padding: '0 16px' }}>
        <div style={{ background: 'var(--bg-card)', borderRadius: 12, overflow: 'hidden' }}>
          {[78, 55, 70, 62, 80, 50].map((w, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderBottom: i < 5 ? '0.5px solid var(--separator-inset)' : 'none' }}>
              <div className="skeleton" style={{ height: 17, flex: 1, width: `${w}%`, borderRadius: 6 }} />
              <div className="skeleton" style={{ width: 26, height: 26, borderRadius: '50%', flexShrink: 0 }} />
            </div>
          ))}
        </div>
      </div>
    </main>
  )

  // ── EMPTY ──────────────────────────────────────────────────
  if (pageState === 'empty') return (
    <main style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 32px' }}>
      <div style={{ width: 72, height: 72, borderRadius: 20, background: 'var(--blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
        <ShoppingCart size={34} color="#fff" strokeWidth={1.8} />
      </div>
      <h2 style={{ fontSize: 26, fontWeight: 700, margin: '0 0 10px', letterSpacing: -0.4, textAlign: 'center' }}>Nenhuma lista ativa</h2>
      <p style={{ color: 'var(--label-secondary)', fontSize: 16, textAlign: 'center', margin: '0 0 36px', lineHeight: 1.55, maxWidth: 260 }}>
        Crie uma lista primeiro para poder usá-la no mercado
      </p>
      <Link
        href="/edit"
        style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--blue)', color: '#fff', borderRadius: 14, padding: '16px 32px', fontSize: 17, fontWeight: 600, textDecoration: 'none', boxShadow: '0 4px 20px rgba(0,122,255,0.3)' }}
      >
        <Camera size={21} />
        Criar lista de compras
      </Link>
      <button
        onClick={loadList}
        style={{ marginTop: 16, background: 'none', border: 'none', color: 'var(--label-secondary)', fontSize: 15, cursor: 'pointer', padding: '10px 20px' }}
      >
        Já criei, atualizar
      </button>
    </main>
  )

  // ── SHOPPING ───────────────────────────────────────────────
  return (
    <>
    <main style={{ minHeight: '100dvh', background: 'var(--bg)', paddingBottom: 'calc(48px + env(safe-area-inset-bottom))' }}>

      {/* Nav bar */}
      <header className="apple-header" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'center' }}>
        <SegmentedControl active="shop" />
      </header>

      {/* Sub-header: título + contagem + progress */}
      <div className="apple-header" style={{ padding: '14px 20px 14px' }}>
        <h1 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, letterSpacing: -0.4, color: 'var(--label-primary)' }}>
          {allDone ? 'Tudo certo!' : 'Lista de mercado'}
        </h1>
        <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--label-secondary)' }}>
          {done} de {total} itens
        </p>
        <div style={{ height: 4, background: 'var(--fill-tertiary)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{
            height: '100%', borderRadius: 2,
            width: `${progress * 100}%`,
            background: allDone ? 'var(--green)' : 'var(--blue)',
            transition: 'width 0.45s cubic-bezier(0.25, 0.46, 0.45, 0.94), background 0.3s ease',
          }} />
        </div>
      </div>

      <div style={{ padding: '20px 16px 0' }}>

        {error && (
          <p role="alert" style={{ margin: '0 4px 12px', fontSize: 14, color: 'var(--red)' }}>{error}</p>
        )}

        {/* Assaí */}
        {assai.length > 0 && (
          <>
            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--label-tertiary)', textTransform: 'uppercase', letterSpacing: 0.6, margin: '0 4px 6px' }}>
              Assaí Atacadista
            </p>
            {assai.map(s => (
              <SectionBlock key={s.id} section={s} isExternalStore={false} onStatus={setStatus} onEdit={setEditing} updating={updating} />
            ))}
          </>
        )}

        {/* Farmácia */}
        {farmacia.length > 0 && (
          <>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--blue)', letterSpacing: 0.2, margin: '24px 4px 6px' }}>
              Farmácia
            </p>
            {farmacia.map(s => (
              <SectionBlock key={s.id} section={s} isExternalStore={true} onStatus={setStatus} onEdit={setEditing} updating={updating} />
            ))}
          </>
        )}

        {/* Covabra */}
        {covabra.length > 0 && (
          <>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--orange)', letterSpacing: 0.2, margin: '24px 4px 6px' }}>
              Covabra
            </p>
            {covabra.map(s => (
              <SectionBlock key={s.id} section={s} isExternalStore={true} onStatus={setStatus} onEdit={setEditing} updating={updating} />
            ))}
          </>
        )}

        <button
          onClick={() => setEditing('new')}
          style={{ width: '100%', minHeight: 48, marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'var(--bg-card)', border: 'none', borderRadius: 12, color: 'var(--blue)', fontSize: 17, fontWeight: 500, cursor: 'pointer' }}
        >
          <Plus size={18} aria-hidden={true} />Adicionar item
        </button>

      </div>
    </main>
    {/* Fora do <main>: a animação de entrada dele prenderia o position: fixed */}
    {editing && <ItemSheet item={editing === 'new' ? null : editing} onSave={saveItem} onRemove={removeItem} onClose={closeSheet} />}
    </>
  )
}

/* ── SectionBlock ─────────────────────────────────────────── */
function SectionBlock({ section, isExternalStore, onStatus, onEdit, updating }: {
  section: SectionGroup
  isExternalStore: boolean
  onStatus: (item: ListItem, status: ItemStatus) => void
  onEdit:   (item: ListItem) => void
  updating: Set<string>
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <p style={{ margin: '0 4px 5px', fontSize: 14, fontWeight: 600, color: 'var(--label-secondary)' }}>
        {section.name}
      </p>
      <div style={{ background: 'var(--bg-card)', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
        {section.items.map((item, idx) => (
          <CheckRow
            key={item.id}
            item={item}
            isLast={idx === section.items.length - 1}
            loading={updating.has(item.id)}
            hideCovabraBtn={isExternalStore}
            onToggle={() => onStatus(item, item.status === 'found' ? 'pending' : 'found')}
            onCovabra={() => onStatus(item, 'not_found')}
            onRestore={() => onStatus(item, 'pending')}
            onEdit={() => onEdit(item)}
          />
        ))}
      </div>
    </div>
  )
}

/* ── CheckRow ─────────────────────────────────────────────── */
function CheckRow({ item, isLast, loading, hideCovabraBtn, onToggle, onCovabra, onRestore, onEdit }: {
  item:           ListItem
  isLast:         boolean
  loading:        boolean
  hideCovabraBtn: boolean
  onToggle:       () => void
  onCovabra:      () => void
  onRestore:      () => void
  onEdit:         () => void
}) {
  const checked = item.status === 'found'
  const showCovabra = !hideCovabraBtn && !checked && item.status !== 'not_found'

  return (
    <div>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '13px 16px', minHeight: 50,
        opacity: loading ? 0.55 : 1,
        transition: 'opacity 0.15s ease',
      }}>
        {/* Covabra icon — LEFT side, only when applicable */}
        {showCovabra && (
          <button
            onClick={onCovabra}
            disabled={loading}
            aria-label="Mover para Covabra"
            style={{
              background: 'var(--fill-tertiary)',
              border: 'none', borderRadius: 8,
              padding: '10px 10px', minHeight: 44,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', flexShrink: 0,
            }}
          >
            <SearchX size={16} color="var(--label-secondary)" aria-hidden={true} />
          </button>
        )}

        {/* Desfaz o "não achei" */}
        {item.status === 'not_found' && (
          <button
            onClick={onRestore}
            disabled={loading}
            aria-label={`Desfazer "não achei" de ${item.name}`}
            style={{ background: 'var(--fill-tertiary)', border: 'none', borderRadius: 8, padding: '10px 10px', minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
          >
            <Undo2 size={16} color="var(--orange)" aria-hidden={true} />
          </button>
        )}

        {/* Name — marcado: toque desmarca; senão abre a edição */}
        <button
          onClick={checked ? onToggle : onEdit}
          disabled={loading}
          aria-label={checked ? `Desmarcar ${item.name}` : `Editar ${item.name}`}
          style={{ flex: 1, minWidth: 0, minHeight: 44, padding: 0, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 6, textAlign: 'left', cursor: 'pointer' }}
        >
          <span style={{
            fontSize: 17, fontWeight: checked ? 400 : 500,
            color: checked ? 'var(--label-tertiary)' : 'var(--label-primary)',
            textDecoration: checked ? 'line-through' : 'none',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            transition: 'color 0.2s ease',
          }}>
            {(item.qty ?? 1) > 1 && (
              <span style={{ fontSize: 14, fontWeight: 700, color: checked ? 'var(--label-tertiary)' : 'var(--blue)', marginRight: 5 }}>
                ×{item.qty}
              </span>
            )}
            {item.name}
          </span>
          {!checked && <Pencil size={13} color="var(--label-tertiary)" style={{ flexShrink: 0 }} aria-hidden={true} />}
        </button>

        {/* Circle — 44pt tap area, 26pt visual — RIGHT side */}
        <button
          onClick={onToggle}
          disabled={loading}
          aria-label={checked ? 'Desmarcar' : 'Marcar como encontrado'}
          style={{
            width: 44, height: 44, borderRadius: '50%', flexShrink: 0, padding: 0,
            border: 'none', background: 'transparent',
            cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <div style={{
            width: 26, height: 26, borderRadius: '50%',
            border: checked ? 'none' : '2px solid var(--gray3)',
            background: checked ? 'var(--green)' : 'transparent',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'background 0.2s ease, border-color 0.2s ease',
            pointerEvents: 'none',
          }}>
            {checked && (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden={true}>
                <path d="M2.5 7L5.5 10L11.5 4" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </button>
      </div>
      {!isLast && <div className="list-separator" />}
    </div>
  )
}

'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { SECTIONS, getSectionName } from '@/lib/store-map'
import type { ListItem } from '@/lib/types'

const OPTIONS = SECTIONS.filter(s => s.id !== 'sem_secao')

export interface ItemDraft {
  name: string
  qty: number
  /** Corredor escolhido à mão; null = não mexeu */
  section: string | null
}

const cell: React.CSSProperties = {
  width: '100%', minHeight: 48, padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
  border: 'none', background: 'transparent', color: 'var(--label-primary)', fontSize: 17, textAlign: 'left',
}
const group: React.CSSProperties = { background: 'var(--sheet-cell)', borderRadius: 12, overflow: 'hidden', marginBottom: 24 }
const headerBtn: React.CSSProperties = { minWidth: 80, minHeight: 44, border: 'none', background: 'transparent', color: 'var(--blue)', fontSize: 17, padding: '0 8px', cursor: 'pointer' }
const stepBtn: React.CSSProperties = { width: 44, height: 36, border: 'none', borderRadius: 8, background: 'var(--fill-tertiary)', color: 'var(--blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }

/** Folha inferior para incluir (item = null), editar ou remover um item da lista. */
export default function ItemSheet({ item, onSave, onRemove, onClose }: {
  item: ListItem | null
  onSave: (draft: ItemDraft) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [name, setName]         = useState(item?.name ?? '')
  const [qty, setQty]           = useState(item?.qty ?? 1)
  const [section, setSection]   = useState<string | null>(null)
  const [picking, setPicking]   = useState(false)
  const [confirming, setConfirming] = useState(false)

  // Item "não achei" aparece no Covabra
  const current = section ?? (item ? (item.status === 'not_found' ? 'covabra' : item.section) : null)
  const valid = name.trim().length > 0

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  function save(e?: React.FormEvent) {
    e?.preventDefault()
    if (valid) onSave({ name: name.trim(), qty, section })
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onClick={e => e.stopPropagation()} onSubmit={save}>
        {/* Ações no topo: o teclado do iPhone não as cobre */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 8px' }}>
          {picking ? (
            <button type="button" onClick={() => setPicking(false)} style={{ ...headerBtn, display: 'flex', alignItems: 'center' }}>
              <ChevronLeft size={20} aria-hidden={true} />Voltar
            </button>
          ) : (
            <button type="button" onClick={onClose} style={{ ...headerBtn, textAlign: 'left' }}>Cancelar</button>
          )}
          <h2 id="sheet-title" style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>
            {picking ? 'Corredor' : item ? 'Editar item' : 'Novo item'}
          </h2>
          {picking
            ? <span style={{ minWidth: 80 }} />
            : <button type="submit" disabled={!valid} style={{ ...headerBtn, fontWeight: 600, textAlign: 'right', opacity: valid ? 1 : 0.4 }}>Salvar</button>}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '8px 16px calc(16px + env(safe-area-inset-bottom))' }}>
          {picking ? (
            <div style={group}>
              {OPTIONS.map((s, i) => (
                <div key={s.id}>
                  <button type="button" onClick={() => { setSection(s.id); setPicking(false) }} aria-pressed={s.id === current}
                    style={{ ...cell, fontWeight: s.id === current ? 600 : 400, cursor: 'pointer' }}>
                    {s.name}
                    {s.id === current && <Check size={20} color="var(--blue)" aria-hidden={true} />}
                  </button>
                  {i < OPTIONS.length - 1 && <div className="list-separator" />}
                </div>
              ))}
            </div>
          ) : (
            <>
              <div style={group}>
                <input
                  autoFocus={!item}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  aria-label="Nome do item"
                  placeholder="Nome do item"
                  enterKeyHint="done"
                  style={{ ...cell, outline: 'none', caretColor: 'var(--blue)' }}
                />
                <div className="list-separator" />
                <div style={cell}>
                  Quantidade
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" aria-label="Diminuir" onClick={() => setQty(q => Math.max(1, q - 1))} style={stepBtn}><Minus size={18} aria-hidden={true} /></button>
                    <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 600 }}>{qty}</span>
                    <button type="button" aria-label="Aumentar" onClick={() => setQty(q => q + 1)} style={stepBtn}><Plus size={18} aria-hidden={true} /></button>
                  </div>
                </div>
                <div className="list-separator" />
                <button type="button" onClick={() => setPicking(true)} style={{ ...cell, cursor: 'pointer' }}>
                  Corredor
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--label-secondary)' }}>
                    {current ? getSectionName(current) : 'Automático'}
                    <ChevronRight size={18} aria-hidden={true} />
                  </span>
                </button>
              </div>

              {item && (
                <div style={group}>
                  <button type="button" onClick={() => confirming ? onRemove() : setConfirming(true)}
                    style={{ ...cell, justifyContent: 'center', color: 'var(--red)', fontWeight: confirming ? 600 : 400, cursor: 'pointer' }}>
                    {confirming ? 'Toque de novo para remover' : 'Remover da lista'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </form>
    </div>
  )
}

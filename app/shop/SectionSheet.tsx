'use client'

import { useEffect } from 'react'
import { Check, X } from 'lucide-react'
import { SECTIONS } from '@/lib/store-map'
import type { ListItem } from '@/lib/types'

const OPTIONS = SECTIONS.filter(s => s.id !== 'sem_secao')

/** Folha inferior para corrigir o corredor de um item. */
export default function SectionSheet({ item, onSelect, onClose }: {
  item: ListItem
  onSelect: (sectionId: string) => void
  onClose: () => void
}) {
  // Item "não achei" aparece no Covabra, então nenhuma opção vem marcada além dele
  const current = item.status === 'not_found' ? 'covabra' : item.section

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

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onClick={e => e.stopPropagation()}>
        <div style={{ width: 36, height: 5, borderRadius: 3, background: 'var(--fill-primary)', margin: '6px auto 0', flexShrink: 0 }} />

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px 8px 20px' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="sheet-title" style={{ margin: 0, fontSize: 17, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.name}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--label-secondary)' }}>Mudar corredor</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" style={{ width: 44, height: 44, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <X size={20} color="var(--label-secondary)" aria-hidden={true} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', overscrollBehavior: 'contain', padding: '0 16px calc(16px + env(safe-area-inset-bottom))' }}>
          <div style={{ background: 'var(--sheet-cell)', borderRadius: 12, overflow: 'hidden' }}>
            {OPTIONS.map((s, i) => (
              <div key={s.id}>
                <button
                  onClick={() => onSelect(s.id)}
                  aria-pressed={s.id === current}
                  style={{ width: '100%', minHeight: 48, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, border: 'none', background: 'transparent', color: 'var(--label-primary)', fontSize: 17, fontWeight: s.id === current ? 600 : 400, textAlign: 'left', cursor: 'pointer' }}
                >
                  {s.name}
                  {s.id === current && <Check size={20} color="var(--blue)" aria-hidden={true} />}
                </button>
                {i < OPTIONS.length - 1 && <div className="list-separator" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

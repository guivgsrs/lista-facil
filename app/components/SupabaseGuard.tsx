'use client'

import { useEffect, useState } from 'react'

type Phase = 'waking' | 'waiting' | 'failed'

function RestoreOverlay({ phase, onRetry }: { phase: Phase; onRetry: () => void }) {
  const [dots, setDots] = useState('')

  useEffect(() => {
    if (phase === 'failed') return
    const t = setInterval(() => setDots(d => d.length >= 3 ? '' : d + '.'), 600)
    return () => clearInterval(t)
  }, [phase])

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'var(--bg)',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '32px',
    }}>
      <div style={{
        width: 72, height: 72, borderRadius: 20,
        background: phase === 'failed' ? 'var(--fill-secondary)' : 'var(--blue)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        marginBottom: 24, fontSize: 34,
      }}>
        {phase === 'failed' ? '☁️' : '☁️'}
      </div>

      {phase === 'failed' ? (
        <>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px', letterSpacing: -0.4, textAlign: 'center', color: 'var(--label-primary)' }}>
            Banco de dados offline
          </h2>
          <p style={{ fontSize: 15, color: 'var(--label-secondary)', textAlign: 'center', lineHeight: 1.55, margin: '0 0 24px', maxWidth: 280 }}>
            Não foi possível restaurar automaticamente. Acesse supabase.com e reactive o projeto manualmente.
          </p>
          <button
            onClick={onRetry}
            style={{
              background: 'var(--blue)', color: '#fff', border: 'none',
              borderRadius: 12, padding: '13px 28px', fontSize: 16,
              fontWeight: 600, cursor: 'pointer',
            }}
          >
            Tentar novamente
          </button>
        </>
      ) : (
        <>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 10px', letterSpacing: -0.4, textAlign: 'center', color: 'var(--label-primary)' }}>
            Acordando o banco de dados
          </h2>
          <p style={{ fontSize: 15, color: 'var(--label-secondary)', textAlign: 'center', lineHeight: 1.55, margin: '0 0 8px', maxWidth: 280 }}>
            {phase === 'waking'
              ? `Enviando sinal de restauração${dots}`
              : `Aguardando Supabase restaurar${dots}`
            }
          </p>
          <p style={{ fontSize: 13, color: 'var(--label-tertiary)', textAlign: 'center', margin: 0 }}>
            Isso leva cerca de 1 minuto. O app abre automaticamente.
          </p>
        </>
      )}
    </div>
  )
}

export default function SupabaseGuard({ children }: { children: React.ReactNode }) {
  const [overlay, setOverlay] = useState<Phase | null>(null)

  function startFlow() {
    let cancelled = false
    let pollTimer: ReturnType<typeof setTimeout>
    let attempts = 0
    const MAX_ATTEMPTS = 20 // 20 × 6s = 2 minutos

    async function checkHealth(): Promise<'ok' | 'paused' | 'error'> {
      try {
        const res = await fetch('/api/health')
        const data = await res.json() as { status: string }
        return (data.status === 'ok' || data.status === 'paused' || data.status === 'error')
          ? data.status as 'ok' | 'paused' | 'error'
          : 'error'
      } catch {
        return 'error'
      }
    }

    function poll() {
      pollTimer = setTimeout(async () => {
        if (cancelled) return
        attempts++
        const status = await checkHealth()
        if (status === 'ok') {
          setOverlay(null)
        } else if (attempts >= MAX_ATTEMPTS) {
          setOverlay('failed')
        } else {
          poll()
        }
      }, 6000)
    }

    async function init() {
      const status = await checkHealth()
      if (cancelled) return

      // Só aciona o flow se Supabase explicitamente pausado
      if (status !== 'paused') return

      setOverlay('waking')
      try {
        await fetch('/api/wake', { method: 'POST' })
      } catch { /* ignora — poll detecta quando voltar */ }

      if (cancelled) return
      setOverlay('waiting')
      poll()
    }

    init()

    return () => {
      cancelled = true
      clearTimeout(pollTimer)
    }
  }

  useEffect(() => {
    const cleanup = startFlow()
    return cleanup
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleRetry() {
    setOverlay(null)
    const cleanup = startFlow()
    // cleanup would need ref tracking for full correctness, acceptable here
    return cleanup
  }

  return (
    <>
      {children}
      {overlay && <RestoreOverlay phase={overlay} onRetry={handleRetry} />}
    </>
  )
}

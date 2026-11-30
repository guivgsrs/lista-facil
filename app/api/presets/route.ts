import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { applyOverrides, loadOverrides } from '@/lib/section-overrides'

export const dynamic = 'force-dynamic'

// GET /api/presets — todos os itens frequentes
export async function GET() {
  try {
    const [rows, overrides] = await Promise.all([
      sql`SELECT * FROM preset_items ORDER BY name ASC`,
      loadOverrides(),
    ])
    const presets = applyOverrides(rows as Array<{ name: string; section: string }>, overrides)
    return NextResponse.json({ presets })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('GET /api/presets falhou', msg)
    return NextResponse.json({ presets: [], error: msg }, { status: 500 })
  }
}

// POST /api/presets — adiciona um item frequente
export async function POST(req: NextRequest) {
  const body = await req.json()
  try {
    const rows = await sql`
      INSERT INTO preset_items (name, section) VALUES (${body.name}, ${body.section}) RETURNING *
    `
    return NextResponse.json({ preset: rows[0] })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}

// DELETE /api/presets?id=... — remove um item frequente
export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID obrigatório' }, { status: 400 })

  try {
    await sql`DELETE FROM preset_items WHERE id = ${id}`
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 })
  }
}

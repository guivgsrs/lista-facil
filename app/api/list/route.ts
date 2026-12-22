import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { sql } from '@/lib/db'
import { applyOverrides, itemKey, loadOverrides } from '@/lib/section-overrides'
import { SECTIONS, assignSection } from '@/lib/store-map'

export const dynamic = 'force-dynamic'

function errorResponse(err: unknown, fallback = 'Erro no banco de dados') {
  const msg = err instanceof Error ? err.message : String(err)
  console.error(fallback, msg)
  return NextResponse.json({ error: msg || fallback }, { status: 500 })
}

const isSection = (id: unknown) => SECTIONS.some(s => s.id === id)

const rememberSection = (name: string, section: string) => sql`
  INSERT INTO item_sections (name_key, section) VALUES (${itemKey(name)}, ${section})
  ON CONFLICT (name_key) DO UPDATE SET section = EXCLUDED.section, updated_at = NOW()
`

// GET /api/list
//   (sem params)      → lista atual (draft ou active) + itens, em 1 consulta
//   ?overview=true    → lista atual + 6 últimas concluídas, com contagem de itens, em 1 consulta
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)

  try {
    if (searchParams.get('overview') === 'true' || searchParams.get('history') === 'true') {
      const lists = await sql`
        (
          SELECT l.id, l.status, l.created_at,
                 (SELECT count(*)::int FROM list_items i WHERE i.list_id = l.id) AS item_count
          FROM shopping_lists l
          WHERE l.status IN ('draft', 'active')
          ORDER BY l.created_at DESC
          LIMIT 1
        )
        UNION ALL
        (
          SELECT l.id, l.status, l.created_at,
                 (SELECT count(*)::int FROM list_items i WHERE i.list_id = l.id) AS item_count
          FROM shopping_lists l
          WHERE l.status = 'completed'
          ORDER BY l.created_at DESC
          LIMIT 6
        )
      `
      return NextResponse.json({ lists })
    }

    const rows = await sql`
      SELECT
        json_build_object('id', l.id, 'status', l.status, 'created_at', l.created_at) AS list,
        COALESCE(
          (SELECT json_agg(i ORDER BY i.order_index) FROM list_items i WHERE i.list_id = l.id),
          '[]'::json
        ) AS items
      FROM shopping_lists l
      WHERE l.status IN ('draft', 'active')
      ORDER BY l.created_at DESC
      LIMIT 1
    `

    if (rows.length === 0) return NextResponse.json({ list: null, items: [] })
    return NextResponse.json({ list: rows[0].list, items: rows[0].items })
  } catch (err) {
    return errorResponse(err, 'GET /api/list falhou')
  }
}

// POST /api/list — cria uma lista nova (arquiva a atual) numa única transação.
// body: { items: [...], status?: 'draft' | 'active' }
export async function POST(req: NextRequest) {
  const body = await req.json()
  const { items, status } = body as {
    items: Array<{ name: string; section: string; order_index: number; qty: number }>
    status?: 'draft' | 'active'
  }
  const listStatus = status === 'active' ? 'active' : 'draft'
  const listId = randomUUID()

  try {
    const itemsJson = JSON.stringify(
      applyOverrides(items ?? [], await loadOverrides()).map((it, i) => ({
        name: it.name,
        section: it.section,
        order_index: it.order_index ?? i,
        qty: Math.max(1, Math.round(Number(it.qty) || 1)),
      }))
    )

    const [, inserted] = await sql.transaction([
      sql`UPDATE shopping_lists SET status = 'completed' WHERE status IN ('draft', 'active')`,
      sql`INSERT INTO shopping_lists (id, status) VALUES (${listId}, ${listStatus}) RETURNING id, status, created_at`,
      sql`
        INSERT INTO list_items (list_id, name, section, order_index, qty, status)
        SELECT ${listId}, x.name, x.section, x.order_index, x.qty, 'pending'
        FROM json_to_recordset(${itemsJson}::json) AS x(name text, section text, order_index int, qty int)
      `,
    ])
    return NextResponse.json({ list: inserted[0] })
  } catch (err) {
    return errorResponse(err, 'POST /api/list falhou')
  }
}

// PATCH /api/list — atualiza lista ou item, conforme body.action
export async function PATCH(req: NextRequest) {
  const body = await req.json()

  try {
    switch (body.action) {
      case 'finalize':
        if (!body.list_id) break
        await sql`UPDATE shopping_lists SET status = 'active' WHERE id = ${body.list_id}`
        return NextResponse.json({ ok: true })

      case 'update_item':
        if (!body.item_id) break
        await sql`UPDATE list_items SET status = ${body.status} WHERE id = ${body.item_id}`
        return NextResponse.json({ ok: true })

      case 'rename_item': {
        if (!body.item_id) break
        const [item] = applyOverrides([{ name: body.name, section: body.section }], await loadOverrides())
        await sql`UPDATE list_items SET name = ${item.name}, section = ${item.section} WHERE id = ${body.item_id}`
        return NextResponse.json({ ok: true })
      }

      // Edita nome, quantidade e corredor. Corredor escolhido à mão fica memorizado.
      case 'edit_item': {
        const name = String(body.name ?? '').trim()
        const chosen = body.section ?? null
        if (!body.item_id || !name || (chosen && !isSection(chosen))) break
        const [current] = await sql`SELECT * FROM list_items WHERE id = ${body.item_id}`
        if (!current) return NextResponse.json({ error: 'Item não encontrado' }, { status: 404 })

        let section: string = chosen ?? current.section
        if (!chosen && name !== current.name) {
          // Nome corrigido: reclassifica, mantendo o corredor atual se o novo nome não for reconhecido
          const auto = (await loadOverrides()).get(itemKey(name)) ?? assignSection(name)
          if (auto !== 'sem_secao') section = auto
        }
        // Se estava como "não achei" e mudou de corredor, volta a ficar pendente
        const status = chosen && current.status === 'not_found' ? 'pending' : current.status
        const qty = Math.max(1, Math.round(Number(body.qty) || 1))

        const update = sql`UPDATE list_items SET name = ${name}, qty = ${qty}, section = ${section}, status = ${status}
                           WHERE id = ${body.item_id} RETURNING *`
        const [rows] = await sql.transaction(chosen ? [update, rememberSection(name, chosen)] : [update])
        return NextResponse.json({ item: rows[0] })
      }

      case 'delete_item':
        if (!body.item_id) break
        await sql`DELETE FROM list_items WHERE id = ${body.item_id}`
        return NextResponse.json({ ok: true })

      case 'add_item': {
        if (!body.list_id) break
        const qty = Math.max(1, Math.round(Number(body.qty) || 1))
        const draft = { name: String(body.name ?? '').trim(), section: String(body.section) }
        if (!draft.name || !isSection(draft.section)) break
        // Corredor escolhido à mão vale e é memorizado; senão, usa a correção salva
        const [item] = body.remember_section ? [draft] : applyOverrides([draft], await loadOverrides())
        // O id vem do aparelho: reenviar não duplica. Se a lista foi apagada, não faz nada.
        const id = body.id ?? randomUUID()
        const insert = sql`
          INSERT INTO list_items (id, list_id, name, section, order_index, qty, status)
          SELECT ${id}, l.id, ${item.name}, ${item.section}, ${body.order_index ?? 999}, ${qty}, 'pending'
          FROM shopping_lists l WHERE l.id = ${body.list_id}
          ON CONFLICT (id) DO NOTHING
          RETURNING *
        `
        const [rows] = await sql.transaction(
          body.remember_section ? [insert, rememberSection(item.name, item.section)] : [insert]
        )
        return NextResponse.json({ item: rows[0] })
      }

      case 'delete_list':
        if (!body.list_id) break
        // list_items é apagado em cascata (ON DELETE CASCADE)
        await sql`DELETE FROM shopping_lists WHERE id = ${body.list_id}`
        return NextResponse.json({ ok: true })
    }
  } catch (err) {
    return errorResponse(err, `PATCH /api/list (${body.action}) falhou`)
  }

  return NextResponse.json({ error: 'Ação desconhecida' }, { status: 400 })
}

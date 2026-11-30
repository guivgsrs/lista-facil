import { sql } from '@/lib/db'

// Correções de corredor feitas no app. Valem mais que o mapa por palavras-chave (store-map.ts).

/** Chave do item: sem acento, minúsculo, espaços simples e sem plural simples ("Bananas" = "banana"). */
export function itemKey(name: string): string {
  return String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map(word => (word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word))
    .join(' ')
}

export async function loadOverrides(): Promise<Map<string, string>> {
  const rows = await sql`SELECT name_key, section FROM item_sections`
  return new Map(rows.map(r => [r.name_key as string, r.section as string]))
}

/** Troca a seção de cada item pela correção salva, quando houver. */
export function applyOverrides<T extends { name: string; section: string }>(
  items: T[],
  overrides: Map<string, string>,
): T[] {
  return items.map(item => ({ ...item, section: overrides.get(itemKey(item.name)) ?? item.section }))
}

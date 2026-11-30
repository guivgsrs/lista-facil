# CONTEXTO — Lista Fácil

> Leia este arquivo antes de mexer no projeto. Ele substitui o handoff da sessão antiga (que se perdeu).
> Última atualização: 30/11/2026.

## O que é
Web app (PWA-like) de lista de compras do casal, usado no celular.
- Foto da lista manuscrita → Gemini extrai itens + quantidades → cada item é classificado por corredor do **Assaí Atacadista de Indaiatuba** (`lib/store-map.ts`, por palavras-chave).
- Revisão/edição da lista (itens frequentes = "presets") → "Finalizar lista".
- Modo mercado: itens agrupados por corredor; ✓ = peguei; "Não achei" move o item para a seção **Covabra** (outro mercado, visitado no fim). Também há seção Farmácia e "Sem seção confirmada".

## Stack
- Next.js 15.3.9 (App Router) + React 19 + TypeScript + Tailwind (mas a maior parte do estilo é inline, estilo Apple/HIG, dark mode).
- Supabase (Postgres) — projeto ref `heqfkhjzdwhxdbydfqci`, região São Paulo, plano FREE.
- Gemini `gemini-flash-lite-latest` (`lib/gemini.ts`), com retry em 503 e saída JSON forçada.
- Deploy: Vercel, a partir de `github.com/guivgsrs/lista-facil` (branch `main`). Sem `vercel.json` → funções rodam na região padrão **iad1 (Washington, EUA)**.
- Ícones: lucide-react. Sem emojis na UI (decisão do usuário: "cara de IA").
- Regra global do usuário (`../CLAUDE.md`): antes de criar qualquer UI, ler `../MD BRAIN/UI-UX.md`.

## Variáveis de ambiente (Vercel e `.env.local`)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SUPABASE_MANAGEMENT_TOKEN` (para auto-restore).

## Estrutura
- `app/page.tsx` — Home: card da câmera, "Inserir manualmente", lista de listas (ativa/rascunho + 6 últimas concluídas).
- `app/camera/page.tsx` — captura e envia para `/api/ocr`; resultado vai para `sessionStorage('camera_items')` → `/edit`.
- `app/edit/page.tsx` — edição da lista, presets por categoria, finalizar.
- `app/shop/page.tsx` — modo mercado (segmented control Criar | Mercado).
- `app/components/SupabaseGuard.tsx` — no `layout.tsx`; checa `/api/health`, se "paused" chama `/api/wake` e mostra overlay até voltar.
- APIs: `/api/list` (GET ativa ou `?history=true`; POST cria lista nova e arquiva as anteriores; PATCH com `action`: finalize, update_item, rename_item, delete_item, add_item, delete_list), `/api/presets` (GET/POST/DELETE), `/api/ocr`, `/api/health`, `/api/wake`.
- Banco: `supabase_schema.sql` — tabelas `shopping_lists` (draft|active|completed), `list_items` (status pending|found|not_found, qty, order_index, section), `preset_items`. RLS desligado; todo acesso é server-side com service role.
- `lista_mercado.md` (na pasta pai) — mapa original do Assaí, fonte do `store-map.ts`.

## Histórico resumido
- 15/10: criação, ajustes de Next/Gemini, OCR melhorado, quantidade separada.
- 15–17/10: redesign estilo Apple, dark mode, home, página /camera dedicada, 12 correções de UX.
- 23/10–02/11: auto-restore do Supabase pausado (health/wake/SupabaseGuard).
- 29/11: mensagem de erro mais específica ao criar lista; `SUPABASE_MANAGEMENT_TOKEN` adicionado no Vercel. Não confirmado se o auto-restore funcionou de ponta a ponta.
- `package-lock.json` local nunca foi commitado.

## Problemas conhecidos / em andamento (30/11)
1. **Lentidão: ~20 s no skeleton** ao abrir o app. Causas identificadas no código:
   - Funções Vercel em `iad1` (EUA) e banco em São Paulo → cada consulta cruza o continente; a Home faz ~9 consultas (GET ativa = 2 sequenciais; histórico = 1 + 6 `count`).
   - Banco free "frio"/pausado: quando o Supabase está pausando/restaurando, as chamadas ficam penduradas sem timeout.
   - Cold start das funções serverless (várias rotas acordando ao mesmo tempo: list, list?history, health).
   - A tela só sai do skeleton quando TODAS as requisições terminam; `load()` não tem try/catch (se o fetch lançar erro, fica no skeleton para sempre).
   - Ainda não medido em produção (precisa da URL do Vercel).
2. **Trocar o Supabase** por alternativa gratuita que não pause por inatividade (decisão pendente com o usuário; candidatos: Neon, Firebase Firestore, Cloudflare D1).
3. "Tentar novamente" do SupabaseGuard não cancela o fluxo anterior.
4. PATCH `add_item` não grava `qty` (sempre 1).

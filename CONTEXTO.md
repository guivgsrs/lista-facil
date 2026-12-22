# CONTEXTO — Lista Fácil

> Leia este arquivo antes de mexer no projeto. Ele substitui o handoff da sessão antiga (que se perdeu).
> Última atualização: 30/11/2026 — **migração Supabase → Neon em andamento (ver "Próximos passos")**.

## O que é
Web app de lista de compras do casal, usado no celular.
- Foto da lista manuscrita → Gemini extrai itens + quantidades → cada item é classificado por corredor do **Assaí Atacadista de Indaiatuba** (`lib/store-map.ts`, por palavras-chave).
- Revisão/edição da lista (itens frequentes = "presets") → "Finalizar lista".
- Modo mercado: itens agrupados por corredor; ✓ = peguei; "Não achei" move o item para a seção **Covabra** (outro mercado, visitado no fim). Também há seção Farmácia e "Sem seção confirmada".

## Stack
- Next.js 15.3.9 (App Router) + React 19 + TypeScript + Tailwind (maior parte do estilo é inline, estilo Apple/HIG, dark mode).
- Banco: **migrando de Supabase para Neon (Postgres)**. Código já usa Neon (`@neondatabase/serverless`, driver HTTP) via `lib/db.ts` → `DATABASE_URL`.
- Gemini `gemini-flash-lite-latest` (`lib/gemini.ts`), com retry em 503 e saída JSON forçada.
- Deploy: Vercel, conta **guivgsrs** (gui.vgsrs@gmail.com), projeto `lista-facil`, URL **https://lista-facil-swart.vercel.app**, repo `github.com/guivgsrs/lista-facil` (branch `main`, deploy automático no push).
- `vercel.json` fixa as funções em **gru1 (São Paulo)**.
- Ícones: lucide-react. Sem emojis na UI (decisão do usuário: "cara de IA").
- Regra global do usuário (`../CLAUDE.md`): antes de criar qualquer UI, ler `../MD BRAIN/UI-UX.md`.

## Corredores e ícone (30/11/2026)
- Classificação inicial: palavras-chave em `lib/store-map.ts`. Correções do usuário ficam na tabela `item_sections` (já criada no Neon) e têm prioridade (`lib/section-overrides.ts`, chave = nome sem acento/plural). Aplicadas no servidor em POST `/api/list`, `add_item`, `rename_item` e GET `/api/presets`.
- Modo mercado: tocar no nome de um item pendente abre `app/shop/ItemSheet.tsx` (nome, quantidade, corredor, remover) → PATCH `edit_item`/`delete_item`; botão "Adicionar item" → `add_item`. Item marcado: tocar no nome ou no círculo desmarca; "não achei" tem botão de desfazer.
- Foto: câmera ou galeria; `lib/scan.ts` reduz a imagem para 2000 px antes do `/api/ocr` (limite de 4,5 MB da Vercel).
- Ícones: `app/icon.png`, `app/apple-icon.png`, `public/icon-*.png`, `app/manifest.ts`.
- Falha conhecida nas palavras-chave: "batata" cai no Corredor 02 por causa de "batata palha".

## Variáveis de ambiente
Novo código precisa só de: `DATABASE_URL` (connection string *pooled* do Neon) e `GEMINI_API_KEY`.
Antigas do Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_MANAGEMENT_TOKEN`) ainda estão no Vercel e no `.env.local`; podem ser removidas depois da migração (o `.env.local` ainda é útil para exportar os dados do Supabase).

## Estrutura (após a migração)
- `app/page.tsx` — Home: card da câmera, "Inserir manualmente", lista de listas. Carrega tudo com **1** chamada: `GET /api/list?overview=true`.
- `app/camera/page.tsx` — captura e envia para `/api/ocr`; resultado vai para `sessionStorage('camera_items')` → `/edit`.
- `app/edit/page.tsx` — edição, presets, finalizar (POST com `status: 'active'`, 1 requisição).
- `app/shop/page.tsx` — modo mercado.
- APIs:
  - `/api/list` — GET (lista atual + itens, 1 consulta com `json_agg`); `?overview=true` (lista atual + 6 concluídas com `item_count`, 1 consulta; `?history=true` é alias); POST (`{items, status?}` → transação: arquiva atuais, cria lista com UUID gerado no servidor, insere itens via `json_to_recordset`); PATCH com `action`: finalize, update_item, rename_item, delete_item, add_item (agora grava `qty`), delete_list (itens apagados em cascata).
  - `/api/presets` — GET/POST/DELETE.
  - `/api/ocr` — Gemini.
- Banco: `schema.sql` (Neon). `supabase_schema.sql` é o antigo (contém o INSERT dos presets iniciais).
- `lista_mercado.md` (pasta pai) — mapa original do Assaí, fonte do `store-map.ts`.

## Histórico
- 15/10: criação, ajustes de Next/Gemini, OCR melhorado, quantidade separada.
- 15–17/10: redesign estilo Apple, dark mode, home, página /camera, 12 correções de UX.
- 23/10–02/11: auto-restore do Supabase pausado (health/wake/SupabaseGuard).
- 29/11: mensagem de erro ao criar lista; `SUPABASE_MANAGEMENT_TOKEN` no Vercel.
- **30/11 (sessão Claude no app Claude, via ponte com o PC):**
  - Diagnóstico da lentidão (~20 s no skeleton). Medido em produção com o banco acordado: `x-vercel-id: gru1::iad1` → função rodava em Washington, banco em São Paulo; Home levava ~2,1 s com 3 chamadas e ~9 consultas (contagem N+1 no histórico). Os ~20 s vêm de banco/função frios (Supabase free pausando/acordando, chamadas sem timeout) + `load()` sem try/catch.
  - Decisão: trocar Supabase (pausa após ~1 semana sem uso) por **Neon** free (scale-to-zero de 5 min com retomada em centenas de ms, não pausa o projeto; região aws-sa-east-1). Alternativas avaliadas e descartadas: Firestore (exigiria reescrever para NoSQL), Cloudflare D1 (sem região na América do Sul, exigiria sair do Vercel), Turso (arquiva após 10 dias inativo), MongoDB Atlas (pausa após 30–60 dias), Appwrite (pausa após 7 dias).
  - Código migrado, `vercel.json` com gru1, SupabaseGuard/health/wake/lib/supabase.ts removidos, try/catch em home e shop, `package-lock.json` regenerado. Build OK (`next build`) e as consultas SQL novas testadas em Postgres local (PGlite).
  - **Commit local `fe6603c` — NÃO foi feito push.** (Este CONTEXTO.md atualizado foi commitado em seguida, também sem push.)

## Próximos passos (em ordem — não fazer push antes do passo 3)
**Passos 1 e 2 concluídos em 30/11/2026:** projeto Neon `lista-facil` (id `floral-rice-54417974`, São Paulo, conta gui.vgsrs@gmail.com) com o schema aplicado; `DATABASE_URL` no `.env.local`; dados migrados e conferidos linha a linha (4 listas, 61 itens, 34 presets). **Passos 3 e 4 concluídos em 30/11/2026:** `DATABASE_URL` na Vercel (Production e Preview), push de `c847e9c` e deploy em produção. Conferido só em leitura: `x-vercel-id` `gru1::gru1`, APIs de listas e presets com 200 em ~0,15–0,8 s, Home e `/shop` mostrando os dados. **Falta:** testar gravações no uso real (criar lista, marcar item, "Não achei", presets) e depois o passo 5.

1. **Criar projeto no Neon** (console.neon.tech, login Google gui.vgsrs@gmail.com — usuário ainda precisa autorizar), região **AWS São Paulo (aws-sa-east-1)**. Rodar `schema.sql` no SQL Editor. Copiar a connection string *pooled*.
2. **Migrar dados do Supabase** (projeto ref `heqfkhjzdwhxdbydfqci`): tabelas `shopping_lists`, `list_items`, `preset_items` (poucas linhas: ~8 listas + itens + ~34 presets). Opções: SQL Editor do painel Supabase gerando INSERTs, ou script local com as chaves do `.env.local` (a rede da VM da sessão anterior bloqueava supabase.co; no PC do usuário deve funcionar). Preservar `id`, `status`, `created_at`, `order_index`, `qty`. Inserir `shopping_lists` antes de `list_items` (FK).
3. **Vercel** (conta guivgsrs): adicionar `DATABASE_URL` (Production/Preview/Development). Opcional: `.env.local` local com `DATABASE_URL` para `npm run dev`.
4. `git push` → deploy. Verificar: Home, /edit (criar lista), /shop (marcar item, "Não achei"), presets. Conferir header `x-vercel-id` agora `gru1::gru1` e medir tempos.
5. Depois de validado: remover variáveis antigas do Supabase no Vercel e no `.env.local`; opcionalmente apagar/pausar o projeto Supabase; remover `supabase_schema.sql` e atualizar `SETUP.md` (ainda descreve Supabase).

## Problemas conhecidos
- `SETUP.md` desatualizado (ainda fala de Supabase).
- Na sessão de 30/11, alguns arquivos do OneDrive (ex.: `next-env.d.ts`, objetos antigos do `.git`) apareciam como não legíveis na VM (provavelmente "somente online"); no Windows devem estar normais.

## Modo mercado sem internet

- `lib/offline.ts`: lista guardada no aparelho + fila de mudanças, enviada quando a internet volta (sem mensagens de erro).
- `public/sw.js`: abre o app sem internet (mudar o nome do cache `lista-facil-v1` se precisar descartar).

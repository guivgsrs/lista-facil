-- Schema do Lista Fácil (Postgres / Neon)
-- Neon Console > SQL Editor > colar tudo e executar

CREATE TABLE IF NOT EXISTS shopping_lists (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS list_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  list_id UUID REFERENCES shopping_lists(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'sem_secao',
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'found', 'not_found')),
  order_index INTEGER DEFAULT 0,
  qty INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS preset_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'sem_secao',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Correções de corredor feitas no modo mercado (chave = nome normalizado do item)
CREATE TABLE IF NOT EXISTS item_sections (
  name_key TEXT PRIMARY KEY,
  section TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_list_items_list_id ON list_items(list_id);
CREATE INDEX IF NOT EXISTS idx_shopping_lists_status_created ON shopping_lists(status, created_at DESC);

-- Os dados (listas, itens e presets) são migrados do Supabase separadamente.
-- Para um banco novo e vazio, os presets iniciais estão em supabase_schema.sql (bloco INSERT INTO preset_items).

-- ═══════════════════════════════════════════════════════════════════════════
-- Administrationsfirma – Supabase Database Schema
-- Kør dette i Supabase Dashboard → SQL Editor → New query → Run
-- ═══════════════════════════════════════════════════════════════════════════

-- Aktiver UUID-extension
create extension if not exists "uuid-ossp";

-- ─── Beboere ─────────────────────────────────────────────────────────────────
create table if not exists beboere (
  id          text primary key default uuid_generate_v4()::text,
  navn        text not null,
  enhed       text,
  email       text,
  telefon     text,
  indflytning date,
  udflytning  date,
  husleje     numeric,
  status      text default 'aktiv',
  noter       text,
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Transaktioner (husleje + udgifter) ──────────────────────────────────────
create table if not exists transaktioner (
  id             text primary key default uuid_generate_v4()::text,
  type           text not null,       -- 'husleje' | 'udgift'
  beboer_id      text references beboere(id) on delete set null,
  beboer_navn    text,
  periode        text,
  beloeb         numeric,
  forfaldsdato   date,
  status         text default 'ubetalt',
  betalingsdato  date,
  kategori       text,
  beskrivelse    text,
  noter          text,
  created_at     timestamptz default now(),
  updated_at     timestamptz
);

-- ─── Drift & vedligehold ─────────────────────────────────────────────────────
create table if not exists opgaver (
  id          text primary key default uuid_generate_v4()::text,
  titel       text not null,
  beskrivelse text,
  lokation    text,
  ansvarlig   text,
  prioritet   text default 'middel',  -- 'hoj' | 'middel' | 'lav'
  status      text default 'ny',      -- 'ny' | 'igangvaerende' | 'afventer' | 'afsluttet'
  omkostning  numeric,
  frist       date,
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Generalforsamlinger ─────────────────────────────────────────────────────
create table if not exists moeder (
  id          text primary key default uuid_generate_v4()::text,
  titel       text not null,
  type        text default 'Generalforsamling',
  dato        date,
  tidspunkt   text,
  lokation    text,
  deltagere   text,
  dagsorden   text,
  referat     text,
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Kommunikation: beskeder ─────────────────────────────────────────────────
create table if not exists beskeder (
  id          text primary key default uuid_generate_v4()::text,
  type        text not null,          -- 'udgående' | 'indgående'
  afsender    text,
  modtager    text,
  emails      text,
  emne        text,
  indhold     text,
  status      text default 'ulæst',  -- 'ulæst' | 'læst' | 'sendt' | 'besvaret' | 'kladde'
  gruppe      text,
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Kommunikation: opslag ───────────────────────────────────────────────────
create table if not exists opslag (
  id          text primary key default uuid_generate_v4()::text,
  titel       text not null,
  type        text default 'general', -- 'general' | 'info' | 'vigtigt'
  indhold     text,
  udloeber    date,
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Kommunikation: grupper ──────────────────────────────────────────────────
create table if not exists grupper (
  id          text primary key default uuid_generate_v4()::text,
  navn        text not null,
  beskrivelse text,
  beboer_ids  text[],                 -- Array af beboer-IDs
  created_at  timestamptz default now(),
  updated_at  timestamptz
);

-- ─── Dokumentarkiv ───────────────────────────────────────────────────────────
create table if not exists dokumenter (
  id            text primary key default uuid_generate_v4()::text,
  navn          text not null,
  original_name text,
  storage_path  text not null,        -- Sti i Supabase Storage bucket
  ext           text,
  size          bigint,
  kategori      text default 'Generelt',
  beskrivelse   text,
  uploadet_af   text,
  created_at    timestamptz default now(),
  updated_at    timestamptz
);

-- ═══════════════════════════════════════════════════════════════════════════
-- Row Level Security (RLS)
-- I testfasen: tillad alle adgange med service role key
-- Produktionsversion: brug brugerspecifikke policies
-- ═══════════════════════════════════════════════════════════════════════════

alter table beboere       enable row level security;
alter table transaktioner enable row level security;
alter table opgaver       enable row level security;
alter table moeder        enable row level security;
alter table beskeder      enable row level security;
alter table opslag        enable row level security;
alter table grupper       enable row level security;
alter table dokumenter    enable row level security;

-- Åben adgang til service role (admin-app bruger service role key)
-- Service role bypasser automatisk RLS – ingen policies nødvendige for det

-- Anon-adgang (til fremtidig beboer-portal): kun læse-adgang
drop policy if exists "Anon kan læse beboere"    on beboere;
drop policy if exists "Anon kan læse opslag"     on opslag;
drop policy if exists "Anon kan læse dokumenter" on dokumenter;

create policy "Anon kan læse beboere"    on beboere    for select using (true);
create policy "Anon kan læse opslag"     on opslag     for select using (true);
create policy "Anon kan læse dokumenter" on dokumenter for select using (true);

-- ═══════════════════════════════════════════════════════════════════════════
-- Storage bucket til dokumenter
-- Kør denne EFTER at have kørt SQL ovenfor
-- ═══════════════════════════════════════════════════════════════════════════

-- OBS: Bucket oprettes i Dashboard → Storage → New bucket
-- Navn: "dokumenter"
-- Public: Ja (så beboere kan åbne filer direkte)

-- Tillad service role fuld adgang til storage (automatisk)
-- Tillad anon at læse filer fra public bucket (automatisk)

-- ═══════════════════════════════════════════════════════════════════════════
-- Indeks for performance
-- ═══════════════════════════════════════════════════════════════════════════

create index if not exists idx_transaktioner_type   on transaktioner(type);
create index if not exists idx_transaktioner_status on transaktioner(status);
create index if not exists idx_opgaver_status       on opgaver(status);
create index if not exists idx_beskeder_type        on beskeder(type);
create index if not exists idx_beboere_status       on beboere(status);
create index if not exists idx_moeder_dato          on moeder(dato);

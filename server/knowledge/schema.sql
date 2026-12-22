-- Staging knowledge library. Do not apply to production.
-- Retrieval stays disconnected from the companion until evaluation passes.
-- Embeddings are real[] so this file does not require the pgvector extension.
-- Private conversation tables are not referenced here.

create table if not exists public.knowledge_sources (
  id text primary key,
  title text not null,
  license text not null check (license in ('public-domain', 'CC0-1.0', 'CC-BY-4.0')),
  attribution text not null,
  content_hash text not null,
  commercial_use boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.scripture_verses (
  translation text not null check (translation in ('kjv', 'web', 'asv')),
  osis text not null,
  reference text not null,
  text text not null,
  primary key (translation, osis)
);

create table if not exists public.knowledge_records (
  id text primary key,
  source_id text not null references public.knowledge_sources (id),
  kind text not null,
  certainty text not null check (certainty in ('scripture', 'historical', 'lexical', 'interpretive', 'disputed')),
  title text not null,
  body text not null,
  osis text[] not null default '{}',
  content_hash text not null unique,
  version integer not null default 1,
  supersedes text
);

create table if not exists public.knowledge_chunks (
  id text primary key,
  record_id text,
  verse_osis text,
  body text not null,
  tsv tsvector generated always as (to_tsvector('english', body)) stored,
  embedding real[] not null,
  embedding_model text not null
);

create index if not exists knowledge_chunks_tsv_idx on public.knowledge_chunks using gin (tsv);

alter table public.knowledge_sources enable row level security;
alter table public.scripture_verses enable row level security;
alter table public.knowledge_records enable row level security;
alter table public.knowledge_chunks enable row level security;

revoke all on public.knowledge_sources, public.scripture_verses, public.knowledge_records, public.knowledge_chunks from anon, authenticated;

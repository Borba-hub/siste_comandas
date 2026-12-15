-- =====================================================================
-- MARCOS LANCHES — banco do sistema de comandas (Supabase)
-- Roda inteiro num projeto novo: SQL Editor → colar → Run.
-- =====================================================================

-- Perfis: 1 por usuário do Supabase Auth. papel = garcom | gerente
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text,
  papel text not null default 'garcom' check (papel in ('garcom', 'gerente')),
  criado_em timestamptz not null default now()
);

-- Dados compartilhados da loja (1 linha): nomes das mesas, contadores, início do turno
create table public.loja (
  id int primary key default 1 check (id = 1),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- Comandas abertas
create table public.comandas (
  id text primary key,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users(id) on delete set null
);
create index comandas_atualizado_por_idx on public.comandas (atualizado_por);

-- Comandas fechadas (permanente: base dos relatórios do gerente)
create table public.historico (
  id text primary key,
  dados jsonb not null,
  fechado_em timestamptz not null default now(),
  fechado_por uuid default auth.uid() references auth.users(id) on delete set null
);
create index historico_fechado_por_idx on public.historico (fechado_por);
create index historico_fechado_em_idx on public.historico (fechado_em desc);

-- Custo de cada produto (centavos), para o cálculo de lucro
create table public.custos (
  produto_id text primary key,
  custo integer not null default 0 check (custo >= 0),
  atualizado_em timestamptz not null default now()
);

alter table public.perfis enable row level security;
alter table public.loja enable row level security;
alter table public.comandas enable row level security;
alter table public.historico enable row level security;
alter table public.custos enable row level security;

-- Perfis: equipe lê; cada um muda só o próprio NOME (papel não)
create policy "equipe le perfis" on public.perfis for select to authenticated using (true);
create policy "atualiza o proprio perfil" on public.perfis for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "equipe le loja" on public.loja for select to authenticated using (true);
create policy "equipe cria loja" on public.loja for insert to authenticated with check (true);
create policy "equipe altera loja" on public.loja for update to authenticated using (true) with check (true);

create policy "equipe le comandas" on public.comandas for select to authenticated using (true);
create policy "equipe cria comandas" on public.comandas for insert to authenticated with check (true);
create policy "equipe altera comandas" on public.comandas for update to authenticated using (true) with check (true);
create policy "equipe apaga comandas" on public.comandas for delete to authenticated using (true);

create policy "equipe le historico" on public.historico for select to authenticated using (true);
create policy "equipe cria historico" on public.historico for insert to authenticated with check (true);
create policy "equipe altera historico" on public.historico for update to authenticated using (true) with check (true);
-- Garçom só reabre (apaga) comanda fechada nas últimas 12 horas; gerente, qualquer uma
create policy "reabrir comanda recente" on public.historico for delete to authenticated
  using (fechado_em > now() - interval '12 hours'
    or exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'gerente'));

create policy "equipe le custos" on public.custos for select to authenticated using (true);
create policy "gerente cria custos" on public.custos for insert to authenticated
  with check (exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'gerente'));
create policy "gerente altera custos" on public.custos for update to authenticated
  using (exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'gerente'))
  with check (exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'gerente'));
create policy "gerente apaga custos" on public.custos for delete to authenticated
  using (exists (select 1 from public.perfis where id = (select auth.uid()) and papel = 'gerente'));

-- Permissões da API (projetos novos não liberam nada sozinhos)
revoke all on public.perfis, public.loja, public.comandas, public.historico, public.custos from anon, authenticated;
grant select on public.perfis to authenticated;
grant update (nome) on public.perfis to authenticated;
grant select, insert, update on public.loja to authenticated;
grant select, insert, update, delete on public.comandas to authenticated;
grant select, insert, update, delete on public.historico to authenticated;
grant select, insert, update, delete on public.custos to authenticated;
grant select on public.perfis to service_role; -- função "equipe" confere quem é gerente

-- Cria o perfil automaticamente quando um usuário é cadastrado
create function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id,
    coalesce(nullif(new.raw_user_meta_data->>'nome', ''), nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    new.email);
  return new;
end $$;
revoke execute on function public.criar_perfil() from public, anon, authenticated;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_perfil();

-- Tempo real entre os aparelhos
alter publication supabase_realtime add table public.comandas, public.historico, public.loja;

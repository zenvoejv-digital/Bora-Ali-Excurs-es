-- Bora Ali Excursões — esquema do banco (Supabase, projeto bora-ali-excursoes)
-- Já aplicado em 11/12/2026. Guardado aqui como referência.

create schema if not exists private;

create or replace function private.data_br(t text) returns date
language plpgsql immutable set search_path = '' as $$
begin
  if t is null or btrim(t) = '' then return null; end if;
  if t ~ '^\d{1,2}/\d{1,2}/\d{4}' then return to_date(substring(t from '^\d{1,2}/\d{1,2}/\d{4}'), 'DD/MM/YYYY'); end if;
  if t ~ '^\d{4}-\d{2}-\d{2}' then return substring(t from 1 for 10)::date; end if;
  return null;
exception when others then return null;
end $$;

create or replace function private.so_digitos(t text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(coalesce(t, ''), '\D', '', 'g'), '')
$$;

create table public.gestores (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nome text,
  criado_em timestamptz not null default now()
);

create table public.clientes (
  id bigint generated always as identity primary key,
  cpf text unique check (cpf ~ '^\d{11}$'),
  nome text not null,
  nascimento date,
  rg text,
  telefone text,
  email text,
  cidade text,
  endereco text,
  aceita_novidades boolean not null default false,
  origem text not null default 'cadastro' check (origem in ('cadastro', 'planilha')),
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid references auth.users (id) on delete set null
);
create index clientes_nome_idx on public.clientes (lower(nome));
create index clientes_telefone_idx on public.clientes (telefone);

create table public.viagens_anteriores (
  id bigint generated always as identity primary key,
  cliente_id bigint not null references public.clientes (id) on delete cascade,
  destino text not null,
  data_viagem date,
  valor numeric(10,2),
  observacoes text,
  criado_em timestamptz not null default now()
);
create index viagens_anteriores_cliente_idx on public.viagens_anteriores (cliente_id);

create table public.reservas (
  id bigint generated always as identity primary key,
  codigo text not null,
  ordem int not null default 1,
  recebido_em timestamptz,
  status text,
  viagem_id text,
  destino text,
  data_viagem text,
  tipo text,
  nome text,
  cpf text,
  nascimento text,
  telefone text,
  email text,
  embarque text,
  pagamento text,
  total_reserva numeric(10,2),
  valor_passageiro numeric(10,2),
  aceita_novidades boolean,
  dados jsonb not null default '{}'::jsonb,
  cliente_id bigint references public.clientes (id) on delete set null,
  sincronizado_em timestamptz not null default now(),
  unique (codigo, ordem)
);
create index reservas_cliente_idx on public.reservas (cliente_id);
create index reservas_cpf_idx on public.reservas (cpf);

create or replace function private.reserva_para_cliente() returns trigger
language plpgsql set search_path = '' as $$
declare v_cpf text := private.so_digitos(new.cpf); v_id bigint;
begin
  new.sincronizado_em := now();
  if v_cpf is null or length(v_cpf) <> 11 or coalesce(btrim(new.nome), '') = '' then return new; end if;
  insert into public.clientes as c (cpf, nome, nascimento, telefone, email, aceita_novidades, origem)
  values (v_cpf, btrim(new.nome), private.data_br(new.nascimento), nullif(btrim(new.telefone), ''),
          nullif(btrim(new.email), ''), coalesce(new.aceita_novidades, false), 'planilha')
  on conflict (cpf) do update set
    telefone = coalesce(excluded.telefone, c.telefone),
    email = coalesce(excluded.email, c.email),
    nascimento = coalesce(c.nascimento, excluded.nascimento),
    aceita_novidades = c.aceita_novidades or excluded.aceita_novidades,
    atualizado_em = now()
  returning c.id into v_id;
  new.cliente_id := v_id;
  return new;
end $$;
create trigger reservas_cliente before insert or update on public.reservas
  for each row execute function private.reserva_para_cliente();

create or replace function private.tocar_atualizado() returns trigger
language plpgsql set search_path = '' as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger clientes_atualizado before update on public.clientes
  for each row execute function private.tocar_atualizado();

alter table public.gestores enable row level security;
alter table public.clientes enable row level security;
alter table public.viagens_anteriores enable row level security;
alter table public.reservas enable row level security;

revoke all on public.gestores, public.clientes, public.viagens_anteriores, public.reservas from anon, authenticated;
grant select on public.gestores to authenticated;
grant select, insert, update, delete on public.clientes, public.viagens_anteriores to authenticated;
grant select, update on public.reservas to authenticated;
grant usage on schema private to authenticated;
grant execute on function private.reserva_para_cliente(), private.tocar_atualizado(), private.data_br(text), private.so_digitos(text) to authenticated;

create policy "gestor ve o proprio cadastro" on public.gestores for select to authenticated
  using (user_id = (select auth.uid()));

create policy "gestores leem clientes" on public.clientes for select to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores cadastram clientes" on public.clientes for insert to authenticated
  with check (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores editam clientes" on public.clientes for update to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())))
  with check (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores apagam clientes" on public.clientes for delete to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));

create policy "gestores leem viagens anteriores" on public.viagens_anteriores for select to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores cadastram viagens anteriores" on public.viagens_anteriores for insert to authenticated
  with check (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores editam viagens anteriores" on public.viagens_anteriores for update to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())))
  with check (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores apagam viagens anteriores" on public.viagens_anteriores for delete to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));

create policy "gestores leem reservas" on public.reservas for select to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));
create policy "gestores editam reservas" on public.reservas for update to authenticated
  using (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())))
  with check (exists (select 1 from public.gestores g where g.user_id = (select auth.uid())));

create view public.clientes_resumo with (security_invoker = true) as
select c.id, c.cpf, c.nome, c.telefone, c.email, c.cidade, c.nascimento, c.aceita_novidades, c.origem,
  (select count(distinct r.codigo) from public.reservas r where r.cliente_id = c.id and coalesce(r.status,'') not in ('Cancelada','Prazo vencido'))
  + (select count(*) from public.viagens_anteriores v where v.cliente_id = c.id) as viagens,
  greatest(
    (select max(r.recebido_em)::date from public.reservas r where r.cliente_id = c.id and coalesce(r.status,'') not in ('Cancelada','Prazo vencido')),
    (select max(v.data_viagem) from public.viagens_anteriores v where v.cliente_id = c.id)
  ) as ultima_viagem
from public.clientes c;
grant select on public.clientes_resumo to authenticated;

-- a planilha grava com a chave secreta (papel service_role)
grant usage on schema private to service_role;
grant execute on function private.reserva_para_cliente(), private.tocar_atualizado(), private.data_br(text), private.so_digitos(text) to service_role;
grant select, insert, update, delete on public.reservas, public.clientes, public.viagens_anteriores, public.gestores to service_role;

-- 11/12/2026: CEP no cadastro de clientes
alter table public.clientes add column if not exists cep text;

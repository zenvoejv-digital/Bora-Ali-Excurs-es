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

-- 11/12/2026: endereço em campos, contato de emergência e preenchimento automático no site
alter table public.clientes
  add column if not exists rua text, add column if not exists numero text, add column if not exists complemento text,
  add column if not exists bairro text, add column if not exists emg_nome text, add column if not exists emg_tel text;

create or replace function private.partes_endereco(t text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare m text[]; resto text; i int;
begin
  m := regexp_match(coalesce(t, ''), '^\s*([^,]+),\s*(.*)\s+-\s+([^,]+),\s*(.+)\s+-\s+CEP\s*(\S+)\s*$');
  if m is null then return '{}'::jsonb; end if;
  resto := m[2];
  i := position(' - ' in resto);
  return jsonb_build_object('rua', btrim(m[1]),
    'numero', btrim(case when i > 0 then left(resto, i - 1) else resto end),
    'complemento', nullif(btrim(case when i > 0 then substring(resto from i + 3) else '' end), ''),
    'bairro', btrim(m[3]), 'cidade', btrim(m[4]), 'cep', btrim(m[5]));
end $$;
grant execute on function private.partes_endereco(text) to authenticated, service_role;

create or replace function private.reserva_para_cliente() returns trigger
language plpgsql set search_path = '' as $$
declare v_cpf text := private.so_digitos(new.cpf); v_id bigint; e jsonb;
begin
  new.sincronizado_em := now();
  if v_cpf is null or length(v_cpf) <> 11 or coalesce(btrim(new.nome), '') = '' then return new; end if;
  e := private.partes_endereco(new.dados->>'Endereço');
  insert into public.clientes as c (cpf, nome, nascimento, rg, telefone, email, aceita_novidades, origem,
    endereco, rua, numero, complemento, bairro, cidade, cep, emg_nome, emg_tel)
  values (v_cpf, btrim(new.nome), private.data_br(new.nascimento), nullif(btrim(new.dados->>'RG'), ''),
    nullif(btrim(new.telefone), ''), nullif(btrim(new.email), ''), coalesce(new.aceita_novidades, false), 'planilha',
    nullif(btrim(new.dados->>'Endereço'), ''), e->>'rua', e->>'numero', e->>'complemento', e->>'bairro', e->>'cidade', e->>'cep',
    nullif(btrim(new.dados->>'Emergência (nome)'), ''), nullif(btrim(new.dados->>'Emergência (tel.)'), ''))
  on conflict (cpf) do update set
    rg = coalesce(excluded.rg, c.rg),
    telefone = coalesce(excluded.telefone, c.telefone),
    email = coalesce(excluded.email, c.email),
    nascimento = coalesce(c.nascimento, excluded.nascimento),
    aceita_novidades = c.aceita_novidades or excluded.aceita_novidades,
    endereco = coalesce(excluded.endereco, c.endereco),
    rua = case when excluded.rua is not null then excluded.rua else c.rua end,
    numero = case when excluded.rua is not null then excluded.numero else c.numero end,
    complemento = case when excluded.rua is not null then excluded.complemento else c.complemento end,
    bairro = case when excluded.rua is not null then excluded.bairro else c.bairro end,
    cidade = case when excluded.rua is not null then excluded.cidade else c.cidade end,
    cep = case when excluded.rua is not null then excluded.cep else c.cep end,
    emg_nome = coalesce(excluded.emg_nome, c.emg_nome),
    emg_tel = coalesce(excluded.emg_tel, c.emg_tel),
    atualizado_em = now()
  returning c.id into v_id;
  new.cliente_id := v_id;
  return new;
end $$;

create table private.buscas_cliente (
  id bigint generated always as identity primary key,
  ip text, cpf text, ok boolean not null, em timestamptz not null default now()
);
create index buscas_cliente_em_idx on private.buscas_cliente (em);
alter table private.buscas_cliente enable row level security;
revoke all on private.buscas_cliente from anon, authenticated;

-- Pública de propósito (o alerta do Supabase sobre SECURITY DEFINER é esperado):
-- só devolve dados se CPF + nascimento baterem; 5 erros por IP em 15 min ou por CPF em 1 h bloqueiam.
create or replace function public.buscar_cliente(p_cpf text, p_nascimento date) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  v_ip text := coalesce(h->>'cf-connecting-ip', btrim(split_part(h->>'x-forwarded-for', ',', 1)), 'desconhecido');
  v_cpf text := private.so_digitos(p_cpf);
  c public.clientes; v_ok boolean;
begin
  delete from private.buscas_cliente where em < now() - interval '1 day';
  if (select count(*) from private.buscas_cliente where ip = v_ip and not ok and em > now() - interval '15 minutes') >= 5
     or (select count(*) from private.buscas_cliente where cpf = v_cpf and not ok and em > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('status', 'limite');
  end if;
  if v_cpf is null or length(v_cpf) <> 11 or p_nascimento is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into c from public.clientes where cpf = v_cpf and nascimento = p_nascimento;
  v_ok := found;
  insert into private.buscas_cliente (ip, cpf, ok) values (v_ip, v_cpf, v_ok);
  if not v_ok then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_strip_nulls(jsonb_build_object('status', 'ok', 'nome', c.nome, 'rg', c.rg, 'telefone', c.telefone, 'email', c.email,
    'cep', c.cep, 'rua', c.rua, 'numero', c.numero, 'complemento', c.complemento, 'bairro', c.bairro, 'cidade', c.cidade,
    'emg_nome', c.emg_nome, 'emg_tel', c.emg_tel));
end $$;
revoke execute on function public.buscar_cliente(text, date) from public;
grant execute on function public.buscar_cliente(text, date) to anon, authenticated;

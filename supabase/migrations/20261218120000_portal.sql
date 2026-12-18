-- =====================================================================
-- Portal da empresa: esquema, regras de acesso (RLS), tempo real e anexos
-- Rode este arquivo inteiro no SQL Editor do Supabase (ou `supabase db push`).
-- =====================================================================

-- ---------- Configuração geral ----------
create table public.settings (
  id smallint primary key default 1 check (id = 1),
  company_name text not null default '',
  owner_id uuid references auth.users (id) on delete set null
);
insert into public.settings (id) values (1);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- Perfis (equivalente a "members"). "ativo = false" quando o dono remove a pessoa:
-- o nome continua aparecendo no histórico, mas ela some das listas e do painel de adesão.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  setor text not null check (setor in ('Administração','Almoxarifado','Comercial','Compras','Estoque','Financeiro','Produção','Logística','RH','TI','Diretoria','Outro')),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Funções de permissão (usadas nas políticas RLS) ----------
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from settings where id = 1 and owner_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner()
      or exists (select 1 from admins a join profiles p on p.id = a.user_id
                 where a.user_id = auth.uid() and p.ativo);
$$;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and ativo);
$$;

create or replace function public.can_pedido() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from profiles where id = auth.uid() and ativo and setor = 'Almoxarifado');
$$;

-- A primeira pessoa a completar o perfil vira dona do portal (se ainda não houver dono).
create or replace function public.claim_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update settings set owner_id = new.id where id = 1 and owner_id is null;
  return new;
end $$;
create trigger profiles_claim_owner after insert on public.profiles
  for each row execute function public.claim_owner();

-- ---------- Canais e publicações ----------
create table public.channels (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  descr text not null default '',
  icon text not null default 'chat',
  color text not null default '#0071e3',
  post_by text not null default 'all' check (post_by in ('all','admins')),
  sort_order int not null default 0
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null references public.channels (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  files jsonb not null default '[]'::jsonb,
  author uuid default auth.uid(),
  author_label text,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index posts_created_idx on public.posts (created_at desc);
create index posts_channel_idx on public.posts (channel_id);

-- ---------- Pedidos de compras ----------
create sequence public.pedido_numero;

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  n int not null,
  code text not null unique,
  author uuid not null default auth.uid(),
  solicitante text not null default '',
  setor text not null default '',
  cc text not null default '',
  prioridade text not null default 'Normal' check (prioridade in ('Baixa','Normal','Alta','Urgente')),
  prazo date,
  fornecedor text not null default '',
  obs text not null default '',
  itens jsonb not null default '[]'::jsonb,
  files jsonb not null default '[]'::jsonb,
  status text not null default 'Aberto' check (status in ('Aberto','Em cotação','Aprovado','Comprado','Recebido','Recusado')),
  created_at timestamptz not null default now()
);
create index pedidos_created_idx on public.pedidos (created_at desc);

create table public.pedido_historico (
  id bigserial primary key,
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  status text not null,
  by_user uuid,
  at timestamptz not null default now()
);
create index pedido_hist_idx on public.pedido_historico (pedido_id);

-- Número sequencial PC-AAAA-NNNN gerado no banco (sem duplicar, mesmo com duas pessoas ao mesmo tempo).
create or replace function public.pedido_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Confere a permissão antes de gastar um número da sequência.
  -- (auth.uid() nulo = SQL Editor ou chave de serviço, que podem tudo.)
  if auth.uid() is not null and not public.can_pedido() then
    raise exception 'Apenas o almoxarifado e administradores criam pedidos.' using errcode = '42501';
  end if;
  new.n := nextval('public.pedido_numero');
  new.code := 'PC-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-' || lpad(new.n::text, 4, '0');
  new.status := 'Aberto';
  new.author := auth.uid();
  new.created_at := now();
  return new;
end $$;
create trigger pedidos_numero before insert on public.pedidos
  for each row execute function public.pedido_before_insert();

-- Histórico automático: criação e cada troca de status.
create or replace function public.pedido_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into pedido_historico (pedido_id, status, by_user) values (new.id, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger pedidos_hist after insert or update of status on public.pedidos
  for each row execute function public.pedido_log();

-- ---------- Políticas e ciência ----------
create table public.politicas (
  id text primary key check (id ~ '^[a-z0-9-]{1,80}$'),
  titulo text not null,
  cat text not null default 'Outras',
  resumo text not null default '',
  texto text not null default '',
  versao int not null default 1 check (versao >= 1),
  obrigatoria boolean not null default true,
  publicada boolean not null default false,
  vigencia date,
  revisao date,
  responsavel text not null default '',
  files jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create or replace function public.politica_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger politicas_touch before update on public.politicas
  for each row execute function public.politica_touch();

-- Registro de ciência. Sem chave estrangeira para auth.users de propósito:
-- o registro é prova de auditoria e não some se a conta for apagada.
create table public.ciencias (
  user_id uuid not null,
  politica_id text not null references public.politicas (id) on delete cascade,
  versao int not null,
  at timestamptz not null default now(),
  primary key (user_id, politica_id)
);

-- A versão e a data vêm sempre do banco: ninguém consegue "confirmar" uma versão que não leu.
create or replace function public.ciencia_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select versao into new.versao from politicas where id = new.politica_id;
  new.at := now();
  new.user_id := coalesce(new.user_id, auth.uid());
  return new;
end $$;
create trigger ciencias_stamp before insert or update on public.ciencias
  for each row execute function public.ciencia_stamp();

-- ---------- Estado pessoal (não lidas, posição do menu) ----------
create table public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  seen jsonb not null default '{}'::jsonb,
  nav text not null default 'side' check (nav in ('side','top')),
  base bigint
);

-- =====================================================================
-- Regras de acesso (Row Level Security)
-- =====================================================================
alter table public.settings enable row level security;
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.posts enable row level security;
alter table public.pedidos enable row level security;
alter table public.pedido_historico enable row level security;
alter table public.politicas enable row level security;
alter table public.ciencias enable row level security;
alter table public.user_state enable row level security;

-- Visitantes sem login não acessam nada.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Configuração: todos os membros leem; só o dono altera o nome da empresa.
create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_owner on public.settings for update to authenticated using (public.is_owner()) with check (public.is_owner());
revoke insert, update, delete on public.settings from authenticated;
grant update (company_name) on public.settings to authenticated;

-- Administradores: todos leem; só o dono inclui ou retira.
create policy admins_read on public.admins for select to authenticated using (true);
create policy admins_owner_ins on public.admins for insert to authenticated with check (public.is_owner());
create policy admins_owner_del on public.admins for delete to authenticated using (public.is_owner());

-- Perfis: todos leem; cada pessoa cria e edita só o próprio (nome e setor).
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_self_ins on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_self_upd on public.profiles for update to authenticated using (id = auth.uid() and ativo) with check (id = auth.uid());
revoke update, delete on public.profiles from authenticated;
grant update (name, setor) on public.profiles to authenticated;

-- Canais: membros leem; administradores gerenciam.
create policy channels_read on public.channels for select to authenticated using (public.is_member() or public.is_admin());
create policy channels_admin on public.channels for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Publicações: membros leem; publicam se o canal permitir; autor ou admin exclui; só admin fixa.
create policy posts_read on public.posts for select to authenticated using (public.is_member() or public.is_admin());
create policy posts_insert on public.posts for insert to authenticated with check (
  author = auth.uid() and author_label is null and pinned = false and public.is_member()
  and exists (select 1 from public.channels c where c.id = channel_id and (c.post_by = 'all' or public.is_admin()))
);
create policy posts_pin on public.posts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy posts_delete on public.posts for delete to authenticated using (public.is_admin() or author = auth.uid());
revoke update on public.posts from authenticated;
grant update (pinned) on public.posts to authenticated;

-- Pedidos: membros leem; almoxarifado e admins criam; só admins mudam o status;
-- admin exclui qualquer um, o autor só exclui o próprio enquanto estiver "Aberto".
create policy pedidos_read on public.pedidos for select to authenticated using (public.is_member() or public.is_admin());
create policy pedidos_insert on public.pedidos for insert to authenticated with check (public.can_pedido());
create policy pedidos_status on public.pedidos for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy pedidos_delete on public.pedidos for delete to authenticated using (public.is_admin() or (author = auth.uid() and status = 'Aberto'));
revoke update on public.pedidos from authenticated;
grant update (status) on public.pedidos to authenticated;

create policy pedido_hist_read on public.pedido_historico for select to authenticated using (public.is_member() or public.is_admin());
revoke insert, update, delete on public.pedido_historico from authenticated;

-- Políticas: membros veem as publicadas; administradores veem rascunhos e gerenciam.
create policy politicas_read on public.politicas for select to authenticated using ((publicada and public.is_member()) or public.is_admin());
create policy politicas_admin on public.politicas for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Ciência: cada pessoa registra só a própria (nem dono nem admin conseguem registrar por outra pessoa).
-- Cada um vê a sua; administradores veem todas (painel de adesão). Ninguém apaga.
create policy ciencias_read on public.ciencias for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ciencias_self_ins on public.ciencias for insert to authenticated with check (
  user_id = auth.uid() and public.is_member()
  and exists (select 1 from public.politicas p where p.id = politica_id and p.publicada)
);
create policy ciencias_self_upd on public.ciencias for update to authenticated using (user_id = auth.uid()) with check (
  user_id = auth.uid() and exists (select 1 from public.politicas p where p.id = politica_id and p.publicada)
);
revoke delete on public.ciencias from authenticated;

-- Estado pessoal: só a própria pessoa.
create policy user_state_self on public.user_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant execute on function public.is_owner(), public.is_admin(), public.is_member(), public.can_pedido() to authenticated;
revoke execute on function public.is_owner(), public.is_admin(), public.is_member(), public.can_pedido() from anon;

-- =====================================================================
-- Tempo real (as mudanças chegam na hora para quem está com o portal aberto)
-- =====================================================================
alter publication supabase_realtime add table
  public.settings, public.admins, public.profiles, public.channels, public.posts,
  public.pedidos, public.pedido_historico, public.politicas, public.ciencias;

-- =====================================================================
-- Anexos (Storage): bucket privado, até 32 MB por arquivo.
-- Caminho dos arquivos: <id do usuário>/<uuid>/<nome>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('anexos', 'anexos', false, 33554432)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy anexos_read on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and (public.is_member() or public.is_admin()));
create policy anexos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (storage.foldername(name))[1] = auth.uid()::text and (public.is_member() or public.is_admin()));
create policy anexos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

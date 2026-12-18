-- =====================================================================
-- Respostas nos tópicos + setores gerenciados pelo administrador
-- (uma pessoa pode ter vários setores; cada um vê só o que é do seu setor)
-- Rode este arquivo inteiro no SQL Editor do Supabase, depois dos anteriores.
-- Os dados atuais são preservados: o setor de cada pessoa vira o primeiro da lista,
-- e todos os canais e políticas continuam visíveis para toda a empresa até você
-- escolher setores para eles em Administração.
-- =====================================================================

-- ---------- Lista de setores (gerenciada pelos administradores) ----------
create table public.setores (
  nome text primary key check (length(btrim(nome)) between 1 and 60),
  ordem int not null default 0
);
insert into public.setores (nome, ordem) values
  ('Administração', 1), ('Almoxarifado', 2), ('Comercial', 3), ('Compras', 4), ('Estoque', 5),
  ('Financeiro', 6), ('Produção', 7), ('Logística', 8), ('RH', 9), ('TI', 10), ('Diretoria', 11), ('Outro', 12)
on conflict (nome) do nothing;

alter table public.setores enable row level security;
create policy setores_read on public.setores for select to authenticated using (true);
create policy setores_admin on public.setores for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Vários setores por pessoa ----------
alter table public.profiles add column setores text[] not null default '{}';
update public.profiles set setores = array[setor] where setor is not null and setor <> '';
alter table public.profiles drop column setor;

-- Só administradores mudam os setores de alguém (inclusive os próprios, se não forem admin).
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.setores := '{}';
    elsif new.setores is distinct from old.setores then
      raise exception 'Só administradores alteram setores.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.profiles_guard();

drop policy profiles_self_upd on public.profiles;
create policy profiles_self_upd on public.profiles for update to authenticated
  using ((id = auth.uid() and ativo) or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
revoke update on public.profiles from authenticated;
grant update (name, setores) on public.profiles to authenticated;

-- Ao excluir um setor da lista, ele sai de pessoas, canais e políticas.
create or replace function public.setor_removido() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set setores = array_remove(setores, old.nome) where old.nome = any(setores);
  update channels set setores = array_remove(setores, old.nome) where old.nome = any(setores);
  update politicas set setores = array_remove(setores, old.nome) where old.nome = any(setores);
  return old;
end $$;

-- ---------- Funções de permissão ----------
create or replace function public.my_setores() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select setores from profiles where id = auth.uid() and ativo), '{}');
$$;

-- Lista vazia = toda a empresa. Administradores veem tudo.
create or replace function public.ve_setores(alvo text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or (public.is_member() and (cardinality(coalesce(alvo, '{}')) = 0 or alvo && public.my_setores()));
$$;

create or replace function public.can_pedido() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or 'Almoxarifado' = any(public.my_setores());
$$;

grant execute on function public.my_setores(), public.ve_setores(text[]) to authenticated;
revoke execute on function public.my_setores(), public.ve_setores(text[]) from anon;

-- ---------- Canais por setor ----------
alter table public.channels add column setores text[] not null default '{}';
drop policy channels_read on public.channels;
create policy channels_read on public.channels for select to authenticated using (public.ve_setores(setores));

-- Publicações seguem a visibilidade do canal (a subconsulta respeita a regra do canal).
drop policy posts_read on public.posts;
create policy posts_read on public.posts for select to authenticated
  using (exists (select 1 from public.channels c where c.id = channel_id));
drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated with check (
  author = auth.uid() and author_label is null and pinned = false and public.is_member()
  and exists (select 1 from public.channels c where c.id = channel_id and (c.post_by = 'all' or public.is_admin()))
);

-- ---------- Respostas nos tópicos ----------
create table public.post_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 5000),
  author uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index post_replies_post_idx on public.post_replies (post_id, created_at);

alter table public.post_replies enable row level security;
-- Vê e responde quem vê o tópico (ou seja, quem é do setor do canal).
create policy replies_read on public.post_replies for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy replies_insert on public.post_replies for insert to authenticated with check (
  author = auth.uid() and public.is_member() and exists (select 1 from public.posts p where p.id = post_id)
);
create policy replies_delete on public.post_replies for delete to authenticated
  using (author = auth.uid() or public.is_admin());
revoke update on public.post_replies from authenticated;
revoke all on public.post_replies from anon;

-- ---------- Pedidos por setor ----------
-- Veem um pedido: administradores, quem criou, Almoxarifado, Compras e o setor solicitante.
drop policy pedidos_read on public.pedidos;
create policy pedidos_read on public.pedidos for select to authenticated using (
  public.is_admin() or author = auth.uid()
  or (public.is_member() and (public.my_setores() && array['Almoxarifado', 'Compras'] or setor = any(public.my_setores())))
);
drop policy pedido_hist_read on public.pedido_historico;
create policy pedido_hist_read on public.pedido_historico for select to authenticated
  using (exists (select 1 from public.pedidos p where p.id = pedido_id));

-- ---------- Políticas por setor ----------
alter table public.politicas add column setores text[] not null default '{}';
drop policy politicas_read on public.politicas;
create policy politicas_read on public.politicas for select to authenticated
  using (public.is_admin() or (publicada and public.ve_setores(setores)));
-- (a regra de ciência já exige que a política esteja visível para a pessoa)

create trigger setores_cleanup after delete on public.setores
  for each row execute function public.setor_removido();

-- ---------- Tempo real ----------
alter publication supabase_realtime add table public.post_replies, public.setores;

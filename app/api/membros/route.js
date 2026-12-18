import { caller, json } from '@/lib/server';

/**
 * Remove o acesso de uma pessoa. Só o dono do portal.
 * A conta é bloqueada e o perfil fica inativo: as publicações, os pedidos e o registro de ciência
 * das políticas continuam guardados com o nome dela (histórico para auditoria).
 */
export async function DELETE(req) {
  const c = await caller(req);
  if (c.error) return c.error;
  const { data: ok, error } = await c.asUser.rpc('is_owner');
  if (error || !ok) return json({ error: 'Só o dono do portal remove pessoas.' }, 403);

  const body = await req.json().catch(() => ({}));
  const id = String(body.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Pessoa inválida.' }, 400);
  if (id === c.user.id) return json({ error: 'Você não pode remover a si mesmo.' }, 400);

  const { error: banErr } = await c.admin.auth.admin.updateUserById(id, { ban_duration: '876000h' });
  if (banErr) return json({ error: 'Não foi possível bloquear: ' + banErr.message }, 400);
  await c.admin.from('admins').delete().eq('user_id', id);
  const { error: pErr } = await c.admin.from('profiles').update({ ativo: false }).eq('id', id);
  if (pErr) return json({ error: 'Conta bloqueada, mas o perfil não foi atualizado: ' + pErr.message }, 500);
  return json({ ok: true });
}

import { caller, json } from '@/lib/server';

/** Convida alguém por e-mail. Só administradores. */
export async function POST(req) {
  const c = await caller(req);
  if (c.error) return c.error;
  const { data: ok, error } = await c.asUser.rpc('is_admin');
  if (error || !ok) return json({ error: 'Só administradores convidam pessoas.' }, 403);

  const body = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'E-mail inválido.' }, 400);

  const redirectTo = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const { error: invErr } = await c.admin.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (invErr) {
    const already = /already been registered|already registered|exists/i.test(invErr.message);
    return json({ error: already ? 'Essa pessoa já tem acesso ao portal.' : 'Não foi possível convidar: ' + invErr.message }, already ? 409 : 400);
  }
  return json({ ok: true });
}

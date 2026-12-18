import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const json = (body, status = 200) => Response.json(body, { status });

/**
 * Confere quem chamou a rota (pelo token da sessão) e devolve:
 * - user: o usuário logado
 * - asUser: cliente com as permissões dessa pessoa (RLS valendo)
 * - admin: cliente com a chave secreta (só no servidor, nunca vai para o navegador)
 */
export async function caller(req) {
  if (!url || !anon) return { error: json({ error: 'Supabase não configurado.' }, 500) };
  if (!service) return { error: json({ error: 'SUPABASE_SERVICE_ROLE_KEY não configurada.' }, 501) };
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return { error: json({ error: 'Faça login de novo.' }, 401) };
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(url, service, opts);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return { error: json({ error: 'Sessão expirada. Faça login de novo.' }, 401) };
  const asUser = createClient(url, anon, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } });
  return { user: data.user, asUser, admin };
}

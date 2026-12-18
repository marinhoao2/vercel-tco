'use client';

import { useEffect, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import Login from './login';

export default function Home() {
  const [state, setState] = useState({ phase: 'loading', session: null });
  const root = useRef(null);
  const supabase = getSupabase();

  useEffect(() => {
    if (!supabase) {
      setState({ phase: 'noconfig', session: null });
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setState({ phase: data.session ? 'app' : 'login', session: data.session });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') setState({ phase: 'login', session: null });
      else if (session && event === 'SIGNED_IN') setState((s) => (s.phase === 'app' ? s : { phase: 'app', session }));
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (state.phase !== 'app' || !root.current) return;
    let stop = null;
    let cancelled = false;
    import('@/lib/portal/app').then(({ startPortal }) => {
      if (!cancelled) stop = startPortal({ supabase, session: state.session, root: root.current });
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [state.phase, state.session, supabase]);

  if (state.phase === 'noconfig')
    return (
      <div className="auth">
        <div className="card">
          <div className="mark">!</div>
          <h1>Falta configurar o Supabase</h1>
          <p>
            Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY nas variáveis de ambiente
            (arquivo .env.local ou painel da Vercel) e publique de novo.
          </p>
        </div>
      </div>
    );
  if (state.phase === 'login') return <Login supabase={supabase} />;
  if (state.phase === 'loading')
    return (
      <div className="auth">
        <p>Carregando o portal…</p>
      </div>
    );
  return <div ref={root} />;
}

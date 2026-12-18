'use client';

import { useState } from 'react';

export default function Login({ supabase }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState('senha'); // senha | link
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'senha') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setMsg({ ok: true, t: 'Enviamos um link de acesso para o seu e-mail. Abra-o neste aparelho.' });
      }
    } catch (err) {
      const t = /invalid login/i.test(err.message)
        ? 'E-mail ou senha incorretos.'
        : /signups not allowed|not found/i.test(err.message)
          ? 'Este e-mail ainda não foi convidado. Fale com um administrador do portal.'
          : /rate limit/i.test(err.message)
            ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
            : 'Não foi possível entrar: ' + err.message;
      setMsg({ ok: false, t });
    }
    setBusy(false);
  }

  return (
    <div className="auth">
      <form className="card" onSubmit={submit}>
        <div className="mark">E</div>
        <h1>Portal da empresa</h1>
        <p>{mode === 'senha' ? 'Entre com o e-mail em que você recebeu o convite.' : 'Receba um link de acesso por e-mail, sem senha.'}</p>
        <div className="field">
          <label htmlFor="em">E-mail</label>
          <input id="em" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode === 'senha' && (
          <div className="field">
            <label htmlFor="pw">Senha</label>
            <input id="pw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        )}
        <button className="btn" disabled={busy}>
          {busy ? 'Aguarde…' : mode === 'senha' ? 'Entrar' : 'Enviar link de acesso'}
        </button>
        <div className="alt">
          <button type="button" onClick={() => { setMode(mode === 'senha' ? 'link' : 'senha'); setMsg(null); }}>
            {mode === 'senha' ? 'Entrar com link por e-mail' : 'Entrar com senha'}
          </button>
          {mode === 'senha' && (
            <button type="button" onClick={() => { setMode('link'); setMsg({ ok: true, t: 'Receba um link, entre e defina uma nova senha em Minha conta.' }); }}>
              Esqueci a senha
            </button>
          )}
        </div>
        {msg && <div className={'msg' + (msg.ok ? '' : ' err')} role="status">{msg.t}</div>}
      </form>
    </div>
  );
}

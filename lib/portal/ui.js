/* Ícones, cores e constantes da interface (iguais ao portal original). */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const IC = {
 megafone:P('<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>'),
 caixa:P('<path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>'),
 grafico:P('<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>'),
 moeda:P('<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2m0 8v2"/>'),
 carrinho:P('<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a1 1 0 0 0 1 .8h9.8a1 1 0 0 0 1-.8L21 7H6"/>'),
 pessoas:P('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>'),
 pasta:P('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5Z"/>'),
 chat:P('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>'),
 caminhao:P('<path d="M2 6h12v10H2zM14 10h4l3 3v3h-7"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'),
 engrenagem:P('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3.6 15H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9.7 4.4V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.1a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.1.3Z"/>'),
 casa:P('<path d="m3 11 9-7 9 7"/><path d="M5 10v10h14V10"/>'),
 clip:P('<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.6 8.6a2 2 0 0 1-2.8-2.8L15.5 7"/>'),
 doc:P('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
 x:P('<path d="M18 6 6 18M6 6l12 12"/>'),
 lixo:P('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
 alfinete:P('<path d="M12 17v5M8 3h8l-1 6 3 4H6l3-4Z"/>'),
 baixar:P('<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>'),
 mais:P('<path d="M12 5v14M5 12h14"/>'),
 copiar:P('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>'),
 escudo:P('<path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6Z"/>'),
 lapis:P('<path d="M4 20h4L19 9l-4-4L4 16Z"/>'),
 livro:P('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z"/><path d="M4 19V5M8 7h7"/>'),
 cadeado:P('<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'),
 alerta:P('<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17v.5"/>'),
 chave:P('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>'),
 check:P('<path d="m5 12 5 5 9-10"/>')
};
export const COLORS=['#0071e3','#ff9f0a','#34c759','#5e5ce6','#ff375f','#30b0c7','#bf5af2','#8e8e93'];
export const SETORES=['Administração','Almoxarifado','Comercial','Compras','Estoque','Financeiro','Produção','Logística','RH','TI','Diretoria','Outro'];
export const STATUS={'Aberto':'#0071e3','Em cotação':'#ff9f0a','Aprovado':'#5e5ce6','Comprado':'#30b0c7','Recebido':'#34c759','Recusado':'#ff375f'};
export const CATS={'Segurança da informação':['cadeado','#5e5ce6'],'Segurança do trabalho':['alerta','#ff9f0a'],'LGPD e privacidade':['escudo','#0071e3'],'Conduta e ética':['pessoas','#30b0c7'],'Acesso físico':['chave','#8e8e93'],'Uso do portal':['chat','#34c759'],'Outras':['livro','#bf5af2']};
export const PRIOR={'Baixa':'#8e8e93','Normal':'#0071e3','Alta':'#ff9f0a','Urgente':'#ff375f'};

export const SHELL = `<header class="top">
  <button class="menu-btn" id="menuBtn" aria-label="Abrir menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
  <div class="brand"><div class="mark" id="mark">E</div><span id="brandName">Portal da empresa</span></div>
  <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="Buscar comunicados e pedidos" aria-label="Buscar"></label>
  <button class="nav-btn" id="navPos" title="Mudar posição do menu" aria-label="Mudar posição do menu"></button>
  <button class="me" id="me" title="Minha conta" aria-label="Minha conta"></button>
</header>
<div class="shell">
  <nav class="side" id="side" aria-label="Canais"></nav>
  <main id="main"><div class="empty"><b>Carregando o portal…</b>Conectando aos canais.</div></main>
</div>
<div class="scrim" id="scrim"></div>
<div id="layer"></div>`;

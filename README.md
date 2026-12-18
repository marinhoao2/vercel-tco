# Portal da empresa

Portal interno de comunicação no estilo Apple: canais (Comunicados, Estoque, Comercial, Financeiro, Geral),
pedidos de compras numerados com PDF, biblioteca de políticas com confirmação de ciência e painel de adesão,
mensagens não lidas e administração de pessoas e canais.

- **Front-end:** Next.js (hospedado na Vercel)
- **Banco, login, anexos e tempo real:** Supabase (Postgres + Auth + Storage + Realtime)
- **Regras de acesso:** políticas RLS no próprio banco (`supabase/migrations`)
- **PDF dos pedidos:** gerado no navegador com jsPDF

👉 **Passo a passo para publicar:** [docs/DEPLOY.md](docs/DEPLOY.md)

## Rodar no computador

```bash
cp .env.example .env.local   # preencha com as chaves do Supabase
npm install
npm run dev                  # http://localhost:3000
```

## Estrutura

| Caminho | O que tem |
| --- | --- |
| `app/page.js` | Decide entre a tela de login e o portal |
| `app/login.js` | Login por e-mail e senha ou por link no e-mail |
| `lib/portal/app.js` | Interface do portal e acesso aos dados |
| `lib/portal/ui.js` | Ícones, cores e constantes |
| `app/api/convites` | Convidar pessoas por e-mail (somente administradores) |
| `app/api/membros` | Remover o acesso de alguém (somente o dono) |
| `supabase/migrations` | Tabelas, regras RLS, Storage e dados iniciais |

## Quem pode o quê

| Ação | Quem |
| --- | --- |
| Ver canais e políticas | Pessoas dos setores marcados neles (sem setor marcado = empresa toda) |
| Ver pedidos | Admins, quem criou, Almoxarifado, Compras e o setor solicitante |
| Responder tópicos | Quem vê o canal |
| Definir os setores das pessoas, canais e políticas | Administradores |
| Publicar | Todos no canal "todos publicam"; só administradores nos demais |
| Fixar publicações, gerenciar canais e políticas, mudar status de pedido | Administradores |
| Criar pedido de compra | Quem tem o setor Almoxarifado e administradores |
| Excluir publicação ou resposta | Autor ou administrador |
| Excluir pedido | Administrador, ou o autor enquanto estiver "Aberto" |
| Tornar alguém administrador, remover pessoas, mudar o nome da empresa | Dono do portal |
| Registrar ciência de uma política | Somente a própria pessoa (ninguém registra ou apaga por outra) |
| Ver o painel de adesão | Administradores |

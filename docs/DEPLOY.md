# Como publicar o portal (Supabase + Vercel)

Leva uns 20 minutos. Os planos gratuitos dos dois serviços atendem bem no começo.
Os nomes dos menus podem mudar um pouco com o tempo; procure pelo termo entre aspas.

---

## 1. Criar o banco no Supabase

1. Acesse <https://supabase.com> e crie uma conta (dá para entrar com o GitHub).
2. Clique em **"New project"**.
   - **Name:** `portal-empresa`
   - **Database password:** gere uma senha forte e guarde num lugar seguro.
   - **Region:** `South America (São Paulo)`.
3. Espere o projeto terminar de criar (1 a 2 minutos).

### 1.1 Criar as tabelas e as regras de acesso

1. No menu lateral, abra **"SQL Editor"** → **"New query"**.
2. Copie todo o conteúdo de [`supabase/migrations/20261218120000_portal.sql`](../supabase/migrations/20261218120000_portal.sql), cole e clique em **"Run"**. Deve aparecer "Success".
3. Abra outra query, cole o conteúdo de [`supabase/migrations/20261218120100_dados_iniciais.sql`](../supabase/migrations/20261218120100_dados_iniciais.sql) e clique em **"Run"**.
   Isso cria os 5 canais, as 2 publicações de exemplo e as políticas (1 publicada e 4 modelos em rascunho).
4. Por último, rode [`supabase/migrations/20261218140000_respostas_setores.sql`](../supabase/migrations/20261218140000_respostas_setores.sql)
   (respostas nos tópicos e setores por pessoa).

> Quem usa a linha de comando do Supabase pode fazer o mesmo com `supabase link` e `supabase db push`.

Esses arquivos já criam o bucket privado **anexos** (limite de 32 MB por arquivo) e ligam o tempo real.

### 1.2 Configurar o login

Em **"Authentication"**:

1. **"Sign In / Providers"** (ou "Providers"): deixe **Email** ligado e **desligue "Allow new users to sign up"**.
   Assim só entra quem for convidado, como acontece hoje com o Compartilhar do Claude.
2. **"URL Configuration"**:
   - **Site URL:** por enquanto `http://localhost:3000`. Depois do passo 3, troque pelo endereço da Vercel.
   - **Redirect URLs:** adicione `http://localhost:3000/**` e, depois do deploy, `https://SEU-PORTAL.vercel.app/**`
     (e o seu domínio próprio, se tiver).
3. (Recomendado para uso real) **"Emails" → "SMTP Settings"**: o e-mail padrão do Supabase envia poucas mensagens
   por hora e é só para testes. Cadastre um SMTP próprio (Resend, Brevo, Amazon SES ou o e-mail da empresa)
   para os convites e links de acesso chegarem sem atraso.
4. (Opcional) Em **"Email Templates"** traduza os textos de **Invite user** e **Magic Link** para português.

### 1.3 Pegar as chaves

Em **"Project Settings" → "API Keys"** (ou "API"), copie:

| No Supabase | Variável |
| --- | --- |
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` / `publishable` key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` / `secret` key | `SUPABASE_SERVICE_ROLE_KEY` (secreta: nunca compartilhe) |

---

## 2. Testar no computador (opcional)

```bash
git clone https://github.com/marinhoao2/vercel-tco.git
cd vercel-tco
cp .env.example .env.local     # cole as chaves
npm install
npm run dev
```

Abra <http://localhost:3000>.

---

## 3. Publicar na Vercel

1. Acesse <https://vercel.com> e entre com o GitHub.
2. **"Add New…" → "Project"** → escolha o repositório **vercel-tco** → **"Import"**.
   Se ele não aparecer, clique em "Adjust GitHub App Permissions" e libere o repositório.
3. O **Framework Preset** já vem como **Next.js**. Não mude os comandos de build.
4. Abra **"Environment Variables"** e cadastre as quatro variáveis do [`.env.example`](../.env.example):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e
   `NEXT_PUBLIC_SITE_URL` (pode deixar esta em branco por enquanto).
5. Clique em **"Deploy"**. Em 1 a 2 minutos sai um endereço como `https://vercel-tco.vercel.app`.
6. Volte ao Supabase (passo 1.2) e coloque esse endereço em **Site URL** e em **Redirect URLs**.
7. Na Vercel, preencha `NEXT_PUBLIC_SITE_URL` com o mesmo endereço e faça **"Redeploy"**
   (variáveis `NEXT_PUBLIC_` só valem depois de um novo deploy).

A partir daqui, **cada push na branch `main` publica sozinho**, e cada pull request ganha um endereço de prévia.

---

## 4. Primeiro acesso (você vira o dono)

Como o cadastro aberto está desligado, o primeiro usuário é criado à mão:

1. No Supabase, **"Authentication" → "Users" → "Add user" → "Send invitation"** com o seu e-mail.
2. Abra o e-mail e clique no link. O portal abre já logado.
3. Preencha nome, setor e, se quiser, uma senha. **A primeira pessoa a completar o perfil vira a dona do portal.**
4. Em **Administração → Empresa**, coloque o nome da empresa (aparece no topo e nos PDFs).

Para conferir ou trocar o dono depois, rode no SQL Editor:

```sql
-- quem é o dono hoje
select u.email from settings s join auth.users u on u.id = s.owner_id;
-- passar para outra pessoa
update settings set owner_id = (select id from auth.users where email = 'nova.dona@empresa.com.br');
```

## 5. Convidar a equipe

Em **Administração → Pessoas e administradores**, digite o e-mail e clique em **"Convidar por e-mail"**
(administradores podem convidar). A pessoa recebe o link, completa o perfil e passa a aparecer na lista,
onde o dono pode torná-la administradora ou remover o acesso.

- **Remover alguém** bloqueia a conta e tira a pessoa das listas, mas mantém publicações, pedidos e o
  registro de ciência das políticas (histórico para auditoria). Para devolver o acesso, no Supabase abra
  "Authentication" → "Users", tire o bloqueio ("Unban") e rode
  `update profiles set ativo = true where id = '<id da pessoa>';`.
- **Esqueceu a senha?** Na tela de login, "Esqueci a senha" envia um link; depois de entrar, clique no seu nome
  no canto superior direito (Minha conta) e defina uma nova senha.

## 6. Setores: quem vê o quê

Em **Administração**:

- **Setores:** a lista de setores da empresa. Dá para adicionar novos (ex.: Qualidade) e excluir os que não usam.
- **Pessoas e administradores → Setores:** marque um ou mais setores para cada pessoa. Só administradores mudam isso.
  Quem ainda não tem setor vê só o que é da empresa toda.
- **Canais → Editar → Quem vê este canal:** marque os setores. Sem nenhum marcado, o canal é da empresa toda.
- **Políticas → Editar → Vale para:** idem. O painel de adesão conta só as pessoas desses setores.

Regras fixas: o **Almoxarifado** cria pedidos de compras; **Almoxarifado e Compras** veem todos os pedidos;
cada pessoa vê também os pedidos que criou e os pedidos do seu setor solicitante. Administradores veem tudo.
Essas regras valem no banco (RLS), não só na tela.

## 7. Atualizar um portal que já está no ar

Quando chegar uma nova migração em `supabase/migrations`, rode **só o arquivo novo** no SQL Editor
(os anteriores já foram aplicados) e depois faça o merge do PR. A Vercel publica sozinha.

## 8. Domínio próprio (opcional)

1. Na Vercel: **Project → "Settings" → "Domains"** → adicione `portal.suaempresa.com.br`.
2. No provedor do domínio (Registro.br, Cloudflare etc.), crie o registro **CNAME** que a Vercel mostrar.
3. Atualize **Site URL** e **Redirect URLs** no Supabase e `NEXT_PUBLIC_SITE_URL` na Vercel, depois faça "Redeploy".

---

## Diferenças em relação ao portal no Claude

| Antes (artifact no Claude) | Agora |
| --- | --- |
| Convite pelo botão Compartilhar | Convite por e-mail em Administração |
| Login da conta Claude | E-mail e senha, ou link de acesso por e-mail |
| Dono = quem criou o artifact | Dono = primeira pessoa a completar o perfil (trocável por SQL) |
| Regras de acesso conferidas na interface | Regras conferidas no banco (RLS): mesmo chamando a API direto, ninguém burla |
| Número do pedido com trava temporária | Sequência do Postgres: nunca repete |
| Ciência das políticas gravada pelo navegador | Versão e data gravadas pelo banco; ninguém confirma por outra pessoa nem apaga o registro |
| Anexos no armazenamento do Claude | Bucket privado do Supabase, com links temporários de 1 hora |

## Problemas comuns

- **Tela "Falta configurar o Supabase"**: as variáveis `NEXT_PUBLIC_…` não foram cadastradas ou faltou o "Redeploy".
- **"Este e-mail ainda não foi convidado"**: convide a pessoa primeiro (passo 5).
- **O link do e-mail abre localhost ou dá erro de redirect**: confira Site URL e Redirect URLs (passo 1.2).
- **Convites não chegam**: configure o SMTP próprio (passo 1.2, item 3) e olhe a caixa de spam.
- **"Configure SUPABASE_SERVICE_ROLE_KEY"** ao convidar ou remover: a chave secreta não foi cadastrada na Vercel.
- **Uma pessoa nova não vê nada**: ela precisa completar o perfil (nome e setor) na primeira entrada.

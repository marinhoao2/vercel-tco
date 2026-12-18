-- Dados iniciais: os mesmos canais, publicações de exemplo e políticas do portal original.
-- Pode apagar as publicações de exemplo e adaptar os modelos de política pelo próprio portal.

insert into public.channels (id, name, descr, icon, color, post_by, sort_order) values
  ('comunicados', 'Comunicados', 'Avisos oficiais da diretoria para toda a empresa.', 'megafone', '#0071e3', 'admins', 1),
  ('estoque', 'Estoque', 'Movimentações, inventário e itens em falta.', 'caixa', '#ff9f0a', 'all', 2),
  ('comercial', 'Comercial', 'Metas, clientes, propostas e campanhas.', 'grafico', '#34c759', 'all', 3),
  ('financeiro', 'Financeiro', 'Prazos de pagamento, reembolsos e fechamento do mês.', 'moeda', '#5e5ce6', 'all', 4),
  ('geral', 'Geral', 'Conversas e avisos do dia a dia entre as equipes.', 'chat', '#30b0c7', 'all', 5)
on conflict (id) do nothing;

insert into public.posts (channel_id, title, body, author, author_label, pinned, created_at) values
  ('comunicados', 'Bem-vindos ao novo portal da empresa', 'A partir de hoje, os comunicados oficiais, avisos de estoque, comercial e financeiro ficam todos aqui.

Pedidos de compras do almoxarifado agora são gerados pelo canal Pedidos de compras, com número e PDF.

(Publicação de exemplo: pode excluir.)', null, 'Exemplo', true, '2026-12-18T11:40:00+00:00'),
  ('estoque', 'Inventário de fim de ano', 'A contagem geral do almoxarifado será na última semana do mês. Evitem retiradas sem requisição nesses dias.

(Publicação de exemplo: pode excluir.)', null, 'Exemplo', false, '2026-12-18T10:33:20+00:00');

insert into public.politicas (id, titulo, cat, resumo, texto, versao, obrigatoria, publicada, vigencia, revisao, responsavel, created_at, updated_by)
values ('modelo-conduta', 'Código de conduta', 'Conduta e ética', 'Respeito, integridade e conflitos de interesse.', 'MODELO: adapte aos valores da empresa antes de publicar.

1. Respeito
• Tratamos colegas, clientes e fornecedores com respeito. Assédio e discriminação não são tolerados.

2. Integridade
• Não oferecemos nem aceitamos vantagens indevidas.
• Brindes acima do valor definido pela empresa devem ser comunicados ao gestor.

3. Conflito de interesses
• Informe ao gestor qualquer relação pessoal ou financeira com fornecedores ou clientes.

4. Canal de denúncia
• Relatos podem ser feitos ao RH ou à diretoria, com garantia de confidencialidade.', 1, true, false, '2026-12-18', '2027-12-18', 'RH', '2026-12-18T12:23:20+00:00', null)
on conflict (id) do nothing;

insert into public.politicas (id, titulo, cat, resumo, texto, versao, obrigatoria, publicada, vigencia, revisao, responsavel, created_at, updated_by)
values ('modelo-lgpd', 'Privacidade e proteção de dados (LGPD)', 'LGPD e privacidade', 'Como tratar dados pessoais de clientes, fornecedores e colaboradores.', 'MODELO: revise com o encarregado de dados (DPO) ou o jurídico antes de publicar.

1. Princípios
• Colete apenas os dados pessoais necessários para a finalidade.
• Use os dados somente para o fim informado ao titular.

2. Acesso
• Acesse dados pessoais apenas quando sua função exigir.
• Não compartilhe dados pessoais com terceiros sem autorização.

3. Armazenamento
• Guarde documentos com dados pessoais em locais aprovados pela empresa.
• Descarte papéis com dados pessoais de forma segura.

4. Incidentes
• Vazamentos ou acessos indevidos devem ser comunicados imediatamente ao encarregado de dados.', 1, true, false, '2026-12-18', '2027-12-18', 'Encarregado de dados (DPO)', '2026-12-18T12:23:20+00:00', null)
on conflict (id) do nothing;

insert into public.politicas (id, titulo, cat, resumo, texto, versao, obrigatoria, publicada, vigencia, revisao, responsavel, created_at, updated_by)
values ('modelo-seguranca-informacao', 'Segurança da informação', 'Segurança da informação', 'Senhas, e-mail, dispositivos e tratamento de informações da empresa.', 'MODELO: adapte à realidade da empresa antes de publicar.

1. Senhas
• Use senhas com pelo menos 12 caracteres e não as compartilhe.
• Ative a verificação em duas etapas sempre que disponível.

2. E-mail e mensagens
• Desconfie de links e anexos inesperados. Na dúvida, confirme com o remetente por outro canal.
• Nunca informe senhas ou códigos recebidos por SMS.

3. Dispositivos
• Bloqueie a tela ao se afastar.
• Não instale programas sem autorização da TI.
• Comunique perda ou roubo de equipamentos imediatamente.

4. Informações da empresa
• Dados de clientes, preços e contratos são confidenciais.
• Não use pen drives ou contas pessoais para guardar arquivos da empresa.

5. Incidentes
• Comunique qualquer suspeita à TI em até 24 horas.', 1, true, false, '2026-12-18', '2027-06-18', 'TI', '2026-12-18T12:23:20+00:00', null)
on conflict (id) do nothing;

insert into public.politicas (id, titulo, cat, resumo, texto, versao, obrigatoria, publicada, vigencia, revisao, responsavel, created_at, updated_by)
values ('modelo-seguranca-trabalho', 'Segurança do trabalho e EPIs', 'Segurança do trabalho', 'Uso obrigatório de EPIs, procedimentos seguros e emergências.', 'MODELO: adapte com o SESMT ou o responsável técnico antes de publicar.

1. EPIs
• O uso dos EPIs indicados para cada função é obrigatório durante toda a atividade.
• Solicite a troca de EPIs danificados ao almoxarifado.

2. Procedimentos
• Siga as instruções de trabalho de cada máquina ou atividade.
• Nunca remova proteções de máquinas.

3. Ordem e limpeza
• Mantenha corredores e saídas de emergência livres.

4. Emergências
• Conheça as rotas de fuga e o ponto de encontro.
• Em caso de acidente, acione o responsável da área e o socorro (SAMU 192, Bombeiros 193).

5. Comunicação
• Relate quase-acidentes e condições inseguras ao seu gestor.', 1, true, false, '2026-12-18', '2027-06-18', 'SESMT / Segurança do trabalho', '2026-12-18T12:23:20+00:00', null)
on conflict (id) do nothing;

insert into public.politicas (id, titulo, cat, resumo, texto, versao, obrigatoria, publicada, vigencia, revisao, responsavel, created_at, updated_by)
values ('uso-do-portal', 'Uso do portal da empresa', 'Uso do portal', 'Como usar o portal com segurança: acessos, anexos e responsabilidades.', '1. Objetivo
Definir as regras de uso do portal interno de comunicação da empresa.

2. Acesso
• O acesso é pessoal e intransferível, feito pela conta Claude de cada colaborador.
• Níveis de acesso: Visualizador (somente leitura), Colaborador (publica e cria pedidos) e Editor (acesso completo, reservado a pessoas de confiança).
• Administradores do portal são definidos pelo dono do portal na área Administração.

3. O que pode ser publicado e anexado
• Comunicados, documentos de trabalho, fotos de itens e orçamentos.
• É proibido publicar ou anexar senhas, dados bancários, documentos pessoais de colegas ou clientes (CPF, RG, holerites) e qualquer informação protegida pela LGPD sem autorização do responsável.

4. Pedidos de compras
• Somente o almoxarifado e administradores geram pedidos. Cada pedido é numerado e seu histórico de status fica registrado.

5. Conduta
• Use linguagem profissional. Publicações ofensivas ou fora do propósito podem ser removidas pelos administradores.

6. Incidentes
• Se perceber acesso indevido, perda de dispositivo ou publicação de dado sensível, avise imediatamente um administrador.', 1, true, true, '2026-12-18', '2027-12-18', 'Administração do portal', '2026-12-18T12:23:20+00:00', null)
on conflict (id) do nothing;

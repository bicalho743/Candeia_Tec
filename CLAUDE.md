# Candeia Tec: guia para sessões do Claude

Responda em português, passo a passo e sem jargão. O dono é o Solano.

Trabalho no PC: ver bicalho743/meu-enxoval-em-dia/docs/CLAUDE-NO-PC.md

## O que é este repositório
- **Tipo:** site estático (não é app de loja). Publicado pelo GitHub Pages a partir da `main`, domínio **candeiatec.com.br**.
- `index.html`: site público. `hub/index.html`: painel interno com login Google (Firebase `corujalabs-hub`, 3 e-mails liberados).
- **CRM** (leads, vendas, campanhas, funil, automações do n8n): comece por [crm/LEIA-ME.md](crm/LEIA-ME.md).
  Plano e histórico: [crm/PLANO.md](crm/PLANO.md). Banco: [crm/banco/ESQUEMA.md](crm/banco/ESQUEMA.md).
- **Funções do Supabase** do CRM: `supabase/functions/` (hub-leads, hub-funil, hub-campanhas). Migrações: `supabase/migrations/`.
- **Apps e catálogo:** [CLAUDE-APPS.md](CLAUDE-APPS.md) e `apps/`. Os apps (Planner Organiza, MultiplicaMente,
  Meu Enxoval em Dia, Meu Studio em Dia) têm repositório próprio, com o CLAUDE.md de cada um.

## Ids e serviços
| Serviço | Id / endereço |
|---|---|
| Supabase (CRM) | projeto "Candeia CRM" `zottntimhhsgwsgtvguz` |
| Firebase (login do Hub) | `corujalabs-hub` |
| n8n | https://n8n-production-8a4b.up.railway.app (Railway) |
| Planilha do time | Google Sheets `1qfFkpP9ACuzrqQV232LqdaUsPi6kgR15tx0Gjqqcx8Y` |
| Funil do Planner | `plannerorganiza-api.onrender.com/admin/funil` (Render, repo PlannerOrganizer) |
| Conta de anúncios Meta | `act_382745975868770` (app "Candeia Tec Executor" 1456034082677762) |
| WhatsApp oficial | YCloud, WABA 1007475751983855, chamado #3912 |
| Expo, Codemagic, RevenueCat, App Store, Play | não se aplicam a este repositório (ver o repo de cada app) |

## Como publicar
- Site e Hub: commit e push na `main`. O GitHub Pages publica sozinho em 1 a 2 minutos.
- Funções do Supabase: deploy pelo conector do Supabase (`verify_jwt = false`, elas conferem o login sozinhas).
- Ver localmente: `python -m http.server 8080` na pasta do repositório e abrir http://localhost:8080/hub/.
- Não há build de loja nem workflow do Codemagic aqui.

## Textos e artes
- Textos do CRM e do Hub: dentro de `hub/index.html` e `crm/`.
- E-mails de boas-vindas: Planner Organiza usa o e-mail do backend do Planner (Brevo, lista 7). Os demais
  produtos ainda não têm texto (sairão pela Brevo com remetente Candeia Tec).

## Onde paramos — Painel Financeiro em dia (27/12/2026)
- **Hub → Dinheiro → Visão financeira** (`hub/#financeiro`): parava em julho porque só somava custos lançados à mão. Agora mostra gasto e receita de cada mês até hoje.
- **Gasto de junho/2026 em diante** (`FG_INICIO`): função `painel_gastos()` (migração `20261227_painel_gastos.sql`), que lê do Financeiro **só a categoria "Investimento Candeia Tec"**,
  somada por mês e serviço. O Financeiro é pessoal: descrição da compra, cartão e outras categorias não saem do banco. Serviço novo aparece como "Outros" até entrar na lista da função e em `FG_SERV`.
- **Uma fonte por mês, para não contar em dobro:** os lançamentos à mão (`D.costs`, por login, no Firestore) valem até maio; de junho em diante ficam guardados em Custos, fora da soma.
  Os anúncios da Meta já vêm como compra no cartão: não somar `gastos_campanha`.
- **Receita:** a mesma da tela Faturamento (`hub-faturamento?painel=1`). O valor digitado no mês vale mais que o automático; apagado, volta o automático.
- Compra nova no cartão só chega depois que o Financeiro é aberto, porque é ele que transforma o aviso do celular em lançamento.

## Onde paramos — Faturamento por produto no Hub (27/12/2026)
- **Hub → Dinheiro → Faturamento por produto** (`hub/#faturamento`): vendido, taxas e reembolsos e o que sobrou, por produto, com infoprodutos e apps juntos, em reais.
  Função `hub-faturamento` + migração `20261227_faturamento_produto.sql` (tabela `faturamento_dia`, função `faturamento_produtos`). Só totais, nada de comprador.
- **Kiwify:** sai de `eventos` (n8n), que já guarda o valor depois da taxa. O preço cheio é calculado pela tarifa (`kiwify_bruto`: 8,99% + R$ 2,49 no principal, 8,99% no adicional);
  se a Kiwify mudar a tarifa, trocar ali. Vendas de antes de 23/11/2026 estão em `faturamento_dia`; de 23/11 em diante a tabela recusa linha da Kiwify, para não contar em dobro.
- **Apps:** gráfico "Revenue" da RevenueCat. Uma tarefa agendada do Claude lê pelo conector todo dia às 7h07 e grava com `faturamento_gravar_app` e `cache_externo` (`faturamento_apps`), sem chave no banco.
  Opcional: com `REVENUECAT_API_KEY` nos Secrets do CRM, a função `hub-faturamento` lê de hora em hora (aplicar `20261227_faturamento_agenda.sql`) e a tarefa agendada para sozinha.
  A tela avisa se a última leitura tiver mais de 30 horas. App novo: incluir em `APPS` de `revenuecat.ts` e na tarefa agendada.
- **Compra de teste:** contato com a tag `interno` no CRM ou `utm_source` começando com `teste`. Aparece à parte, fora das somas. Campanhas ainda soma as compras de teste.
- Fora da tela: assinaturas do Planner pelo site (Stripe).

## Onde paramos — Hub instalável pelo Chrome (27/12/2026)
- `hub/manifest.webmanifest` + ícones `assets/hub-icon-*.png` (feitos de `candeia-tec-logo.svg`): o Chrome oferece "Instalar app" em `candeiatec.com.br/hub/`.
- **Sem service worker, de propósito:** o Chrome não exige, e assim o Hub nunca abre versão antiga nem guarda dados. O login continua valendo só enquanto a janela está aberta.

## Onde paramos — Módulo Ativos no Hub (22/12/2026)
- Pedido do CEO pelo Diretor Geral. **Hub → Empresa → Ativos** (`hub/#ativos`), só leitura: semáforo no topo, lista "Depende do CEO" e 4 abas
  (Perfis, Contas de anúncio, Pixels e apps, Lojas e checkouts) com filtros por cor, produto e fase, e o motivo de cada cor.
- **Fonte única:** `OpenBot\Shared\candeia-tec\ativos\CADASTRO-DE-ATIVOS.md`. O PC monta uma "foto" com `ferramentas\ativos_hub.py` (cadastro + Upload-Post +
  métricas do Analista + 2 últimos relatórios do Aquecedor), tira e-mail, telefone, senha e token (login = só o nome do perfil do Chrome) e envia à função
  **`hub-ativos`** v1 (POST com `HUB_OPERACAO_WRITER_KEY`; a função recusa a foto se achar e-mail, telefone ou token). Roda sozinho no fim do `relatorio_impresso.py` (07h30).
- Banco: tabela `hub_ativos_leitura` e função `ativos_contas_anuncio()` (gasto do mês e campanhas veiculando por conta, do `campanhas_meta`/`gastos_campanha`),
  migração `20261222_hub_ativos.sql`, só service_role. O semáforo das contas é calculado na função (limite, pagamento, Executor).
- Proposta de métricas e regras: `OpenBot\Shared\direcao-geral\proposta-hub-modulo-ativos-2026-12-22.md`; retorno: `retorno-hub-modulo-ativos-2026-12-22.md`.
- **Meta de posts:** 6 por semana para quem está postando (decisão do Solano, 22/12), em `ativos_hub_config.json`. Se mudar, trocar também o rodapé da aba Perfis.
  Sem fonte ainda: AEM, SKAdNetwork e leitura ao vivo de Pixel e lojas.

## Onde paramos — Duda na tela Atendimento do Hub (22/12/2026)
- Hub → Atendimento mostra **Lívia, Clara e Duda**. A Duda (Meu Studio em Dia) roda no Garimpo de Sites (Render, repo `garimpo-sites`) e manda a própria
  situação a cada 2 min (`src/lib/atendimento/hub.ts` lá); Lívia e Clara continuam saindo do PC. Só números e estados, sem conversa nem telefone.
- Função `hub-assistentes` v2: uma chave por origem, e cada chave só grava as suas assistentes. A chave da Duda nasce no disco do Render (`dados/hub-chave`);
  se o disco for trocado, copiar a nova impressão digital do registro do Render (linha `[hub]`) para `ORIGENS_CHAVE` e publicar a função de novo.
- Módulo **Prompt IA** removido do Hub no mesmo dia.

## Onde paramos — Filtro por produto no Hub → Campanhas (21/12/2026)
- **No ar:** filtro "Produto" (11 opções), produto em cada campanha e situação "Agendada"/"Preparando". Os totais de "Por campanha" seguem o filtro;
  o resumo de vendas do topo é sempre de todos os produtos, e a tela diz isso.
- O produto fica em `campanhas_meta.produto` (migração `20261221_campanhas_produto.sql`). Campanha nova: o banco preenche pela função `campanha_produto`
  (nome, depois página; sem certeza, "Outros"). Corrigir à mão: alterar a coluna; valor diferente de "Outros" é mantido. Produto novo: incluir na função e no
  seletor `cp-prod` de `hub/index.html`. `hub-campanhas` v18 usa `campanhas_todas_produto`.
- **Tarefa das 07h30:** parou em 19 e 20/12 esperando permissão para ler arquivos. O script agora vai dentro do texto da tarefa (`crm/meta/TAREFA-07H30.md`);
  se ele mudar, atualizar o texto. Conferir se a rodada de 21/12, 07h31, terminou. `perfil_chrome` não é mais atualizado por ela.

## Onde paramos — Gasto errado no Hub → Campanhas (19/12/2026)
- O fluxo do n8n "Gasto das campanhas (aba Métricas)" perde a vírgula desde 26/11 (69,82 virava 6.982). As telas agora contam só linhas com o
  **número** da campanha na Meta (migração `20261219_gasto_direto_da_meta.sql`, aplicada). As linhas do n8n ficam na tabela, sem somar.
- **No ar (ok do Solano em 19/12):** a tela lê **todas** as contas que o Executor enxerga (8) e mostra por campanha a conta, a página, o Instagram, o perfil do
  Chrome ("não confirmado" sem prova) e o resultado da Meta, sem somar tipos diferentes. Migração `20261219_campanhas_todas_as_contas.sql` aplicada
  (`meta_gravar(jsonb)` grava tudo; só service_role), `hub-campanhas` v17 e 60 dias de gasto gravados e conferidos conta por conta.
- **Tarefa das 07h30** (`atualizar-campanhas-meta`): texto em `crm/meta/TAREFA-07H30.md`; usava a cópia de `crm/meta/ler-campanhas.js` na pasta da tarefa, mudou em 21/12 (acima).
  Lê os últimos 10 dias.
- Fora do alcance do Executor: contas do Frei (`1532388775200287`) e da Candeia (`4550905515148724`).

## Onde paramos — Relatório impresso e leads de ontem (11/12/2026)
- Pedido do CEO pelo Diretor Geral: relatório diário **impresso** (1 página A4, Canon G3010 padrão) em `OpenBot\Shared\candeia-tec\ferramentas\relatorio_impresso.py`
  (+ `relatorio_impresso_campanhas.js` no Executor e `relatorio_impresso_config.json`). Comando no `LEIA-ME.md` da mesma pasta. Sai às **07h30** (rotina do Diretor Geral) e mostra **ontem** como coluna principal;
  postagens com uma linha por perfil e rede (vermelho = rede sem post ontem e hoje) e média de views dos 5 últimos posts. Custo no alto: ontem, acumulado e previsto do mês
  (acumulado + despesas da planilha com data futura ou assinatura mensal ainda não lançada + ritmo diário dos anúncios × dias restantes). Impressão de teste não pedida.
- Seção 5 "Leads do Hub de ontem por app" (pedido do CEO pela sessão 03): função nova **`relatorio-leads`** v1 no CRM, só contagens por app, país e idioma
  (EUA e inglês sempre visíveis). Acesso com `Authorization: Bearer` + `HUB_OPERACAO_WRITER_KEY` (a mesma chave da rotina do PC; sem chave = 401).
- Perfil EUA do Enxoval (Baby Season, @babyseasonapp): "não criado" em 11/12; quem cria é o Solano. Trocar a situação no `relatorio_impresso_config.json`.

## Onde paramos — Funis do Enxoval, Meu Studio e Frei Miguel no Hub (10/12/2026)
- Pedido do Solano pela sessão 03. Hub → CRM e funil ganhou as abas **Funil do Enxoval**, **Funil do Meu Studio** e **Funil do Frei Miguel**,
  ao lado do Funil do Planner (`hub/#funil-enxoval`, `#funil-studio`, `#funil-frei`): etapas com barras, maior queda, por origem, por dia e 7/14/30/60 dias.
- Função `hub-funil-apps` (v1, só totais, cache de 10 min em `cache_externo`, chaves `funil_<app>_<dias>`):
  - **Enxoval:** questionário (aparelhos em `onboarding_drafts`) → conta → marcou 1º item → comunidade → Premium (`entitlements`, sem `mock`). Origem = resposta "Como você chegou até aqui?"; também por idioma.
  - **Meu Studio:** conta → 1º serviço → 1ª cliente → 1º atendimento → link de agendamento → pedido pelo link → Pro ativo. O app não guarda origem: a quebra é pela forma de entrar (e-mail, Google, Apple).
  - **Frei Miguel:** não tem app nem banco; o funil sai dos eventos do CRM com marca `frei` (Kiwify → n8n "CRM — Kiwify"): chegou → checkout → Pix/boleto → comprou → sem reembolso, por utm_source e utm_campaign.
    Em 10/12: nenhum evento do Frei ainda (0 vendas na Kiwify em 90 dias). O webhook `kiwify-crm` vale para todos os produtos e o produto ativo do checkout já está ligado à marca.
- **Depende do Solano:** salvar `ENXOVAL_SERVICE_ROLE_KEY` e `STUDIO_SERVICE_ROLE_KEY` nos Secrets do Supabase do CRM. Até lá as abas do Enxoval e do Studio mostram o aviso de chave faltando.
  As mesmas chaves ligam a importação de cadastros desses apps para Hub → Leads (`crm-cadastros`).
- **Premium do Enxoval vem da RevenueCat** (`hub-funil-apps` v4): o app cobra no iPhone e no Google Play pela RevenueCat e não grava a compra
  na tabela `entitlements`, por isso a 1ª assinatura (iPhone, 07/12) não aparecia. **Depende do Solano:** criar na RevenueCat uma chave secreta v2
  só de leitura e salvar como `REVENUECAT_API_KEY` nos Secrets do CRM. Sem ela, a nota do funil avisa que o Premium está incompleto.
- **Origem nos leads** (pedido confirmado pelo Solano): `crm-cadastros` v2 grava nos cadastros do Enxoval `origem_app` ("Como você chegou até aqui?"), `pais` e `idioma`;
  `hub-leads` v11 devolve `como_chegou` (essa resposta ou o utm_source). Hub → Leads mostra "veio por …" e tem o filtro "Todas as origens".
  O Meu Studio não pergunta a origem nem guarda UTM, então seus leads ficam sem origem.

## Onde paramos — Hub em 7 grupos, Voltar e saúde da planilha (10/12/2026)
- Feitas as 2 propostas do BOSS aprovadas pelo CEO. Registro de cada uma no fim do arquivo, em `OpenBot\Shared\direcao-geral\propostas-candeia-tec\`.
- **Hub:**
  - cada tela tem endereço próprio (`hub/#leads`, `#financeiro`…): o Voltar do navegador e do celular funciona, e recarregar mantém a tela;
  - **Buscar tela** no alto do menu (atalho `/`);
  - menu em 7 grupos: Hoje, Vendas, Dinheiro, Conteúdo, Produtos, Empresa, Sistema. Só um grupo fica aberto por vez, e no celular ele fecha depois de escolher;
  - a mudança foi feita **por cima do redesenho do pen.dev** (CRM novo, com "Faça agora" e próximo passo), que estava sem commit.
- **Operação dentro do Hub:**
  - as telas de `hub/operacao/` abrem num quadro dentro do Hub (`#agenda`, `#videos`, `#metricas`, `#pastas`, `#planilha`…);
  - os endereços antigos levam para os novos.
  - Na hora de mexer em `go()`: `assets/lojas.js` embrulha essa função e precisa repassar `opts`.
- **Planilha do time** (`hub/#planilha`): semáforo por aba e espaço no Google.
  - Banco: `hub_operacao_gravar_planilha` (migração `20261210_hub_operacao_planilha.sql`). A leitura completa do PC preserva a parte "planilha".
  - Função: `hub-operacao` v12.
  - 1ª leitura gravada em 10/12: tudo em dia, e o Google com 242,7 GB de 2.199 GB.
  - Envio automático **ligado pelo Instalador** (Coletor de Agenda, de hora em hora no minuto 20, 06h20–23h20) com a chave do cofre do PC;
    alerta no relatório das 21h30. Registro: `OpenBot\Shared\direcao-geral\pedido-instalador-saude-planilha-2026-12-10.md`. Sem envio por 24 h, a tela fica cinza.

## Onde paramos — Diretor BOSS do OpenBot propõe mudanças (09/12/2026)
- O **Diretor Geral - BOSS** (OpenBot, `agent-60493246…`) agora **lê** este repositório: só esta pasta, sem editar. Ficam
  bloqueados `Chaves Privadas`, `.git`, `.env` e arquivos de chave. A regra está nas instruções dele (`AGENTS.md`, seção
  "Propor mudanças no Candeia Tec").
- Ele escreve propostas em `C:\Users\solan\OpenBot\Shared\direcao-geral\propostas-candeia-tec\` (modelo em `MODELO.md`).
  **Ao abrir a sessão 00, olhar essa pasta:** listar ao Solano as que estão "aguardando CEO", só executar depois do sim dele e
  preencher o registro no fim do arquivo. Cópia das configurações antigas do BOSS: `Shared\direcao-geral\backup-leitura-candeia-2026-12-09\`.

## Onde paramos — Cadastros dos apps no CRM e Resumo de vendas (07/12/2026)
- **Cadastros → CRM:** função `crm-cadastros` (pg_cron a cada 15 min) traz quem cria conta nos apps para Hub → Leads, com nome,
  e-mail, telefone, UTM e "aceitou WhatsApp". **Planner ligado:** 70 contas importadas (25 com telefone). Não dispara mensagem.
- **Depende do Solano:** salvar nos Secrets do Supabase do CRM `ENXOVAL_SERVICE_ROLE_KEY` (projeto `rppwcoofmfsxcyfqpctl`) e
  `STUDIO_SERVICE_ROLE_KEY` (`tfcuhpwgwogiwgoemeqc`). O conector daqui não acessa esses dois projetos. O Enxoval não pede telefone
  (só nome e e-mail); o Studio usa o WhatsApp da página de agendamento.
- **Hub → Campanhas** ganhou no topo o **Resumo de vendas e anúncios** (faturamento, gasto, ROAS, ROI, ticket, custo por venda e por
  cadastro, checkout → compra, reembolsos, retorno de cada anúncio, ritmo por dia, por origem). Dados: `vendas_resumo` via `hub-campanhas` v13.
  Os cadastros do Planner com UTM agora também contam como leads das campanhas.

## Onde paramos — Funil do Planner: "Assinando hoje" (06/12/2026)
- "Outra origem" no Funil = plano Pro ligado à mão, sem pagamento (sem Stripe, Google ou Apple). A tela agora diz
  "liberada à mão, sem pagamento". Em 06/12 a única conta assim era de teste da família; a RevenueCat tinha 0 assinaturas ativas.
- Telefones de quem se cadastra no Planner ficam só no banco do Planner (Render, `perfis.telefone`); desde 07/12 chegam ao CRM (ver acima).

## Onde paramos — Mercado Livre Afiliados no Hub (04/12/2026)
- Hub → Ferramentas tem **Mercado Livre Afiliados** (Monetização), com atalho para o painel. Entra sozinho, uma única vez, no próximo login.
- Ferramenta nova para quem já tem dados salvos: acrescentar em `TOOL_SEEDS` (`hub/index.html`); mudar só o padrão `tools` não aparece.
- **Depende do Solano:** preencher o e-mail da conta na tela do Hub (não no código, o repositório é público). Vitrine pública com links
  de afiliado no site não foi pedida.

## Onde paramos — Operação com a marca Candeia Tec (03/12/2026)
- `hub/operacao/` usa a marca **Candeia Tec** (vela, creme `#FAF7F2`, âmbar `#C97D12`, Plus Jakarta Sans), as mesmas cores de
  `assets/theme-light.css` e `theme.css`, e segue o tema claro/escuro escolhido no Hub. **Não usar a identidade da antiga Coruja Labs.**
- Uma tela por vez pelo menu (`#hoje`, `#agenda`, `#videos`, `#pastas`, `#perfis`, `#metricas`, `#campanhas`, `#fontes`); os links do Hub
  continuam valendo. Sem login, as áreas sem dados ficam escondidas (classe `sem-dados` no body).

## Onde paramos — Funil do Planner no Hub (03/12/2026)
- `PLANNER_FUNIL_CHAVE` certa nos três lugares (Render do Planner, Secrets do Supabase e cofre do OpenBot): se trocar, trocar nos três.
- A tela **Funil do Planner** lia um formato antigo e aparecia vazia ("NaN contas"). Agora lê a versão 2 do `/admin/funil`: só totais,
  com etapas, canal, origem, situação das contas e dias de cadastro. O Planner não manda lista de contas (sem dado pessoal), então ela saiu da tela.

## Onde paramos — operação, prospecção e campanhas (30/11/2026, 19h30)
- **Hub → Campanhas:** mostra **todas as 34 campanhas** da conta Meta (inclusive sem gasto), com coluna **Situação**
  (Veiculando / Ativa sem veicular / Pausada / Concluída) e filtros (busca, situação, com ou sem gasto). Dados: tabela
  `campanhas_meta` + função `campanhas_todas` (migração `20261130_campanhas_meta.sql`), `hub-campanhas` v8.
  A lista é atualizada pela tarefa agendada do Claude **"Atualizar lista de campanhas Meta no Hub"** (todo dia 07:30,
  Meta só leitura pelo Executor). Ela ainda não rodou: na primeira vez pode pedir permissão (clicar "Executar agora").
  O gasto diário continua vindo do n8n. Nomes repetidos foram diferenciados no CRM com (A)/(B) ou data.
- **Hub → menu:** item "Prontos" retirado (a página continua no código).
- **Instagram → CRM:** comentários/DMs com "planner" nos 5 perfis entram pela função `crm-instagram` (webhook do
  Upload-Post). Automação "comente PLANNER" ligada nos 3 perfis de nicho e na Tâmara.
- **Prospecção (fora deste repo):** Garimpo em `C:\PROJETOS DIGITAIS\INFRA\garimpo` (painel localhost:3000), WhatsApp
  Business atual conectado por QR (Baileys), Rastro ligado. **327 personal organizers** importadas do CRM (tag
  `prospect`). Disparador `scripts/disparador-candeia.mjs`: 1ª mensagem aprovada ("Aqui é a Clara, do Planner
  Organiza…"), **5 por dia útil, 9h–18h, 10–25 min de intervalo**. IA "Clara" no Gemini 2.5 Flash (grátis) em modo
  **automático**, instruções em `dados/instrucoes-clara.txt`. 30/11: 3 enviadas, 1 resposta (número era de uma
  saboaria → `numero_errado` + não perturbe no CRM). **Tudo roda só com o PC ligado e o processo aberto** (Garimpo,
  WhatsApp, Rastro e disparador foram iniciados por uma sessão do Claude Code: se ela fechar, param).
- **Resumo diário da prospecção:** tarefa agendada "Resumo diário do Garimpo" (seg–sex 18:15) manda e-mail do Gmail
  do Solano para `contato@candeiatec.com.br` (cópia chega no candeiatec.app, lido pelo agente E-mail do OpenBot).
- **Meu Studio em Dia:** 62 salões/studios de BH já estão no CRM como prospect, **mas não contatar** até o app estar
  público na Play (hoje dá 404).
- **OpenBot / Diretor:** o Codex ficou sem limite; o Solano decidiu usar **Claude Opus 5.5 com Acesso completo,
  temporariamente** (controle de tela desligado; bloqueios do `.claude/settings.json` conferidos). Voltar para Codex
  (GPT-6.2 Sol, alto, Somente o espaço de trabalho) quando o limite renovar. O OpenBot 0.80 não roda o Claude pelo
  WSL2 (Instalador conferiu); registro em `OpenBot\Shared\direcao-geral\pedido-instalador-diretor-claude-wsl2-2026-11-30.md`.
- **WhatsApp Business:** capa com centro livre e foto de perfil novas em
  `02-PLANNER\planner-app\marketing\whatsapp\` (falta o Solano trocar no celular).
- **Pendências:** campanha TAMARA_DIRECT_AB_REELS veiculando até 06/12 (acompanhar); CEO-Vendas-Round01 está "ativa
  sem conjunto ativo"; trocar as bios pelos links de `OpenBot\Shared\candeia-tec\utm\links-utm.md`; depois, ligar as
  respostas do Garimpo ao CRM automaticamente (hoje é à mão).

## Onde paramos — sessão 09 CRM e Hub (30/11/2026, noite)
- **Conferido no ar:** `plannerorganiza-api.onrender.com/admin/funil` já existe (responde 401 sem chave). Falta só o
  Solano salvar `PLANNER_FUNIL_CHAVE` nos Secrets do Supabase (Candeia CRM → Edge Functions → Secrets), com o mesmo
  valor configurado no Render do Planner. Até lá a tela "Funil do Planner" mostra o aviso de chave faltando
  (`cache_externo` vazio, nenhuma chamada a `hub-funil` nas últimas 24 h).
- **CRM:** 402 contatos e 13 eventos; **nenhum evento da Kiwify ainda** → conferir a primeira venda real quando chegar.
- Demais pendências sem mudança: YCloud #3912, Brevo para candeiatec.com.br, token só leitura do Meta (opcional),
  assinatura da Kiwify antes de mensagem automática de carrinho e UTM. (Menu de 7 itens: feito em 10/12.)

## Onde paramos (30/11/2026, noite)
- **Pastas do PC 00 a 13 criadas.** `09-CRM` e `10-OPENBOT` têm cada uma um clone do Candeia_Tec (cuidado: 3 cópias do
  mesmo repo no PC; sempre `git pull` antes e `git push` depois). `11-MARKETING` recebeu Casa em Ordem, Frei Miguel,
  Meu studio em dia e Multiplicamente.
- **`meu-studio-em-dia` agora está em `01-MEU STUDIO\`** (as 3 sessões antigas foram arquivadas). Abrir uma sessão
  nova "01 - Meu Studio em Dia" nessa pasta.
- **`Planner Organiza` (conteúdo de redes) agora está em `11-MARKETING\`**; a pasta antiga "CONTEÚDO POSTAGENS REDE
  SOCIAL" foi apagada (estava vazia). A sessão "Stories faltantes para postagem de 15 dias" foi arquivada: abrir uma
  sessão nova "11 - Marketing e redes" em `11-MARKETING\` (os stories do Planner continuam pendentes lá).
- **Reorganização das pastas 00 a 13 concluída.**

## Onde paramos (26/11/2026)
- **Pronto e publicado:** telas Leads (CRM), Funil do Planner e Campanhas no Hub; fluxos do n8n Kiwify → CRM,
  Espelho da aba Leads, Brevo lista 7 → CRM e Gasto das campanhas (aba Métricas). Fluxo "Meta Ads — Budget FDS
  Boost" desligado (token vencido).
- **Esperando outra pessoa/sessão:**
  - sessão do PlannerOrganizer criar o `/admin/funil` e a chave. Depois o Solano salva `PLANNER_FUNIL_CHAVE` nos Secrets do Supabase;
  - YCloud responder o chamado #3912 (erro #100, forma de pagamento da WABA), ou o Solano responder ao Jose.
- **Falta fazer:**
  - autenticar candeiatec.com.br na Brevo e aprovar os textos de boas-vindas dos outros produtos;
  - (opcional) token só leitura do Meta para o fluxo de gasto por anúncio (`R9Gyn15TxNgZWflS`). Ao ligar, desligar o da aba Métricas.
- **Decisões pendentes do Solano:**
  - limpeza visual do Hub: proposta de 7 itens no menu e uma cor só;
  - Gestor de Anúncios do OpenBot adotar o padrão de UTM das campanhas novas.
- **Branches:** trabalhar na `main`. `claude/serene-rubin-xpfd62` é um histórico separado com o plano antigo
  (`docs/crm/`); o conteúdo útil já foi para `crm/PLANO.md`. As branches `claude/hub-*` já estão na `main`.

## Também feito em 15 a 20/11/2026 (sessão do Hub)
- **Apps nas lojas:** `apps/catalogo.json` (fonte única dos dados de cada app nas lojas), `apps/PADRAO.md`,
  `apps/gerar_planilha.py` → `apps/STATUS_APLICATIVOS.xlsx`, página "Apps nas lojas" no Hub (`assets/lojas.js`).
- **E-mails:** contato público de todos os apps é `contato@candeiatec.com.br`. A conta Google da empresa passou de
  corujalabs.dev@gmail.com para `candeiatec.app@gmail.com`; a antiga foi desativada e saiu do login do Hub em 14/12/2026. Frei Miguel: `freimiguel@gmail.com`.
- **Hub:** botão Dashboard no topo do menu (planilha do time); tema claro padrão; migrações do Portfólio até
  `seedVersion` 7 (`assets/portfolio.js`).
- **WhatsApp Business:** capa e foto do perfil em `marca/whatsapp/` (gerar com `node marca/whatsapp/gerar.js`).
- **Pendências ligadas a outros repositórios:** remetente `contato@candeiatec.com.br` no Brevo e senha do banco
  exposta na landing do Planner (ver `LandingPage_Planner/CLAUDE.md`); confirmar que `contato@candeiatec.com.br` recebe e-mails.
- **Branch `claude/amazing-mendel-cvpd2z`:** tudo dela já está na `main`; pode ser apagada no GitHub.

## Regras
- Repositório **público**: nunca colocar chaves, tokens, senhas ou dados de clientes.
- Pagamento, apagar algo ou mensagem para cliente: perguntar ao Solano antes.
- A aba "Leads" da planilha do time é escrita pelo n8n: não editar à mão.
- Não religar o fluxo "Temp — HTTP Proxy" do n8n.

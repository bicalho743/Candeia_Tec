# Automações da Candeia Tec (sessão 10 - OpenBot e automações)

Comece por aqui. Este arquivo lista **o que existe hoje** no n8n, no Executor e no OpenBot, e o **modo de aprovação**
de cada um. Levantamento de 30/11/2026.

> **Repositório público.** Só nomes e ids. Nunca chaves, tokens, senhas, endereços de MCP com credencial ou e-mails
> de clientes. Segredos ficam nos cofres: credenciais do n8n, contas do Executor, cofre do OpenBot.

## Onde paramos — LER PRIMEIRO

- **Pendente (depende do Solano):**
  1. Decidir o **modo de aprovação do Executor por app** (ex.: Upload-Post sem aprovação para os stories?). Hoje a
     conexão "Upload-Post (somente)" e a "Funcionários Candeia Tec" liberam *todas* as ferramentas do Upload-Post.
  2. **OpenBot aprova tudo sozinho** (`defaultAutoApprove: true`). Decidir se continua assim ou se os agentes que
     publicam ou gastam (Gestor de Anúncios, Produção, Arte) passam a pedir aprovação.
  3. Token só leitura do Meta (`ads_read`) para ligar o fluxo do n8n "CRM — Gasto diário do Meta Ads".
  4. Gestor de Anúncios adotar o padrão de UTM das campanhas novas (ver `crm/LEIA-ME.md`).
  5. **WhatsApp de vendas e atendimento (decidido em 30/11/2026: número novo).** O 31 98742-8641 segue travado no
     YCloud (#3912: a conta `1007475751983855` já tem forma de pagamento). O robô vai usar um **chip novo, numa conta
     de WhatsApp nova** criada pela YCloud, só pela API (sem app no celular), atendido pelo Chatwoot. Passos do Solano:
     comprar o chip (número que nunca teve WhatsApp, ou apagar a conta antes), entrar na YCloud pelo Facebook, escolher
     a empresa tamaraorganiza, **criar nova conta do WhatsApp**, nome de exibição "Candeia Tec", confirmar o código por
     SMS ou ligação, colocar crédito na YCloud. Depois a sessão 10 liga o Chatwoot e o n8n e submete os modelos de
     mensagem para a Meta aprovar. Nada sai para cliente antes de o Solano aprovar os textos.
- **Pendente (sessão 10 pode fazer):** limpar agentes duplicados no OpenBot (há dois de Revisão, Produção, Arte,
  Coordenação e INSTALADOR) — só depois de o Solano dizer quais ficam.
- **Não fazer sem perguntar:** ligar fluxo, apagar fluxo/credencial/agente, ativar campanha ou mexer em verba no Meta.

## 1. n8n (Railway)

Endereço: https://n8n-production-8a4b.up.railway.app. Ativar um fluxo = botão "Publish". Detalhes dos fluxos do CRM em
[`crm/LEIA-ME.md`](../crm/LEIA-ME.md).

| Fluxo | Id | Estado | O que faz |
|---|---|---|---|
| CRM — Kiwify (todos os produtos e eventos) | `DMCkVjYUBHrmDvji` | ligado | Webhook `/webhook/kiwify-crm` → `registrar_evento` no Supabase |
| CRM — Espelho da aba Leads | — | ligado | A cada 15 min reescreve a aba Leads da planilha do time |
| CRM — Leads da Brevo (Planner Organiza) | `aHkGs7TzJdSRpvkl` | ligado | Lista 7 da Brevo → CRM |
| CRM — Gasto das campanhas (aba Métricas) | `nFyYkc98q9uz4AEA` | ligado | 12h e 20h, aba Métricas → `gastos_campanha` |
| CRM — Gasto diário do Meta Ads | `R9Gyn15TxNgZWflS` | **desligado** | Nível anúncio, API do Meta. Espera token só leitura; ao ligar, desligar o da aba Métricas |
| Meta Purchase - Casa em Ordem | — | ligado | `/webhook/kiwify-purchase` → evento de compra no Meta |
| RevenueCat Acesso - Casa em Ordem | — | ligado | `/webhook/kiwify-revenuecat` |
| Formulários do site da Tâmara | — | ligado | `/webhook/contato-site`, `/webhook/lista-espera` → planilha |
| Meta Ads — Budget FDS Boost (Casa em Ordem) | — | **desligado** | Token vencido em 16/10; não religar com token no código |
| Temp — HTTP Proxy | — | **desligado** | **Nunca religar** |
| TEST-Kiwify-Webhook | — | — | Teste: pode ser apagado (perguntar antes) |

Modo de aprovação: o n8n não pede aprovação; cada fluxo roda sozinho quando ligado. Por isso ligar/desligar é decisão do Solano.
Credenciais (só nomes): "Supabase account" (`cD0MJ9DZr4DDQPvZ`), "Kiwify API - Casa em Ordem", "Brevo — n8n CRM",
"Google Sheets account", "Airtable Personal Access Token account". "Postgres account" está quebrada e só 4 fluxos desligados a usam.
Script de referência: [`crm/n8n/criar-fluxo-meta-gasto.js`](../crm/n8n/criar-fluxo-meta-gasto.js).

## 2. Executor (app.executor.sh)

Organização com um membro (conta Candeia Tec). Apps instalados:

| App (slug) | Id | Origem |
|---|---|---|
| Meta Ads (`meta-ads`) | `app_a1d252f5-666a-4d67-92b6-a23af096269c` | catálogo |
| Upload-Post (`upload-post`) | `app_d5e6466f-b32e-4383-90bc-847c05e53aea` | catálogo |
| Google Sheets (`google-sheets`) | `app_505a1520-3d5a-4e61-98ee-b662ac56c647` | catálogo |
| Google Drive (`google-drive`) | `app_8305208e-fce4-4306-80f1-099fcfb47ec0` | catálogo |
| Gmail candeiatec.app (`gmail-candeiatec-app`) | `app_09c70e58-1b99-4d65-b513-554877cdc615` | catálogo |
| Brevo (`brevo`) | `app_06af6030-a97c-4634-bec2-878b1c4bd0d1` | catálogo |
| Stripe (`stripe`) | `app_fec60b5a-c7ad-4f88-bfd5-9ed974bb1c82` | catálogo |
| Kiwify (`kiwify`) | `app_e8f807cd-623d-4deb-b8f6-d9edc2a805f2` | próprio |
| ElevenLabs (`elevenlabs`) | `app_37d3df89-ceb8-41e2-ba6f-7f40a7a7de88` | catálogo |
| RevenueCat (leitura) (`revenuecat-leitura`) | `app_7b4a2d5c-4edc-4d3c-8fd6-6bcc85fc59d2` | próprio (MCP) |
| App Store (leitura) (`app-store-leitura`) | `app_274676e7-5cd3-4096-b6b7-f08badd1e214` | catálogo |
| Executor (`executor`) | `app_a443178e-4fbb-48ba-bd54-38ddb1d4fa89` | administração |

### Conexões MCP (o que cada agente enxerga)

O "modo de aprovação" no Executor hoje é o **escopo de ferramentas** de cada conexão: `só leitura`, `selecionadas` ou `todas`.
Não há regra de "pedir aprovação a cada chamada" configurada por app.

| Conexão | Id | Apps e escopo |
|---|---|---|
| Funcionários Candeia Tec | `30aeb106-fe31-4737-bd5d-af2a515d8fbc` | Gmail: leitura + rascunho (não envia). Drive: leitura + criar arquivo. Stripe, Kiwify, Meta Ads: **só leitura**. ElevenLabs, Google Sheets, Upload-Post: **todas** |
| OpenBot — Gestor de Anúncios | `34ef49d4-a317-470c-9fe7-db9c7fe1cacd` | Meta Ads, 22 ferramentas selecionadas: ler contas/campanhas/insights, criar campanha, conjunto, anúncio e criativo, subir mídia, duplicar e **ativar** (`ads_activate_entity`). Não tem `update` de verba |
| Upload-Post (somente) | `ed7846e2-447f-4868-992b-b17be947e64e` | Upload-Post: **todas** (publica sem aprovação) |

Meta Ads: conta de anúncios `act_382745975868770`, app "Candeia Tec Executor" `1456034082677762`.

## 3. OpenBot (app de desktop no PC)

Só trabalha com o PC ligado. Configuração em `%APPDATA%\OpenBot` (não versionar). Agentes encontrados (nome e id):

| Agente | Id | Papel |
|---|---|---|
| Diretor Geral - BOSS | `agent-60493246-9ee5-48c2-a050-575506d6ff4e` | Coordena os demais. Desde 09/12 lê o Candeia_Tec (só leitura) e propõe mudanças em `Shared\direcao-geral\propostas-candeia-tec\` |
| Gestor de Anúncios | `agent-6fe2fa88-aee6-4a83-a502-a9530986722b` | Cria campanhas no Meta (único com o MCP do Executor ligado) |
| Diretor Analista | `agent-c32e7166-f125-4fcb-a1e3-f03418bf44e6` | Números, abas Campanhas/Métricas/Metas da planilha |
| Rastreamento | `agent-997b428f-a765-4f52-8094-5d4844ec36c9` | Webhooks Kiwify/Stripe/ManyChat |
| Atendimento Candeia Tec | `agent-132722eb-1fb1-4337-903e-1136b15181bb` | Rascunha respostas |
| E-mail Candeia Tec | `agent-de772d6f-8365-4a49-9553-51e6f6bfe33f` | E-mail |
| Criativos | `agent-f440d43e-400e-4f10-8241-f0ce4170df5e` | Modelos de WhatsApp e e-mail |
| Coletor de Agenda | `agent-9737ed70-5932-4a1f-b2fd-d2ca0a6533b2` | Agenda |
| Minerador de Ofertas | `agent-88468814-8344-445b-9a87-cab5004e0957` | Ofertas |
| Validador de Ofertas | `agent-de3289ed-0cc8-4a84-873e-7ad5368f0c98` | Ofertas |
| Coordenação | `agent-ffd503d0-112c-48f0-888e-99520262cdfc`, `agent-32267185-9e94-44cc-9c24-8858dd8b998a` | Estúdio (duplicado) |
| Produção | `agent-30271b2c-c4e9-4468-bebb-27e2038546c4`, `agent-0bf191cc-687f-41d9-b01a-90bdd0705e01` | Estúdio (duplicado) |
| Arte | `agent-7fc68405-c5e5-4be7-ba7f-175a8667080c`, `agent-5773b702-2015-4f0d-b11c-5f1410efab70` | Estúdio (duplicado) |
| Revisão | `agent-76f57b9f-8fdf-4067-9474-951742b5a52f`, `agent-bde96354-eee1-454b-85ab-36a12cb9a02e` | Estúdio (duplicado) |
| INSTALADOR | `agent-4b9771db-1e61-4078-93a0-26c5928d26af`, `agent-79c93f9a-bcae-4bf2-ac84-ce891d6f4004` | Instalação (duplicado) |

Modo de aprovação:
- **Global: aprova tudo sozinho** (`defaultAutoApprove: true`), e o BOSS tem a mesma regra explícita.
- Agentes que rodam pelo OpenCode: `bash` e `edit` = **pedir**; perguntas ao usuário e leitura de recursos MCP = negado.
- Na prática, o limite real de cada agente está no escopo da conexão do Executor (seção 2), não no OpenBot.

## 4. Outros robôs ligados a esta área

- GitHub Actions `Fetch Windsor Metrics` (`.github/workflows/fetch_metrics.yml`): todo dia 06h, métricas da Tâmara → `data/`.
- Skills de tráfego no Claude do PC (`~/.operacao-ia/`): perfil Meta e relatórios; campanhas criadas sempre **pausadas**.

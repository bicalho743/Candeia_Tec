# Mapa da Candeia Tec: onde mora cada coisa

Comece por aqui, você ou qualquer Claude (nuvem ou PC). Uma linha por área: a **sessão do Claude** que cuida dela, o(s)
**repositório(s)**, os **serviços** e onde está o **"Onde paramos"**. Repositório público: aqui só nomes e ids, nunca
chaves, senhas ou e-mails de clientes.

## Regras

1. **Uma sessão dona por área.** Duas sessões não mexem na mesma coisa ao mesmo tempo. Para passar uma tarefa de uma
   sessão para outra, a primeira escreve o "Onde paramos" e para.
2. **Cada repositório tem um `CLAUDE.md` que começa por "Onde paramos — LER PRIMEIRO"**: o que está em andamento, o que
   depende do Solano, o que não pode ser feito sem perguntar.
3. **Base no PC** (sempre ligado, acesso de qualquer lugar pelo Remote Control do app Claude). Cada sessão abre a **pasta da
   área** em `C:\PROJETOS DIGITAIS\NN-AREA\` (ver abaixo). A nuvem fica para o que precisa rodar com o PC desligado
   (checagens agendadas, builds longos).
4. **Toda segunda (15 min), na sessão 00:** ler o "Onde paramos" de cada área, atualizar este mapa e listar no Hub o que
   depende do Solano (aprovações, chaves, decisões).
5. Chaves e senhas: só nos cofres (Render, Supabase Secrets, EAS, Codemagic, Executor). Nunca no chat nem no git.

## Pastas no PC (uma por sessão)

```
C:\PROJETOS DIGITAIS\
  00-CANDEIA TEC\       Candeia_Tec
  01-MEU STUDIO\        testes-meu-studio  (meu-studio-em-dia ainda em APPS-UTILIDADE: pasta estava em uso)
  02-PLANNER\           planner-app, PlannerOrganizer, LandingPage_Planner, Conteúdo  Redes social, Imagens Aplicativos, _backup
  03-ENXOVAL\           meu-enxoval-em-dia, testes-meu-enxoval-em-dia
  04-AGENDA MEI\        APP_Agenda_MEI
  05-MULTIPLICAMENTE\   MultiplicaMente
  06-MINHA DIARIA\      APP_Minha_Diaria
  07-CASA EM ORDEM\     casa em ordem  (repo Casa_em_Ordem)
  08-TAMARA\            tamara-site, Kit_marca_Tamara_Cavalcante, Design_Tamara, tamara-whatsapp-bot, Tamara_bot
  09-CRM\               Candeia_Tec (clone próprio; usar crm/, hub/, supabase/)
  10-OPENBOT\           Candeia_Tec (clone próprio; usar automacoes/)
  11-MARKETING\         Casa em Ordem, Frei Miguel, Meu studio em dia, Multiplicamente (sem repo; Drive: Meu Drive/Apps/<app>/)
                        "Planner Organiza" ainda em "CONTEÚDO POSTAGENS REDE SOCIAL": pasta estava em uso
  12-FINANCEIRO\        Financeiro_Solano, LIVRO_CAIXA_TAMARA
  13-FREI MIGUEL\       Landingpage_freimiguellucero_jornada, Landingpage_freimiguel_jornada, padre-video-merge-api,
                        Padre Miguel Bot (repo Padre_Miguel_bot), Frei Miguel Bot, Conselhos do padre Miguel,
                        kling-token-api (repo padre-miguel-automation)
```

Pastas fora das áreas (ficaram como estavam, 30/11/2026): `APPS-UTILIDADE` (apps menores: calculadora, carro, contrato,
etanol, fipe, rea, simulador), `BOTS` (lucas-bot, organize-se-bot, Whatspp_engine), `INFRA` (corujalabs, corujalabs-hub,
garimpo, garmin_mcp, ui-ux-pro-max-skill, landingpage-produto, CorujaLabs-AI), `MARKETING-OPS`, `PERSONAGENS`,
`TRÁFEGO PAGO AUTOMATIZADO`, `WHISPER`, `Chaves Privadas`, `CAMPANHAS, DICAS, COPY, TAMARA`.

**Cada repositório dentro da pasta é um `git clone` ligado ao GitHub.** O GitHub é o cofre e a ponte: o PC faz `git pull`
ao começar e `git push` ao terminar; assim nada se perde se o PC quebrar, e uma sessão na nuvem ou no celular vê o mesmo código.
Uma vez no PC: instalar o Git (com o Git Credential Manager) e entrar na conta do GitHub no primeiro `git push`.

Para abrir a pasta pelo celular: app Claude do PC → Configurações → Claude Code → Remote Control → acrescentar a pasta.
Windows: Energia → nunca suspender.

## Sessões

| Nº | Sessão (nome a usar no Claude) | Repositório(s) | Serviços | Onde paramos |
|---|---|---|---|---|
| **00** | **00 - Candeia Tec (central)** | `Candeia_Tec` (este) | GitHub Pages, Hub (Firebase `corujalabs-hub`) | `CLAUDE.md` deste repositório |
| **01** | **01 - Meu Studio em Dia** | `meu-studio-em-dia` | RevenueCat `proj6747ff0c` | `CLAUDE.md` do repo |
| **02** | **02 - Planner Organiza** | `planner-app` (Expo), `PlannerOrganizer` (site + API), `LandingPage_Planner` | Render (site, API, landing), EAS, Codemagic `6af5d102ff5205e80b8d051b`, RevenueCat `proj1aebd2c2`, Firebase `planner-organizer-68a23`, Stripe "Coruja Labs" | `CLAUDE.md` do `planner-app` (e do `PlannerOrganizer`) |
| **03** | **03 - Enxoval em Dia** | `meu-enxoval-em-dia` | RevenueCat `projb5850c0b` | `CLAUDE.md` do repo (tem também `docs/CLAUDE-NO-PC.md`) |
| **04** | **04 - Agenda MEI** | `APP_Agenda_MEI` | RevenueCat `projb47c415e` | `CLAUDE.md` do repo |
| **05** | **05 - MultiplicaMente** | `Multiplicamente` (Capacitor) | Codemagic `6af482847e217e7e1a698645`, RevenueCat `proj19ead3d1` | `CLAUDE.md` do repo |
| **06** | **06 - Minha Diária** | `APP_Minha_Diaria` | RevenueCat `projf8bc1a46` | `CLAUDE.md` do repo |
| **07** | **07 - Casa em Ordem** | `Casa_em_Ordem` | Upload-Post | `CLAUDE.md` do repo |
| **08** | **08 - Tâmara Cavalcante (marca)** | `tamara-site`, `Kit_marca_Tamara_Cavalcante`, `Design_Tamara`, `tamara-whatsapp-bot` | Upload-Post (perfil Tamaracavalcante) | `CLAUDE.md` de cada repo |
| **09** | **09 - CRM e Hub** | `Candeia_Tec` (`crm/`, `hub/`, `supabase/`) | Supabase "Candeia CRM" `zottntimhhsgwsgtvguz`, n8n (Railway), planilha do time, YCloud (WhatsApp) | `crm/LEIA-ME.md` e `crm/PLANO.md` |
| **10** | **10 - OpenBot e automações** | `Candeia_Tec/automacoes/` (a criar) | Executor (app.executor.sh), n8n, Meta Ads `act_382745975868770` | a criar: `automacoes/LEIA-ME.md` |
| **11** | **11 - Marketing e redes** | Drive "Meu Drive/Apps/<app>/" + `marketing/` de cada app | Upload-Post, Kairogen, Canva, Unsplash | `marketing/INDICE.md` de cada app |
| **12** | **12 - Financeiro** | `Financeiro_Solano`, `LIVRO_CAIXA_TAMARA`, `PlannerOrganizer/docs/candeia-tec/` (planilha de serviços e custos) | Stripe, RevenueCat (receita das lojas), banco | `CLAUDE.md` de cada repo |
| **13** | **13 - Frei Miguel** | `Landingpage_freimiguellucero_jornada`, `Padre_Miguel_bot`, `padre-miguel-automation` | — | `CLAUDE.md` de cada repo |

## Sessões que existem hoje e para onde vão

| Sessão atual | Vira |
|---|---|
| "0 - Candeia Tec - administração e agentes autonomos" (PC) | **00** |
| "01 - Meu studio em dia" | **01** |
| "02 - Planner Organiza" (nuvem) | **02** |
| "03 - Enxoval em dia" | **03** |
| "04 - Agenda MEI" | **04** |
| "05 - Multiplicamente" | **05** |
| "06 - Repositório Candeia Tec" | junta na **00** |
| "08 - Casa em ordem" | **07** |
| "09 - CRM Candeia Tec" e "CRM e automação de leads com WhatsApp" | **09** |
| "0 - Executor e open bot" e "Executor da Candeia Tec: testar e conectar contas" | **10** |
| "11- criador de UGC Clara", "Stories faltantes para postagem de 15 dias" (PC), "9 - teste repositórios criar videos Planner" | **11** |

Sessões antigas arquivadas ficam como estão (o histórico continua no GitHub).

## Como abrir uma sessão de qualquer área

Cole na conversa nova (troque o número e o repositório):

No app Claude do PC: **Este computador** → pasta da área (ex.: `C:\PROJETOS DIGITAIS\02-PLANNER`) → cole:

```
Você é a sessão 02 - Planner Organiza. Se faltar algum repositório desta área (ver MAPA.md no Candeia_Tec), clone do
GitHub bicalho743. Faça git pull em cada um, leia o CLAUDE.md começando por "Onde paramos — LER PRIMEIRO" e me diga
em 5 linhas o que está pendente e o que depende de mim. Ao terminar qualquer trabalho: commit, push e atualize o "Onde paramos".
```

Depois renomeie a conversa com o número e o nome da sessão.

## Pendências gerais (atualizar toda segunda)

- **02 Planner:** iPhone 1.0.24 + 3 assinaturas esperando a Apple terminar a revisão da 1.0.23 (a sessão 02 envia sozinha);
  decisão AbacatePay × Stripe; stories "uma tela por story" travados no Executor (sessão 11).
- **09 CRM:** salvar `PLANNER_FUNIL_CHAVE` nos Secrets do Supabase (Candeia CRM) para o Funil do Planner no Hub.
- **10 OpenBot:** definir o modo de aprovação do Executor por app (Upload-Post sem aprovação para os stories?).

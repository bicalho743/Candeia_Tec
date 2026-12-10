# Operação da Candeia Tec

Na cópia de trabalho do repositório, rode `python -B tools/preview_operacao.py`. A prévia usa as fontes locais do OpenBot. Abra `http://127.0.0.1:8765/` no computador que iniciou o processo. Se necessário, informe `--shared CAMINHO` ou `--port PORTA`. Use `--resumo` para conferir contagens e disponibilidade sem iniciar o servidor.

## Cobertura da prévia

- No topo de Hoje, lacunas e falhas do Upload-Post aparecem junto das decisões em aberto da Direção. A lista de decisões preserva a ordem da fonte; o painel destaca os três primeiros itens e permite abrir os demais.
- Atalhos de uso diário para Upload-Post, Meta Ads, Planilha do time e CRM. O catálogo existente de ferramentas do Hub continua acessível em Administração.
- Upload-Post para perfis, redes, agenda e até 60 envios recentes por perfil. O resumo de hoje agrupa por perfil e conta post e Story separadamente.
- Saídas MP4 das pastas `videos-prontos` dos projetos do Estúdio e versões da Clara. A biblioteca lista arquivos de saída. A aprovação editorial e a correspondência entre uma versão e seus agendamentos ainda não chegam ao painel.
- Métricas por publicação do arquivo diário mais recente do Analista. Alcance e visualizações são colunas distintas.
- Gastos da Meta e vendas agregadas das últimas fontes do relatório diário. A data do relatório aparece no painel. Status em tempo real e rascunhos ficam no Gerenciador de Anúncios.
- Catálogo de lojas do próprio repositório e atalhos para as cinco abas operacionais da Planilha do time. As métricas de instalação, ativação, retenção e assinatura dos apps ainda requerem as fontes de cada produto.

O servidor só responde no endereço local e fornece os arquivos explicitamente selecionados pela biblioteca. **Baixar leitura** salva um JSON de uso interno. No Hub publicado, **Importar leitura** abre esse JSON na memória da aba, sem transferi-lo ao site. Os MP4 continuam disponíveis na prévia local.

Nenhuma chave, MP4 ou leitura foi incluída no Git. A consulta automática no Hub publicado ainda requer uma função autenticada ou serviço equivalente, seguindo o padrão Firebase/Supabase do CRM e com acesso autorizado às fontes privadas.

## Dentro do Hub (desde 10/12/2026)

- As telas abrem **dentro do Hub**, num quadro, pelo menu do Hub: `hub/#operacao` (Alertas), `#agenda`, `#videos`, `#metricas`,
  `#conexoes`, `#gasto-meta`, `#pastas` e `#planilha`. O Hub carrega `operacao/?embutido=1#<tela>`, e o menu próprio daqui fica escondido.
- Um endereço antigo (`hub/operacao/#fontes`) leva para o novo (`hub/#planilha`). Só a prévia local (localhost) abre a página sozinha.
- **Planilha do time** mostra a última data de cada aba com um semáforo e o espaço do Google. Os dados vêm da parte `planilha` da leitura,
  enviada pelo OpenBot (`Shared/candeia-tec/ferramentas/planilha_saude.js`). Leitura com mais de 1 dia aparece em cinza.

# Prospecção pelo Google Maps (piloto de 30/11/2026)

- Usa só o coletor "Rastro" do projeto aberto [Garimpo](https://github.com/matheusmongarde/garimpo) (MIT), clonado em `C:\PROJETOS DIGITAIS\INFRA\garimpo`. Nada do resto do Garimpo é usado: nenhuma mensagem é enviada.
- `buscar-maps.mts`: lista de buscas (termo + cidade + produto) e grava `resultado.json`. Rodar de dentro de `garimpo/servicos/rastro`:
  `GOOGLE_MAPS_HEADLESS=1 ./node_modules/.bin/tsx <caminho>/buscar-maps.mts`
- Limite do Rastro: 20 resultados por busca, pausas entre buscas. Se o Google pedir captcha, parar.
- Importação no CRM: função `importar_prospect(telefone, nome, produto, campanha, observações)` (migração `20261130_crm_prospects.sql`). Entra com a tag `prospect` + produto, origem `prospeccao:google_maps`, UTM `utm_source=google_maps&utm_medium=prospeccao&utm_campaign=piloto_bh_<produto>`. Telefone que já existe no CRM não é alterado.
- No Hub: CRM → Leads → filtro "Prospects (prospecção)". Ao gerar qualquer evento (respondeu, cadastrou, comprou), o contato sai de Prospects e vira Lead.
- Piloto 30/11: 35 personal organizers (BH, Nova Lima, Contagem) e 62 studios de beleza (BH). Nenhum contato feito.

// Leitura SÓ LEITURA da Meta para a tela Hub → Campanhas: todas as contas que o Executor enxerga.
// Passe o texto inteiro como `code` na ferramenta `execute` do Executor. Devolve { resumo, dados }.
// `dados` vai inteiro para o CRM: select public.meta_gravar('<dados em JSON>'::jsonb)
// Campanhas vêm só do estado "live": rascunho não entra. Se uma conta falhar, ela fica em resumo.erros e não é gravada.
const DIAS = 10; // janela do gasto por dia (a Meta corrige os últimos dias)
const A = "acc_6c370350-6067-44f2-bbf9-1f1887362e07", C = "Kq7Rm2Xa9LpT4bWc8NzY", M = tools["meta-ads"];
const dia = (menos) => new Date(Date.now() - 3 * 3600e3 - menos * 864e5).toISOString().slice(0, 10);
const de = dia(DIAS - 1), ate = dia(0);
const v = (x) => { const n = parseFloat(x?.value ?? x); return isFinite(n) ? n : null; };
const corpo = (e) => { const s = e.structuredContent ?? e; if (e.isError) throw new Error(JSON.stringify(e.content || s).slice(0, 200)); return s; };
const lista = (x) => (typeof x === "string" ? JSON.parse(x) : x || []);
// O id do Instagram vem como número de 17 dígitos: vira texto antes do JSON.parse para não ser arredondado.
const igs = (x) => JSON.parse((typeof x === "string" ? x : JSON.stringify(x || [])).replace(/"id":\s*(\d+)/g, '"id":"$1"'));
const cent = (n) => +n.toFixed(2);
async function ler(conta, extra) {
  const l = []; let cursor;
  for (;;) {
    const input = { client_conversation_id: C, ad_account_id: conta, reporting_purpose: ["metric_lookup"], include_additional_context: false,
      scheduled_task_run: true, limit: 200, ...extra };
    if (cursor) input.cursor = cursor;
    const s = corpo(await M.ads_get_ad_entities({ accountId: A, input }));
    l.push(...lista(s.ad_entities));
    cursor = s.pagination?.next_cursor;
    if (!cursor) return l;
  }
}
const contas = corpo(await M.ads_get_ad_accounts({ accountId: A, input: { client_conversation_id: C } })).ad_accounts;
const paginas = new Map(lista(corpo(await M.ads_get_user_pages({ accountId: A, input: { client_conversation_id: C, limit: 100 } })).pages).map((p) => [String(p.page_id), p.page_name]));
const instagrans = new Map([["17841439843211651", "comecarcomoorganizer"]]); // perfil parceiro: não vem na lista das contas
const dados = { contas: [], campanhas: [], dias: [] }, erros = [], porConta = [];
for (const c of contas) {
  const id = c.ad_account_id;
  const nome = c.ad_account_name && c.ad_account_name !== id ? c.ad_account_name : (c.business_name ? `${c.business_name} (${id})` : id);
  if (!c.is_queryable) { erros.push(`${nome}: a Meta não liberou a leitura`); continue; }
  try {
    const [camp, conj, ads, dd, tt] = await Promise.all([
      ler(id, { level: "campaign", date_preset: "maximum", fields: ["id", "name", "status", "delivery", "objective", "created_time", "start_time", "stop_time", "daily_budget", "lifetime_budget", "spend_cap", "amount_spent", "results"] }),
      ler(id, { level: "adset", date_preset: "maximum", fields: ["id", "campaign_id", "delivery", "daily_budget", "lifetime_budget"] }),
      ler(id, { level: "ad", date_preset: "maximum", fields: ["id", "campaign_id", "creative_id"] }),
      ler(id, { level: "campaign", fields: ["name", "amount_spent", "impressions", "clicks"], time_range: JSON.stringify({ since: de, until: ate }), time_increment: "1" }),
      ler(id, { level: "campaign", fields: ["name", "amount_spent"], time_range: JSON.stringify({ since: de, until: ate }) }),
    ]);
    // Página e Instagram de cada anúncio
    const criativos = new Map(), ids = [...new Set(ads.map((a) => a.creative_id).filter(Boolean))];
    if (ids.length) {
      for (const g of igs(corpo(await M.ads_get_ig_accounts({ accountId: A, input: { client_conversation_id: C, ad_account_id: id } })).ig_accounts)) instagrans.set(String(g.id), g.username);
      for (let i = 0; i < ids.length; i += 10) {
        const s = corpo(await M.ads_get_creatives({ accountId: A, input: { client_conversation_id: C, ad_account_id: id, creative_ids: ids.slice(i, i + 10), fields: ["id", "page_id", "instagram_user_id"] } }));
        for (const x of lista(s.creatives ?? s.ad_creatives ?? s.data)) criativos.set(String(x.id), x);
      }
    }
    const junta = (campId, f) => [...new Set(ads.filter((a) => a.campaign_id === campId).map((a) => f(criativos.get(String(a.creative_id)) || {})).filter(Boolean))].join(", ") || null;
    const campanhas = camp.map((x) => {
      // Verba no conjunto: soma dos conjuntos no ar, agendados ou em preparação
      const vivos = conj.filter((s) => s.campaign_id === x.id && ["active", "pending"].includes(s.delivery?.status));
      const verba = (campo) => v(x[campo]) ?? (cent(vivos.reduce((s, a) => s + (v(a[campo]) || 0), 0)) || null);
      return {
        id: x.id, conta: id, nome: x.name.replace(/\s+/g, " ").trim(), status: x.status, veiculacao: x.delivery?.status ?? null, motivo: (x.delivery?.substatuses || []).join(",") || null,
        objetivo: x.objective ?? null, diario: verba("daily_budget"), total: verba("lifetime_budget"), limite: v(x.spend_cap),
        gasto: v(x.amount_spent), criada: x.created_time ?? null, inicio: /^(1969|1970)/.test(x.start_time || "19700") ? null : x.start_time, fim: x.stop_time ?? null,
        res_tipo: x.results?.indicator ?? null, res: v(x.results?.values?.[0]),
        pagina: junta(x.id, (k) => paginas.get(String(k.page_id))), instagram: junta(x.id, (k) => instagrans.get(String(k.instagram_user_id)) && "@" + instagrans.get(String(k.instagram_user_id))),
      };
    });
    const dias = dd.filter((x) => v(x.amount_spent) > 0).map((x) => [x.id, x.date_start, v(x.amount_spent), +x.impressions || 0, +x.clicks || 0]);
    const somaDias = cent(dias.reduce((s, x) => s + x[2], 0)), totalMeta = cent(tt.reduce((s, x) => s + (v(x.amount_spent) || 0), 0));
    if (Math.abs(somaDias - totalMeta) > 0.05) throw new Error(`soma por dia ${somaDias} diferente do total ${totalMeta}`);
    dados.contas.push({ id, nome, de, ate });
    dados.campanhas.push(...campanhas);
    dados.dias.push(...dias);
    porConta.push({ conta: nome, gasto_na_janela: totalMeta, campanhas: campanhas.length, veiculando: campanhas.filter((x) => x.veiculacao === "active").map((x) => x.nome) });
  } catch (e) { erros.push(`${nome}: ${String(e).slice(0, 200)}`); }
}
return { resumo: { de, ate, contas_lidas: dados.contas.length, erros, por_conta: porConta }, dados };

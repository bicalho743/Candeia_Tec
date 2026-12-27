// Função "hub-faturamento" do Candeia CRM: faturamento por produto para o Hub → Dinheiro → Faturamento.
//
// GET  (login do Hub): devolve só totais por produto, da função faturamento_produtos. ?de=AAAA-MM-DD&ate=AAAA-MM-DD
//      Se a leitura dos apps tiver mais de 1 hora (ou com &atualizar=1, mais de 5 min), relê a RevenueCat antes.
//      Com &painel=1 (Painel Financeiro) junta o gasto por mês e serviço, da função painel_gastos.
// POST (pg_cron, de hora em hora): só relê a RevenueCat e responde "ok". Não devolve número nenhum, por isso não pede login;
//      a trava de tempo impede que chamadas repetidas gastem o limite da RevenueCat (25 por minuto).
//
// Kiwify: nada a fazer aqui. As vendas já chegam em eventos pelo fluxo "CRM — Kiwify" do n8n.
// RevenueCat: chave de leitura REVENUECAT_API_KEY nos Secrets do CRM (a mesma da função hub-funil-apps).
// Deploy com verify_jwt = false: o login é conferido em auth.ts (token do Firebase).

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { cors, exigirAdmin, json } from "./auth.ts";
import { APPS, lerApp } from "./revenuecat.ts";

const CACHE = "faturamento_apps";
const HORA = 60 * 60 * 1000, MINIMO = 5 * 60 * 1000;
const INICIO_APPS = "2026-11-01";
const DATA = /^\d{4}-\d{2}-\d{2}$/;

type Situacao = { tentativa_em?: string; apps?: Record<string, { lido_em?: string; erro?: string | null; assinaturas?: number; testes?: number; por_mes?: number }> };

async function atualizarApps(sb: SupabaseClient, chave: string, antes: Situacao): Promise<Situacao> {
  // Marca a tentativa antes de ler: duas telas abertas juntas não leem em dobro.
  const agora = new Date();
  const sit: Situacao = { tentativa_em: agora.toISOString(), apps: { ...(antes.apps || {}) } };
  await sb.from("cache_externo").upsert({ chave: CACHE, dados: sit, atualizado_em: sit.tentativa_em });
  const ate = agora.toISOString().slice(0, 10);
  // Relê 120 dias: reembolso atrasado e correção da loja entram sozinhos.
  const corte = new Date(agora.getTime() - 120 * 24 * HORA).toISOString().slice(0, 10);
  const de = corte > INICIO_APPS ? corte : INICIO_APPS;
  for (const app of APPS) {
    try {
      const { linhas, resumo } = await lerApp(app.projeto, chave, de, ate);
      const { error } = await sb.rpc("faturamento_gravar_app", { p_produto: app.produto, p_de: de, p_linhas: linhas });
      if (error) throw new Error("não foi possível gravar: " + error.message);
      sit.apps![app.produto] = { ...resumo, lido_em: new Date().toISOString(), erro: null };
    } catch (e) {
      // Um app com erro não apaga o que já estava lido nem impede os outros.
      console.error("hub-faturamento", app.produto, String(e));
      sit.apps![app.produto] = { ...(sit.apps![app.produto] || {}), erro: e instanceof Error ? e.message : "falha na leitura" };
    }
  }
  await sb.from("cache_externo").upsert({ chave: CACHE, dados: sit, atualizado_em: new Date().toISOString() });
  return sit;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET" && req.method !== "POST") return json({ erro: "método não permitido" }, 405, origin);

  const q = new URL(req.url).searchParams;
  let de = "", ate = "";
  if (req.method === "GET") {
    const admin = await exigirAdmin(req);
    if (admin instanceof Response) return admin;
    de = q.get("de") || ""; ate = q.get("ate") || "";
    if (!DATA.test(de) || !DATA.test(ate) || isNaN(Date.parse(de)) || isNaN(Date.parse(ate)) || de > ate) return json({ erro: "período inválido" }, 400, origin);
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: cache } = await sb.from("cache_externo").select("dados").eq("chave", CACHE).maybeSingle();
  let sit: Situacao = (cache?.dados as Situacao) || {};
  const chave = Deno.env.get("REVENUECAT_API_KEY");
  const idade = Date.now() - (Date.parse(sit.tentativa_em || "") || 0);
  const prazo = req.method === "GET" && q.get("atualizar") === "1" ? MINIMO : HORA - MINIMO;
  if (chave && idade > prazo) sit = await atualizarApps(sb, chave, sit);
  if (req.method === "POST") return json({ ok: true }, 200, origin);

  const { data, error } = await sb.rpc("faturamento_produtos", { p_de: de, p_ate: ate });
  if (error) {
    console.error("hub-faturamento", error);
    return json({ erro: "falha ao ler o CRM" }, 500, origin);
  }
  // Painel Financeiro: o gasto de cada mês por serviço, só da categoria da Candeia no Financeiro.
  let painel = {};
  if (q.get("painel") === "1") {
    const g = await sb.rpc("painel_gastos");
    if (g.error) {
      console.error("hub-faturamento painel", g.error);
      return json({ erro: "falha ao ler os gastos" }, 500, origin);
    }
    painel = g.data;
  }
  return json({ ...data, ...painel, apps: APPS.map((a) => ({ produto: a.produto, ...(sit.apps?.[a.produto] || {}) })), chave_ok: !!chave, gerado_em: new Date().toISOString() }, 200, origin);
});

// Função "hub-campanhas" do Candeia CRM: resultado por campanha e por variante para o Hub.
// Junta o gasto (tabela gastos_campanha, vinda do Meta Ads) com os eventos do CRM que
// chegaram com utm_campaign / utm_content e com a lista de todas as campanhas da conta
// (tabela campanhas_meta), inclusive as sem gasto e com o produto de cada uma (função campanhas_todas_produto).
// "resumo": totais e ritmo por dia de todas as vendas, cadastros e gasto (função vendas_resumo).
// Deploy com verify_jwt = false: o login é conferido em auth.ts (token do Firebase).

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { cors, exigirAdmin, json } from "./auth.ts";

const DIAS_OK = new Set([7, 14, 30, 60, 90]);

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET") return json({ erro: "método não permitido" }, 405, origin);

  const admin = await exigirAdmin(req);
  if (admin instanceof Response) return admin;

  const dias = Number(new URL(req.url).searchParams.get("dias") || 30);
  if (!DIAS_OK.has(dias)) return json({ erro: "período inválido" }, 400, origin);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const [linhas, ultimo, leitura, lista, resumo, detalhes] = await Promise.all([
    sb.rpc("campanhas_todas_produto", { p_dias: dias }),
    sb.from("gastos_campanha").select("dia,atualizado_em").filter("campanha_id", "match", "^[0-9]+$").gt("gasto", 0).order("dia", { ascending: false }).limit(1).maybeSingle(),
    sb.from("gastos_campanha").select("atualizado_em").filter("campanha_id", "match", "^[0-9]+$").order("atualizado_em", { ascending: false }).limit(1).maybeSingle(),
    sb.from("campanhas_meta").select("atualizado_em").order("atualizado_em", { ascending: false }).limit(1).maybeSingle(),
    sb.rpc("vendas_resumo", { p_dias: dias }),
    sb.from("campanhas_meta").select("campanha_id,conta_id,conta_nome,pagina,instagram,perfil_chrome,limite_gasto,resultado_tipo,resultado_total"),
  ]);
  if (resumo.error) console.error("hub-campanhas resumo", resumo.error);
  if (detalhes.error) console.error("hub-campanhas detalhes", detalhes.error);
  if (linhas.error) {
    console.error("hub-campanhas", linhas.error);
    return json({ erro: "falha ao ler o CRM" }, 500, origin);
  }
  return json({
    dias,
    gerado_em: new Date().toISOString(),
    gasto_ate: ultimo.data?.dia || null,
    lido_em: leitura.data?.atualizado_em || null,
    lista_em: lista.data?.atualizado_em || null,
    linhas: linhas.data,
    resumo: resumo.data || null,
    detalhes: detalhes.data || [],
  }, 200, origin);
});

// Função "relatorio-leads" do Candeia CRM: contagem dos leads de UM dia por app, país e idioma, para o
// relatório impresso do PC (Shared/candeia-tec/ferramentas/relatorio_impresso.py). SÓ LEITURA.
// Devolve só números: nenhum nome, e-mail ou telefone sai daqui.
// Acesso: GET com "Authorization: Bearer <HUB_OPERACAO_WRITER_KEY>" (a mesma chave da rotina do PC que já
// envia a agenda ao hub-operacao; fica no cofre do OpenBot e nos Secrets do CRM).
// "Lead do dia" = pessoa com evento de entrada (cadastro no app, formulário, comentário, compra) naquele dia,
// no horário de Brasília. País e idioma vêm de eventos.dados (hoje só o Enxoval informa, pela crm-cadastros v2).
// Parâmetro opcional ?dia=AAAA-MM-DD (padrão: ontem em Brasília).
// Deploy com verify_jwt = false: a chave é conferida aqui.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const BRT_MS = 3 * 3600_000;
const APP: Record<string, string> = {
  app_enxoval: "Enxoval", app_studio: "Meu Studio", app_planner: "Planner", brevo: "Formulário do site",
  "upload-post": "Comentário no Instagram", kiwify: "Frei Miguel (Kiwify)",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

async function chaveOk(req: Request) {
  const key = Deno.env.get("HUB_OPERACAO_WRITER_KEY");
  const dada = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!key || !dada) return false;
  const h = async (v: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  const [a, b] = await Promise.all([h(key), h(dada)]);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "GET") return json({ erro: "método não permitido" }, 405);
  if (!await chaveOk(req)) return json({ erro: "não autorizado" }, 401);
  const url = new URL(req.url);
  const ontem = new Date(Date.now() - BRT_MS - 86400_000).toISOString().slice(0, 10);
  const dia = url.searchParams.get("dia") || ontem;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return json({ erro: "dia inválido" }, 400);
  const ini = new Date(Date.parse(dia + "T00:00:00Z") + BRT_MS);
  const fim = new Date(ini.getTime() + 86400_000);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await sb.from("eventos").select("contato_id,fonte,marca_id,dados,ocorreu_em")
    .gte("ocorreu_em", ini.toISOString()).lt("ocorreu_em", fim.toISOString()).order("ocorreu_em", { ascending: true }).limit(20000);
  if (error) return json({ erro: "eventos: " + error.message }, 502);

  // Uma pessoa conta uma vez por app (o primeiro evento do dia naquele app).
  const visto = new Set<string>();
  const apps = new Map<string, { app: string; total: number; eua: number; ingles: number; por_pais_idioma: Record<string, number> }>();
  for (const e of data || []) {
    if (!e.contato_id) continue;
    const app = e.marca_id === "frei" ? "Frei Miguel (Kiwify)" : (APP[e.fonte] || e.fonte || "outro");
    const k = app + "|" + e.contato_id;
    if (visto.has(k)) continue;
    visto.add(k);
    const pais = String(e.dados?.pais || "").toUpperCase() || null;
    const idioma = String(e.dados?.idioma || "").toLowerCase().slice(0, 2) || null;
    const a = apps.get(app) || { app, total: 0, eua: 0, ingles: 0, por_pais_idioma: {} };
    a.total++;
    if (pais === "US") a.eua++;
    if (idioma === "en") a.ingles++;
    const chave = `${pais || "?"} · ${idioma || "?"}`;
    a.por_pais_idioma[chave] = (a.por_pais_idioma[chave] || 0) + 1;
    apps.set(app, a);
  }
  // Os apps de cadastro aparecem sempre, mesmo com zero.
  for (const app of ["Enxoval", "Meu Studio", "Planner", "Frei Miguel (Kiwify)"]) {
    if (!apps.has(app)) apps.set(app, { app, total: 0, eua: 0, ingles: 0, por_pais_idioma: {} });
  }
  const lista = [...apps.values()].sort((x, y) => y.total - x.total || x.app.localeCompare(y.app));
  return json({
    versao: 1, dia, gerado_em: new Date().toISOString(), apps: lista,
    total: lista.reduce((s, a) => s + a.total, 0), eua: lista.reduce((s, a) => s + a.eua, 0), ingles: lista.reduce((s, a) => s + a.ingles, 0),
    nota: "País e idioma: só o Enxoval informa hoje. \"?\" = não informado.",
  });
});

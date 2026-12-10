// Função "crm-cadastros" do Candeia CRM: traz para o CRM (Hub → Leads) quem cria conta nos apps.
// Roda a cada 15 min (pg_cron, migração 20261207_crm_cadastros.sql). Não devolve dado pessoal: só contagens.
// Por isso pode ser chamada sem login; uma trava em cache_externo impede rodar mais de uma vez a cada 10 min.
//
// - Planner Organiza: GET plannerorganiza-api.onrender.com/admin/cadastros (só leitura), cabeçalho X-Funil-Chave
//   = segredo PLANNER_FUNIL_CHAVE (o mesmo da função hub-funil). O CRM não acessa o banco do Planner.
// - Meu Enxoval em Dia e Meu Studio em Dia (Supabase próprios): só se o Solano salvar nos Secrets do CRM
//   ENXOVAL_SERVICE_ROLE_KEY e STUDIO_SERVICE_ROLE_KEY. Sem eles, o app é pulado e aparece em "faltando".
// Enxoval: a origem do questionário, o país e o idioma vão em dados (origem_app, pais, idioma); Hub → Leads mostra.
// Cada conta vira um evento "trial_iniciado" com pedido_id "<app>:<id>", então repetir não duplica.
// Nada aqui manda mensagem para ninguém.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PLANNER_URL = "https://plannerorganiza-api.onrender.com/admin/cadastros";
const ENXOVAL_URL = "https://rppwcoofmfsxcyfqpctl.supabase.co";
const STUDIO_URL = "https://tfcuhpwgwogiwgoemeqc.supabase.co";
const TRAVA_MS = 10 * 60 * 1000;
// Contas de teste do dono e das lojas não entram.
const TESTE = /^(solanobicalho(\+[^@]*)?@gmail\.com|candeiatec\.app(\+[^@]*)?@gmail\.com|review@.*|.*@example\.com)$/i;

type Cadastro = {
  app: string; produto: string; id: string; nome?: string | null; email?: string | null; telefone?: string | null;
  whatsapp?: boolean; criada_em?: string | null; utm?: Record<string, unknown> | null; dados?: Record<string, unknown>;
};

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });

function fone(t: unknown): string | null {
  let d = String(t ?? "").replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? "55" + d : null;
}

async function planner(dias: number): Promise<Cadastro[]> {
  const chave = Deno.env.get("PLANNER_FUNIL_CHAVE");
  if (!chave) throw new Error("sem PLANNER_FUNIL_CHAVE");
  const r = await fetch(`${PLANNER_URL}?dias=${dias}`, {
    headers: { "X-Funil-Chave": chave, "Accept": "application/json" }, signal: AbortSignal.timeout(70_000),
  });
  if (!r.ok) throw new Error(`Planner respondeu ${r.status}`);
  const j = await r.json();
  return (j.cadastros || []).map((c: Record<string, any>) => ({
    app: "planner", produto: "Planner Organiza", id: c.id, nome: c.nome, email: c.email, telefone: c.telefone,
    whatsapp: !!c.whatsapp_ok, criada_em: c.criada_em, utm: c.utm,
    dados: { canal: c.canal, plano: c.plano, whatsapp_ok: !!c.whatsapp_ok },
  }));
}

function outro(url: string, chave: string) {
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function emailsAuth(sb: ReturnType<typeof outro>, desde: number): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("auth: " + error.message);
    for (const u of data.users) if (u.email && Date.parse(u.created_at) >= desde) m.set(u.id, u.email.toLowerCase());
    if (data.users.length < 200) break;
  }
  return m;
}

async function enxoval(dias: number): Promise<Cadastro[] | null> {
  const chave = Deno.env.get("ENXOVAL_SERVICE_ROLE_KEY");
  if (!chave) return null;
  const sb = outro(ENXOVAL_URL, chave);
  const desde = Date.now() - dias * 86400_000;
  const { data, error } = await sb.from("profiles").select("id,name,email,locale,onboarding,created_at")
    .gte("created_at", new Date(desde).toISOString()).limit(5000);
  if (error) throw new Error("Enxoval: " + error.message);
  return (data || []).map((p: Record<string, any>) => ({
    app: "enxoval", produto: "Meu Enxoval em Dia", id: p.id, nome: p.name, email: p.email, criada_em: p.created_at,
    // Resposta do questionário "Como você chegou até aqui?" (o app não tem UTM), país e idioma do app.
    dados: { origem_app: p.onboarding?.source ?? null, pais: p.onboarding?.country ?? null, idioma: p.locale ?? null },
  }));
}

async function studio(dias: number): Promise<Cadastro[] | null> {
  const chave = Deno.env.get("STUDIO_SERVICE_ROLE_KEY");
  if (!chave) return null;
  const sb = outro(STUDIO_URL, chave);
  const desde = Date.now() - dias * 86400_000;
  const { data, error } = await sb.from("profiles").select("id,name,settings,created_at")
    .gte("created_at", new Date(desde).toISOString()).limit(5000);
  if (error) throw new Error("Studio: " + error.message);
  const emails = await emailsAuth(sb, desde);
  return (data || []).map((p: Record<string, any>) => ({
    app: "studio", produto: "Meu Studio em Dia", id: p.id, nome: p.name, email: emails.get(p.id) || null,
    telefone: fone(p.settings?.booking?.page?.whatsapp), criada_em: p.created_at,
  }));
}

Deno.serve(async () => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: trava } = await sb.from("cache_externo").select("dados,atualizado_em").eq("chave", "crm_cadastros").maybeSingle();
  if (trava && Date.now() - new Date(trava.atualizado_em).getTime() < TRAVA_MS) return json({ pulado: "rodou há menos de 10 min" });
  // A primeira vez de cada app busca 60 dias; depois, só os últimos 3.
  const feitos: Record<string, boolean> = (trava?.dados as any)?.feitos || {};
  await sb.from("cache_externo").upsert({ chave: "crm_cadastros", dados: trava?.dados || {}, atualizado_em: new Date().toISOString() });

  const resumo: Record<string, unknown> = {};
  const faltando: string[] = [];
  const fontes: [string, (d: number) => Promise<Cadastro[] | null>][] = [["planner", planner], ["enxoval", enxoval], ["studio", studio]];
  for (const [app, buscar] of fontes) {
    try {
      const lista = await buscar(feitos[app] ? 3 : 60);
      if (lista === null) { faltando.push(app); continue; }
      let novos = 0, ignorados = 0;
      for (const c of lista) {
        const email = (c.email || "").trim().toLowerCase() || null;
        const tel = fone(c.telefone);
        if ((!email && !tel) || (email && TESTE.test(email))) { ignorados++; continue; }
        const { data, error } = await sb.rpc("registrar_evento", {
          p_tipo: "trial_iniciado", p_fonte: `app_${c.app}`, p_telefone: tel, p_email: email, p_nome: c.nome || null,
          p_marca: "candeia", p_pedido_id: `${c.app}:${c.id}`, p_produto_nome: c.produto,
          p_ocorreu_em: c.criada_em || null, p_dados: { app: c.app, ...(c.dados || {}) }, p_utm: c.utm || null,
          p_whatsapp_optin: c.whatsapp ? true : null,
        });
        if (error) throw new Error(error.message);
        if (data && !(data as any).duplicado) novos++;
      }
      feitos[app] = true;
      resumo[app] = { recebidos: lista.length, novos, ignorados };
    } catch (e) {
      console.error("crm-cadastros", app, String(e));
      resumo[app] = { erro: String(e).slice(0, 200) };
    }
  }
  const dados = { feitos, resumo, faltando, em: new Date().toISOString() };
  await sb.from("cache_externo").upsert({ chave: "crm_cadastros", dados, atualizado_em: new Date().toISOString() });
  return json(dados);
});

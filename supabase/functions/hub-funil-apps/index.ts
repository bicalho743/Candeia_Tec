// Função "hub-funil-apps" do Candeia CRM: funil do Meu Enxoval em Dia, do Meu Studio em Dia e do Frei Miguel
// para o Hub (Hub → CRM e funil → abas "Funil do Enxoval", "Funil do Meu Studio" e "Funil do Frei Miguel").
// Frei Miguel não tem banco próprio: é infoproduto da Kiwify, e o funil sai dos eventos do próprio CRM
// (marca "frei", gravados pelo fluxo "CRM — Kiwify" do n8n).
// Cada app tem o próprio Supabase. Esta função lê esses bancos só para CONTAR, com a chave de serviço
// guardada nos Secrets do CRM (ENXOVAL_SERVICE_ROLE_KEY, STUDIO_SERVICE_ROLE_KEY: as mesmas da crm-cadastros).
// O Premium do Enxoval vem da RevenueCat (REVENUECAT_API_KEY, chave v2 só de leitura): o app não grava a compra no banco.
// Devolve só totais (etapas, por origem, por dia): nenhum nome, e-mail ou telefone sai daqui.
// Contas de teste do dono e das lojas não entram. Resposta guardada 10 min em cache_externo.
// Deploy com verify_jwt = false: o login é conferido em auth.ts (token do Firebase).

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { cors, exigirAdmin, json } from "./auth.ts";

const DIAS_OK = new Set([7, 14, 30, 60]);
const CACHE_MS = 10 * 60 * 1000;
const TESTE = /^(solanobicalho(\+[^@]*)?@gmail\.com|candeiatec\.app(\+[^@]*)?@gmail\.com|corujalabs\.dev(\+[^@]*)?@gmail\.com|review@.*|.*@example\.com)$/i;
const DIA_MS = 86400_000;
const BRT_MS = 3 * 3600_000;
const diaBRT = (iso: string) => new Date(Date.parse(iso) - BRT_MS).toISOString().slice(0, 10);

type Etapa = { chave: string; rotulo: string };
type Conta = { id: string; criada: string; origem: string; extra: string; feitas: Set<string> };
type Leitura = {
  etapas: Etapa[]; contas: Conta[]; notas: string[];
  nome_origem: string; nome_extra: string;
  // Etapa antes da conta (ex.: questionário respondido sem login): contagem por origem e por dia.
  topo?: { chave: string; total: number; por_origem: Record<string, number>; por_dia: Record<string, number> };
};

const APPS: Record<string, { url: string | null; segredo: string | null; nome: string; ler: (sb: SupabaseClient, desde: Date) => Promise<Leitura> }> = {
  enxoval: { url: "https://rppwcoofmfsxcyfqpctl.supabase.co", segredo: "ENXOVAL_SERVICE_ROLE_KEY", nome: "Meu Enxoval em Dia", ler: lerEnxoval },
  studio: { url: "https://tfcuhpwgwogiwgoemeqc.supabase.co", segredo: "STUDIO_SERVICE_ROLE_KEY", nome: "Meu Studio em Dia", ler: lerStudio },
  frei: { url: null, segredo: null, nome: "Frei Miguel", ler: lerFrei },
};

/** user_ids (entre `ids`) que têm ao menos uma linha na tabela, com filtros opcionais. */
async function quemTem(sb: SupabaseClient, tabela: string, ids: string[], filtro?: (q: any) => any, col = "user_id") {
  const tem = new Set<string>();
  for (let i = 0; i < ids.length; i += 80) {
    const parte = ids.slice(i, i + 80).filter((id) => !tem.has(id));
    if (!parte.length) continue;
    let q = sb.from(tabela).select(col).in(col, parte).limit(20000);
    if (filtro) q = filtro(q);
    const { data, error } = await q;
    if (error) throw new Error(`${tabela}: ${error.message}`);
    for (const r of data || []) tem.add(String((r as Record<string, unknown>)[col]));
  }
  return tem;
}

async function usuariosAuth(sb: SupabaseClient, desde: Date) {
  const m = new Map<string, { email: string; provider: string }>();
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("auth: " + error.message);
    for (const u of data.users) {
      if (Date.parse(u.created_at) < desde.getTime()) continue;
      m.set(u.id, { email: (u.email || "").toLowerCase(), provider: String(u.app_metadata?.provider || "email") });
    }
    if (data.users.length < 200) break;
  }
  return m;
}

// Assinaturas pela RevenueCat (API v2, chave só de leitura REVENUECAT_API_KEY nos Secrets do CRM).
// O id do cliente na RevenueCat é o id da conta no app. Devolve os ids com assinatura que dá acesso hoje,
// ou null se a chave não estiver salva.
async function assinantesRC(projeto: string, ids: string[]): Promise<Set<string> | null> {
  const chave = Deno.env.get("REVENUECAT_API_KEY");
  if (!chave) return null;
  const tem = new Set<string>();
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(ids.slice(i, i + 8).map(async (id) => {
      const r = await fetch(`https://api.revenuecat.com/v2/projects/${projeto}/customers/${encodeURIComponent(id)}/subscriptions?environment=production&limit=20`, {
        headers: { Authorization: `Bearer ${chave}`, Accept: "application/json" }, signal: AbortSignal.timeout(15_000),
      });
      if (r.status === 404) return;
      if (!r.ok) throw new Error(`RevenueCat respondeu ${r.status}`);
      const j = await r.json();
      if ((j.items || []).some((s: any) => s.gives_access)) tem.add(id);
    }));
  }
  return tem;
}

async function lerEnxoval(sb: SupabaseClient, desde: Date): Promise<Leitura> {
  const { data: perfis, error } = await sb.from("profiles")
    .select("id,email,provider,locale,onboarding,community_terms_accepted_at,created_at")
    .gte("created_at", desde.toISOString()).limit(10000);
  if (error) throw new Error("profiles: " + error.message);
  const validos = (perfis || []).filter((p: any) => !TESTE.test(String(p.email || "")));
  const ids = validos.map((p: any) => p.id);
  const marcou = await quemTem(sb, "items", ids, (q) => q.eq("deleted", false).eq("item->>done", "true"));
  // O app cobra no iPhone e no Google Play pela RevenueCat e não grava a compra no banco: a fonte certa é a RevenueCat.
  // A tabela entitlements do app fica só como reserva (planos antigos ou liberados à mão).
  const premium = await quemTem(sb, "entitlements", ids, (q) =>
    q.eq("plan", "premium").neq("store", "mock").or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`));
  // Se a RevenueCat falhar, o funil sai mesmo assim, com o aviso na nota.
  const rc = await assinantesRC("projb5850c0b", ids).catch((e) => { console.error("hub-funil-apps RevenueCat", String(e)); return undefined; });
  for (const id of rc || []) premium.add(id);
  const contas: Conta[] = validos.map((p: any) => ({
    id: p.id, criada: p.created_at,
    origem: String(p.onboarding?.source || "sem_resposta"),
    extra: String(p.locale || "pt"),
    feitas: new Set(["conta",
      ...(marcou.has(p.id) ? ["item"] : []),
      ...(p.community_terms_accepted_at ? ["comunidade"] : []),
      ...(premium.has(p.id) ? ["premium"] : [])]),
  }));

  // Questionário respondido antes de criar a conta: um por aparelho no período.
  const { data: rasc, error: e2 } = await sb.from("onboarding_drafts").select("device_id,answers,saved_at")
    .gte("saved_at", desde.toISOString()).order("saved_at", { ascending: true }).limit(20000);
  if (e2) throw new Error("onboarding_drafts: " + e2.message);
  const porAparelho = new Map<string, any>();
  for (const r of rasc || []) if (!porAparelho.has(r.device_id)) porAparelho.set(r.device_id, r);
  const topo = { chave: "questionario", total: porAparelho.size, por_origem: {} as Record<string, number>, por_dia: {} as Record<string, number> };
  for (const r of porAparelho.values()) {
    const o = String(r.answers?.source || "sem_resposta");
    topo.por_origem[o] = (topo.por_origem[o] || 0) + 1;
    const d = diaBRT(r.saved_at);
    topo.por_dia[d] = (topo.por_dia[d] || 0) + 1;
  }
  return {
    etapas: [
      { chave: "questionario", rotulo: "Respondeu o questionário" },
      { chave: "conta", rotulo: "Criou a conta" },
      { chave: "item", rotulo: "Marcou o 1º item (já tenho)" },
      { chave: "comunidade", rotulo: "Entrou na comunidade" },
      { chave: "premium", rotulo: "Premium hoje" },
    ],
    contas, topo, nome_origem: "Por origem (resposta “Como você chegou até aqui?”)", nome_extra: "Por idioma do app",
    notas: [
      "“Respondeu o questionário” conta aparelhos; quem pula o questionário cria conta sem passar por ele.",
      rc ? "Premium vem da RevenueCat (iPhone e Google Play): conta com assinatura que dá acesso hoje."
        : rc === undefined ? "A RevenueCat não respondeu agora: o Premium pode estar faltando. Clique em Atualizar daqui a pouco."
        : "Falta a chave REVENUECAT_API_KEY nos Secrets do CRM: sem ela o Premium não enxerga as compras do iPhone e do Google Play.",
      "Assinatura feita sem conta criada no app não entra aqui (a RevenueCat não sabe de qual conta é).",
    ],
  };
}

async function lerStudio(sb: SupabaseClient, desde: Date): Promise<Leitura> {
  const { data: perfis, error } = await sb.from("profiles").select("id,booking_slug,created_at")
    .gte("created_at", desde.toISOString()).limit(10000);
  if (error) throw new Error("profiles: " + error.message);
  const auth = await usuariosAuth(sb, new Date(desde.getTime() - DIA_MS));
  const validos = (perfis || []).filter((p: any) => !TESTE.test(auth.get(p.id)?.email || ""));
  const ids = validos.map((p: any) => p.id);
  const [serv, cli, atend, pedido, pro] = await Promise.all([
    quemTem(sb, "services", ids), quemTem(sb, "clients", ids), quemTem(sb, "appointments", ids),
    quemTem(sb, "booking_requests", ids),
    quemTem(sb, "subscriptions", ids, (q) => q.eq("active", true).or("environment.is.null,environment.neq.SANDBOX")),
  ]);
  const contas: Conta[] = validos.map((p: any) => ({
    id: p.id, criada: p.created_at,
    origem: auth.get(p.id)?.provider || "email", extra: "",
    feitas: new Set(["conta",
      ...(serv.has(p.id) ? ["servico"] : []), ...(cli.has(p.id) ? ["cliente"] : []),
      ...(atend.has(p.id) ? ["atendimento"] : []), ...(p.booking_slug ? ["pagina"] : []),
      ...(pedido.has(p.id) ? ["pedido"] : []), ...(pro.has(p.id) ? ["pro"] : [])]),
  }));
  return {
    etapas: [
      { chave: "conta", rotulo: "Criou a conta" },
      { chave: "servico", rotulo: "Cadastrou o 1º serviço" },
      { chave: "cliente", rotulo: "Cadastrou a 1ª cliente" },
      { chave: "atendimento", rotulo: "1º atendimento na agenda" },
      { chave: "pagina", rotulo: "Criou o link de agendamento" },
      { chave: "pedido", rotulo: "Recebeu pedido pelo link" },
      { chave: "pro", rotulo: "Assinando o Pro hoje" },
    ],
    contas, nome_origem: "Por forma de entrar (o app não pergunta a origem)", nome_extra: "",
    notas: ["O app não pergunta como a pessoa chegou nem guarda UTM: a quebra é pela forma de entrar (e-mail, Google, Apple)."],
  };
}

async function lerFrei(sb: SupabaseClient, desde: Date): Promise<Leitura> {
  const { data, error } = await sb.from("eventos").select("contato_id,tipo,utm,ocorreu_em")
    .eq("marca_id", "frei").gte("ocorreu_em", desde.toISOString()).order("ocorreu_em", { ascending: true }).limit(20000);
  if (error) throw new Error("eventos: " + error.message);
  const CHECKOUT = new Set(["checkout_abandonado", "pix_gerado", "boleto_gerado", "compra_aprovada", "compra_recusada"]);
  const m = new Map<string, { criada: string; origem: string; extra: string; tipos: Set<string> }>();
  for (const e of data || []) {
    if (!e.contato_id) continue;
    const c = m.get(e.contato_id) || { criada: e.ocorreu_em, origem: "", extra: "", tipos: new Set<string>() };
    c.tipos.add(e.tipo);
    if (!c.origem && e.utm?.utm_source) c.origem = String(e.utm.utm_source);
    if (!c.extra && e.utm?.utm_campaign) c.extra = String(e.utm.utm_campaign);
    m.set(e.contato_id, c);
  }
  const contas: Conta[] = [...m.entries()].map(([id, c]) => {
    const t = c.tipos, comprou = t.has("compra_aprovada");
    return {
      id, criada: c.criada, origem: c.origem || "sem_etiqueta", extra: c.extra || "sem_etiqueta",
      feitas: new Set(["conta",
        ...([...t].some((x) => CHECKOUT.has(x)) ? ["checkout"] : []),
        ...(t.has("pix_gerado") || t.has("boleto_gerado") || comprou ? ["pagamento"] : []),
        ...(comprou ? ["compra"] : []),
        ...(comprou && !t.has("reembolso") && !t.has("chargeback") ? ["ficou"] : [])]),
    };
  });
  return {
    etapas: [
      { chave: "conta", rotulo: "Chegou ao CRM (lead ou checkout)" },
      { chave: "checkout", rotulo: "Abriu o checkout" },
      { chave: "pagamento", rotulo: "Gerou Pix ou boleto" },
      { chave: "compra", rotulo: "Comprou" },
      { chave: "ficou", rotulo: "Sem reembolso" },
    ],
    contas, nome_origem: "Por origem (utm_source do checkout)", nome_extra: "Por campanha (utm_campaign)",
    notas: [
      "Frei Miguel não tem app: os números vêm das vendas da Kiwify que chegam ao CRM (pessoas, não pedidos).",
      "A página do Frei não tem formulário de lead; o funil começa no checkout. Sem UTM no link de compra, tudo cai em “sem etiqueta”.",
    ],
  };
}

function somar(etapas: Etapa[], contas: Conta[]) {
  const t: Record<string, number> = {};
  for (const e of etapas) t[e.chave] = 0;
  for (const c of contas) for (const k of c.feitas) if (k in t) t[k]++;
  return t;
}

function montar(app: string, nome: string, dias: number, desde: Date, l: Leitura) {
  const total = somar(l.etapas, l.contas);
  if (l.topo) total[l.topo.chave] = l.topo.total;
  const grupos = (chave: (c: Conta) => string, topo?: Record<string, number>) => {
    const m = new Map<string, Conta[]>();
    for (const c of l.contas) { const k = chave(c); if (!k) continue; m.set(k, [...(m.get(k) || []), c]); }
    for (const k of Object.keys(topo || {})) if (!m.has(k)) m.set(k, []);
    return [...m.entries()].map(([k, cs]) => {
      const t = somar(l.etapas, cs);
      if (l.topo) t[l.topo.chave] = topo?.[k] || 0;
      return { nome: k, total: t };
    }).sort((a, b) => (b.total.conta || 0) - (a.total.conta || 0) || (b.total[l.topo?.chave || ""] || 0) - (a.total[l.topo?.chave || ""] || 0));
  };
  const por_dia: { data: string; total: Record<string, number> }[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = diaBRT(new Date(Date.now() - i * DIA_MS).toISOString());
    const t = somar(l.etapas, l.contas.filter((c) => diaBRT(c.criada) === d));
    if (l.topo) t[l.topo.chave] = l.topo.por_dia[d] || 0;
    por_dia.push({ data: d, total: t });
  }
  return {
    versao: 1, app, produto: nome, gerado_em: new Date().toISOString(),
    periodo: { dias, de: diaBRT(desde.toISOString()), ate: diaBRT(new Date().toISOString()) },
    etapas: l.etapas, total, notas: l.notas,
    por_origem: { titulo: l.nome_origem, grupos: grupos((c) => c.origem, l.topo?.por_origem) },
    por_extra: l.nome_extra ? { titulo: l.nome_extra, grupos: grupos((c) => c.extra) } : null,
    por_dia,
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "GET") return json({ erro: "método não permitido" }, 405, origin);
  const admin = await exigirAdmin(req);
  if (admin instanceof Response) return admin;

  const url = new URL(req.url);
  const app = url.searchParams.get("app") || "";
  const cfg = APPS[app];
  if (!cfg) return json({ erro: "app desconhecido (enxoval, studio ou frei)" }, 400, origin);
  const dias = Number(url.searchParams.get("dias") || 30);
  if (!DIAS_OK.has(dias)) return json({ erro: "período inválido (7, 14, 30 ou 60)" }, 400, origin);
  const forcar = url.searchParams.get("atualizar") === "1";

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const chaveCache = `funil_${app}_${dias}`;
  const { data: cache } = await sb.from("cache_externo").select("dados,atualizado_em").eq("chave", chaveCache).maybeSingle();
  const idade = cache ? Date.now() - new Date(cache.atualizado_em).getTime() : Infinity;
  if (cache && idade < CACHE_MS && !forcar) return json({ ...cache.dados, _cache: { em: cache.atualizado_em, fresco: true } }, 200, origin);

  const segredo = cfg.segredo ? Deno.env.get(cfg.segredo) : "crm";
  if (!segredo) {
    if (cache) return json({ ...cache.dados, _cache: { em: cache.atualizado_em, fresco: false, aviso: `chave ${cfg.segredo} não configurada` } }, 200, origin);
    return json({ erro: `Falta salvar a chave ${cfg.segredo} nos Secrets do Supabase do CRM. Até lá este funil fica vazio.`, falta_chave: cfg.segredo }, 503, origin);
  }
  try {
    const outro = cfg.url ? createClient(cfg.url, segredo, { auth: { persistSession: false, autoRefreshToken: false } }) : sb;
    const desde = new Date(Date.now() - (dias - 1) * DIA_MS - BRT_MS);
    desde.setUTCHours(3, 0, 0, 0); // meia-noite de Brasília do primeiro dia
    const dados = montar(app, cfg.nome, dias, desde, await cfg.ler(outro, desde));
    await sb.from("cache_externo").upsert({ chave: chaveCache, dados, atualizado_em: new Date().toISOString() });
    return json({ ...dados, _cache: { em: new Date().toISOString(), fresco: true } }, 200, origin);
  } catch (e) {
    console.error("hub-funil-apps", app, String(e));
    if (cache) return json({ ...cache.dados, _cache: { em: cache.atualizado_em, fresco: false, aviso: "o banco do app não respondeu; mostrando a última leitura" } }, 200, origin);
    return json({ erro: "Não foi possível ler o banco do app: " + String(e).slice(0, 200) }, 502, origin);
  }
});

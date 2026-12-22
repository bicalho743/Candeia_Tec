// Módulo "Ativos" do Hub (pedido do CEO, 22/12/2026). Deploy com verify_jwt = false: o login é conferido em auth.ts.
// GET (login do Hub): a última foto dos ativos enviada pelo PC + gasto e campanhas de cada conta de anúncio (CRM).
// POST (rotina do PC, chave HUB_OPERACAO_WRITER_KEY): grava a foto. A foto não traz e-mail, telefone, senha nem token;
// a função confere de novo e recusa se achar algum.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, exigirAdmin, json } from "./auth.ts";

const CHAVE = "ativos";
const MAX = 768 * 1024;
const PROIBIDO = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, // e-mail
  /\(\d{2}\)\s?9?\d{4}-?\d{4}|\+55\s?\d{2}\s?9?\d{4}-?\d{4}|\b9\d{4}-\d{4}\b/, // telefone (ids da Meta não têm "+", parênteses nem hífen)
  /\b(EAA[A-Za-z0-9]{20,}|sk_(live|test)_[A-Za-z0-9]{10,}|rk_live_[A-Za-z0-9]{10,})\b/, // tokens comuns
];

async function chaveDeEnvio(req: Request): Promise<boolean> {
  const key = Deno.env.get("HUB_OPERACAO_WRITER_KEY");
  const dada = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!key || !dada) return false;
  const enc = new TextEncoder();
  const h = async (v: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(v)));
  const [a, b] = await Promise.all([h(key), h(dada)]);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

function fotoValida(v: unknown): v is Record<string, unknown> {
  if (typeof v !== "object" || v === null) return false;
  const f = v as Record<string, unknown>;
  if (typeof f.gerado !== "string" || !Number.isFinite(Date.parse(f.gerado))) return false;
  for (const k of ["perfis", "contas", "pixels", "apps", "lojas", "depende_ceo"]) {
    if (!Array.isArray(f[k]) || (f[k] as unknown[]).length > 400) return false;
  }
  return true;
}

// Semáforo das contas de anúncio: junta o cadastro (limite, pagamento) com o gasto e as campanhas do CRM.
type Conta = Record<string, unknown> & { id?: string; limite?: number | null; pagamento?: string; executor?: string };
function avaliaConta(c: Conta, vivo: Record<string, unknown> | undefined) {
  const gasto = Number(vivo?.gasto_mes ?? 0), ativas = Number(vivo?.campanhas_ativas ?? 0);
  const limite = typeof c.limite === "number" && c.limite > 0 ? c.limite : null;
  const pct = limite ? gasto / limite : null;
  const motivos: string[] = [];
  let cor = "verde";
  // o CRM tem campanhas lidas pelo Executor desta conta: então ele enxerga
  if (vivo && c.executor !== "não") c = { ...c, executor: "sim" };
  const sobe = (nova: string, m: string) => {
    motivos.push(m);
    if (nova === "vermelho" || (nova === "amarelo" && cor === "verde")) cor = nova;
  };
  const pag = String(c.pagamento || "");
  if (pct !== null && pct >= 0.9) sobe("vermelho", `gasto do mês em ${Math.round(pct * 100)}% do limite`);
  else if (pct !== null && pct >= 0.7) sobe("amarelo", `gasto do mês em ${Math.round(pct * 100)}% do limite`);
  if (pag === "não" && ativas > 0) sobe("vermelho", "campanha ativa sem forma de pagamento");
  else if (pag === "não") sobe("amarelo", "sem forma de pagamento");
  if (c.executor === "não") sobe("amarelo", "o Executor não enxerga esta conta: gasto e campanhas não aparecem aqui");
  if (c.uso && /não usar/i.test(String(c.uso))) { cor = cor === "vermelho" ? cor : "cinza"; motivos.push("não usar para produto novo"); }
  return {
    ...c,
    gasto_mes: vivo ? gasto : null, gasto_ontem: vivo ? Number(vivo.gasto_ontem ?? 0) : null,
    ultimo_dia_gasto: vivo?.ultimo_dia ?? null, campanhas_ativas: vivo ? ativas : null,
    campanhas_agendadas: vivo ? Number(vivo.campanhas_agendadas ?? 0) : null,
    campanhas_total: vivo ? Number(vivo.campanhas_total ?? 0) : null, lido_em: vivo?.lido_em ?? null,
    pct_limite: pct, cor, motivos,
  };
}

Deno.serve(async req => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  const sb = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  if (req.method === "POST") {
    if (!await chaveDeEnvio(req)) return json({ erro: "envio não autorizado" }, 401, origin);
    if (Number(req.headers.get("content-length")) > MAX) return json({ erro: "foto grande demais" }, 413, origin);
    const texto = await req.text();
    if (texto.length > MAX) return json({ erro: "foto grande demais" }, 413, origin);
    let foto: unknown;
    try { foto = JSON.parse(texto); } catch { return json({ erro: "JSON inválido" }, 400, origin); }
    if (!fotoValida(foto)) return json({ erro: "foto inválida" }, 400, origin);
    for (const re of PROIBIDO) {
      if (re.test(texto)) return json({ erro: "a foto tem e-mail, telefone ou token: nada foi gravado" }, 422, origin);
    }
    const { error } = await sb().from("hub_ativos_leitura").upsert({
      chave: CHAVE, dados: foto, gerado_em: (foto as { gerado: string }).gerado, recebido_em: new Date().toISOString(),
    });
    if (error) return json({ erro: "não foi possível gravar" }, 503, origin);
    return json({ gravado: true, gerado: (foto as { gerado: string }).gerado }, 200, origin);
  }

  if (req.method !== "GET") return json({ erro: "método não permitido" }, 405, origin);
  const admin = await exigirAdmin(req);
  if (admin instanceof Response) return admin;

  const cli = sb();
  const [{ data: linha, error: e1 }, { data: vivo, error: e2 }] = await Promise.all([
    cli.from("hub_ativos_leitura").select("dados, gerado_em, recebido_em").eq("chave", CHAVE).maybeSingle(),
    cli.rpc("ativos_contas_anuncio"),
  ]);
  if (e1) return json({ erro: "leitura indisponível" }, 503, origin);
  if (!linha) return json({ erro: "aguardando a primeira foto dos ativos" }, 404, origin);
  const porConta = new Map<string, Record<string, unknown>>();
  for (const v of (vivo || []) as Record<string, unknown>[]) porConta.set(String(v.conta_id), v);
  const foto = linha.dados as Record<string, unknown>;
  const contas = ((foto.contas as Conta[]) || []).map(c => avaliaConta(c, porConta.get(String(c.id))));
  return json({ ...foto, contas, recebido_em: linha.recebido_em, gasto_disponivel: !e2 }, 200, origin);
});

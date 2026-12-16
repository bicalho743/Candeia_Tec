// Situação das assistentes de WhatsApp (Lívia e Clara), que rodam no PC do Solano (16/12/2026).
// POST: o PC manda a situação (Bearer = chave do .env da Lívia; aqui fica só a impressão digital SHA-256).
// GET: o Hub lê, com o login do Hub (auth.ts). Só números de situação: nenhuma conversa, nome ou telefone.
// Deploy sem verificação JWT do gateway.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, exigirAdmin, json } from "./auth.ts";

const IMPRESSAO_CHAVE = "aea62902cedab6d8c8809ab3b1c08fe8b787762fc46f8687354c56cedfcb775a";
const NOMES = new Set(["livia", "clara"]);

async function chaveCerta(req: Request): Promise<boolean> {
  const veio = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!veio || veio.length > 200) return false;
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(veio)));
  const hex = [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  let dif = 0;
  for (let i = 0; i < hex.length; i++) dif |= hex.charCodeAt(i) ^ IMPRESSAO_CHAVE.charCodeAt(i);
  return dif === 0 && hex.length === IMPRESSAO_CHAVE.length;
}

const texto = (v: unknown, max = 60) => (typeof v === "string" ? v.slice(0, max) : null);
const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e6 ? Math.round(v) : null);

/** Aceita só os campos conhecidos, para nada de cliente entrar aqui por engano. */
function limpar(d: Record<string, unknown>) {
  return {
    estado: texto(d.estado),
    modo: texto(d.modo),
    sistema: typeof d.sistema === "boolean" ? d.sistema : null,
    rascunhos: numero(d.rascunhos),
    respostasHoje: numero(d.respostasHoje),
    paradas: numero(d.paradas),
    cadastros: numero(d.cadastros),
    avisosHoje: numero(d.avisosHoje),
    ultimaMensagem: texto(d.ultimaMensagem, 40),
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  if (req.method === "GET") {
    const admin = await exigirAdmin(req);
    if (admin instanceof Response) return admin;
    const { data, error } = await sb.from("hub_assistentes").select("nome, dados, atualizado_em");
    if (error) return json({ erro: "leitura indisponível" }, 503, origin);
    const out: Record<string, unknown> = { agora: new Date().toISOString() };
    for (const r of data ?? []) out[r.nome] = { ...r.dados, atualizado_em: r.atualizado_em };
    return json(out, 200, origin);
  }

  if (req.method !== "POST") return json({ erro: "método não permitido" }, 405, origin);
  if (!(await chaveCerta(req))) return json({ erro: "publicador não autorizado" }, 401, origin);
  let corpo: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 8000) return json({ erro: "grande demais" }, 413, origin);
    corpo = JSON.parse(t);
  } catch {
    return json({ erro: "JSON inválido" }, 400, origin);
  }
  const linhas = Object.entries(corpo)
    .filter(([k, v]) => NOMES.has(k) && typeof v === "object" && v !== null)
    .map(([nome, v]) => ({ nome, dados: limpar(v as Record<string, unknown>), atualizado_em: new Date().toISOString() }));
  if (!linhas.length) return json({ erro: "nada para gravar" }, 400, origin);
  const { error } = await sb.from("hub_assistentes").upsert(linhas, { onConflict: "nome" });
  if (error) return json({ erro: "não foi possível gravar" }, 503, origin);
  return json({ ok: true, gravados: linhas.map((l) => l.nome) }, 200, origin);
});

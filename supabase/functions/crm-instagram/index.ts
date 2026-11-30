// Função "crm-instagram" do Candeia CRM: recebe do Upload-Post (assinatura de webhook) os
// comentários e mensagens do Instagram e grava no CRM quem usou a palavra da automação
// ("planner", "planer", "afiliada"...). Deploy com verify_jwt = false: quem chama é o Upload-Post.
// Autenticação: chave na URL (?k=...), conferida pelo hash guardado em webhook_chaves.
// Nunca responde, publica nem manda DM: só registra.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Perfis do Upload-Post que entram no CRM, com a marca e a campanha da automação.
const PERFIS: Record<string, { marca: string; campanha: string }> = {
  tamaracavalcante: { marca: "tamara", campanha: "comente_planner_tamara" },
  comecarcomoorganizer: { marca: "candeia", campanha: "comente_planner_comecarcomoorganizer" },
  organizacaoquevende: { marca: "candeia", campanha: "comente_planner_organizerquevende" },
  organizerquelucra: { marca: "candeia", campanha: "comente_planner_organizerquelucra" },
  plannerorganiza: { marca: "candeia", campanha: "comente_planner_plannerorganiza" },
};
const PALAVRAS = /\b(plan+er|afiliad[ao]s?)\b/i;
const maxBytes = 64 * 1024;

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

async function sha256(texto: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function chaveValida(k: string | null) {
  if (!k || k.length < 32) return false;
  const { data } = await sb.from("webhook_chaves").select("hash").eq("nome", "upload-post-instagram").maybeSingle();
  if (!data?.hash) return false;
  const recebido = await sha256(k);
  let dif = recebido.length ^ data.hash.length;
  for (let i = 0; i < Math.min(recebido.length, data.hash.length); i++) dif |= recebido.charCodeAt(i) ^ data.hash.charCodeAt(i);
  return dif === 0;
}

// Procura o primeiro valor de texto entre vários caminhos possíveis do evento.
function pega(obj: unknown, caminhos: string[]): string | null {
  for (const c of caminhos) {
    let v: unknown = obj;
    for (const parte of c.split(".")) v = (v && typeof v === "object") ? (v as Record<string, unknown>)[parte] : undefined;
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

const resposta = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return resposta(405, { erro: "método não permitido" });
  if (!await chaveValida(new URL(req.url).searchParams.get("k"))) return resposta(401, { erro: "não autorizado" });
  if (Number(req.headers.get("content-length")) > maxBytes) return resposta(413, { erro: "grande demais" });

  let ev: Record<string, unknown>;
  try {
    const texto = await req.text();
    if (texto.length > maxBytes) return resposta(413, { erro: "grande demais" });
    ev = JSON.parse(texto);
  } catch {
    return resposta(400, { erro: "JSON inválido" });
  }

  const tipo = pega(ev, ["event", "type", "event_type"]) || "";
  if (!["comment_received", "dm_received"].includes(tipo)) return resposta(200, { ignorado: "evento" });
  if (ev.test === true) {
    // evento de exemplo do Upload-Post (sem dado real): registra o formato no log para conferência
    console.log("crm-instagram teste", JSON.stringify(ev).slice(0, 3000));
    return resposta(200, { ok: true, teste: true });
  }

  const perfilBruto = pega(ev, ["profile_username", "data.profile_username", "user", "data.user", "profile"]) || "";
  const perfil = PERFIS[perfilBruto.toLowerCase()];
  if (!perfil) return resposta(200, { ignorado: "perfil" });

  const texto = pega(ev, ["data.text", "data.message.text", "data.comment.text", "data.message", "text", "message.text", "comment.text"]) || "";
  const achou = texto.match(PALAVRAS);
  if (!achou) return resposta(200, { ignorado: "sem palavra" });

  const igId = pega(ev, [
    "comment.from.id", "sender.id", "data.from.id", "data.sender.id", "data.author.id", "data.commenter.id", "data.user_id", "data.sender_id",
    "from.id", "sender.id", "author.id",
  ]);
  if (!igId) return resposta(200, { ignorado: "sem remetente" });
  const username = pega(ev, [
    "comment.from.username", "sender.username", "data.from.username", "data.sender.username", "data.author.username", "data.commenter.username", "data.username",
    "from.username", "sender.username", "author.username",
  ]);
  const msg = (ev.message ?? {}) as Record<string, unknown>;
  const ehStory = !!(msg.reply_to_story || pega(ev, ["data.story.id", "data.reply_to.story.id", "data.story_id"]));
  const origem = tipo === "comment_received" ? "comentario" : (ehStory ? "resposta_story" : "dm");
  const chaveEvento = pega(ev, ["comment.id", "message.id", "data.comment_id", "data.message_id", "data.mid", "data.id", "id", "event_id"]);
  const quandoBruto = pega(ev, ["timestamp", "created_at", "data.timestamp", "data.created_time"]);
  // created_at do Upload-Post vem sem fuso (UTC)
  const quando = quandoBruto && /T\d\d:\d\d:\d\d(\.\d+)?$/.test(quandoBruto) ? quandoBruto + "Z" : quandoBruto;
  const ocorreu = quando && !Number.isNaN(Date.parse(quando)) ? new Date(quando).toISOString()
    : (quando && /^\d+$/.test(quando) ? new Date(Number(quando) * (quando.length > 11 ? 1 : 1000)).toISOString() : new Date().toISOString());

  const { error } = await sb.rpc("registrar_instagram", {
    p_ig_id: igId,
    p_username: username,
    p_marca: perfil.marca,
    p_perfil: perfilBruto,
    p_origem: origem,
    p_texto: texto,
    p_palavra: achou[0].toLowerCase(),
    p_ocorreu_em: ocorreu,
    p_dados: { post: pega(ev, ["post.id", "data.media.id", "data.post_id"]), tipo_post: pega(ev, ["post.media_product_type"]), evento: tipo },
    p_utm: { utm_source: "instagram", utm_medium: "autodm", utm_campaign: perfil.campanha, utm_content: origem },
    p_chave_evento: chaveEvento ? `ig:${chaveEvento}` : null,
  });
  if (error) {
    console.error("crm-instagram", error.message);
    return resposta(500, { erro: "falha ao gravar" });
  }
  return resposta(200, { ok: true });
});

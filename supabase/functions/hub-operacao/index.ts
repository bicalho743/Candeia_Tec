// Deploy sem verificação JWT do gateway. O login Firebase é validado em auth.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cors, exigirAdmin, json } from "./auth.ts";

const cacheKey = "hub-operacao:leitura";
const maxBytes = 512 * 1024;

function validReading(value: unknown): value is { generated: string } {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  return typeof data.generated === "string" && Number.isFinite(Date.parse(data.generated)) &&
    ["profiles", "agenda", "history"].every(key => data[key] === null || Array.isArray(data[key])) &&
    ["unavailable", "videos", "metrics", "products"].every(key => Array.isArray(data[key]));
}

// Leitura parcial enviada a cada 15 min pela rotina do PC: troca só agenda e histórico.
type AgendaPart = { parte: "agenda"; generated: string; agenda: unknown[]; history: unknown[]; historyHours?: number };

function validAgenda(value: unknown): value is AgendaPart {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  return data.parte === "agenda" && typeof data.generated === "string" &&
    Number.isFinite(Date.parse(data.generated)) && Array.isArray(data.agenda) && Array.isArray(data.history) &&
    data.agenda.length <= 500 && data.history.length <= 1000 &&
    (data.historyHours === undefined || (Number.isInteger(data.historyHours) && (data.historyHours as number) <= 168));
}

// Saúde da Planilha do time: última data de cada aba e espaço do Google (rotina do PC, só leitura da planilha).
type PlanilhaPart = { parte: "planilha"; generated: string; abas: unknown[]; cota?: unknown; erro?: string };

function validPlanilha(value: unknown): value is PlanilhaPart {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Record<string, unknown>;
  if (data.parte !== "planilha" || typeof data.generated !== "string" || !Number.isFinite(Date.parse(data.generated))) return false;
  if (!Array.isArray(data.abas) || data.abas.length > 40) return false;
  const okAba = (a: unknown) => {
    if (typeof a !== "object" || a === null) return false;
    const x = a as Record<string, unknown>;
    return typeof x.nome === "string" && x.nome.length <= 60 &&
      (x.ultima == null || (typeof x.ultima === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.ultima))) &&
      (x.gid == null || Number.isInteger(x.gid)) && (x.erro == null || (typeof x.erro === "string" && x.erro.length <= 200));
  };
  if (!data.abas.every(okAba)) return false;
  if (data.cota != null) {
    if (typeof data.cota !== "object") return false;
    const c = data.cota as Record<string, unknown>;
    if (typeof c.usadoGB !== "number" || (c.limiteGB != null && typeof c.limiteGB !== "number")) return false;
  }
  return data.erro == null || (typeof data.erro === "string" && data.erro.length <= 300);
}

async function hasWriterKey(req: Request): Promise<boolean> {
  const key = Deno.env.get("HUB_OPERACAO_WRITER_KEY");
  const provided = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!key || !provided) return false;
  const encoder = new TextEncoder();
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  const [expected, received] = await Promise.all([hash(key), hash(provided)]);
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected[i] ^ received[i];
  return difference === 0;
}

Deno.serve(async req => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method === "GET") {
    const admin = await exigirAdmin(req);
    if (admin instanceof Response) return admin;
  } else if (req.method === "POST") {
    if (!await hasWriterKey(req)) return json({ erro: "publicador não autorizado" }, 401, origin);
  } else {
    return json({ erro: "método não permitido" }, 405, origin);
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  if (req.method === "GET") {
    const { data, error } = await sb.from("hub_operacao_leitura").select("dados").eq("chave", cacheKey).maybeSingle();
    if (error) return json({ erro: "leitura indisponível" }, 503, origin);
    if (!data) return json({ erro: "aguardando a primeira coleta" }, 404, origin);
    return json(data.dados, 200, origin);
  }

  let reading: unknown;
  try {
    if (Number(req.headers.get("content-length")) > maxBytes) {
      return json({ erro: "tamanho inválido" }, 413, origin);
    }
    if (!req.body) return json({ erro: "leitura vazia" }, 400, origin);
    let total = 0;
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    for await (const chunk of req.body) {
      total += chunk.byteLength;
      if (total > maxBytes) return json({ erro: "leitura muito grande" }, 413, origin);
      chunks.push(decoder.decode(chunk, { stream: true }));
    }
    chunks.push(decoder.decode());
    reading = JSON.parse(chunks.join(""));
  } catch {
    return json({ erro: "JSON inválido" }, 400, origin);
  }
  if (validAgenda(reading)) {
    const { data: saved, error } = await sb.rpc("hub_operacao_gravar_agenda", {
      agenda: reading.agenda, historico: reading.history, horas: reading.historyHours ?? 48, gerado_em: reading.generated,
    });
    if (error) return json({ erro: "não foi possível gravar a agenda" }, 503, origin);
    return json({ gerado_em: reading.generated, atualizada: saved, parte: "agenda" }, 200, origin);
  }
  if (validPlanilha(reading)) {
    const { abas, cota, erro } = reading;
    const { data: saved, error } = await sb.rpc("hub_operacao_gravar_planilha", {
      planilha: { abas, cota: cota ?? null, erro: erro ?? null }, gerado_em: reading.generated,
    });
    if (error) return json({ erro: "não foi possível gravar a planilha" }, 503, origin);
    return json({ gerado_em: reading.generated, atualizada: saved, parte: "planilha" }, 200, origin);
  }
  if (!validReading(reading)) return json({ erro: "leitura inválida" }, 400, origin);
  const { data: saved, error } = await sb.rpc("hub_operacao_gravar", { leitura: reading, gerado_em: reading.generated });
  if (error) return json({ erro: "não foi possível gravar a leitura" }, 503, origin);
  return json({ gerado_em: reading.generated, atualizada: saved }, 200, origin);
});

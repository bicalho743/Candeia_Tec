// Lê os totais de um app na RevenueCat (API v2, só leitura). Nenhum dado de assinante: só soma por dia e por plano.
// Os números são os mesmos do gráfico "Revenue" do painel, já em reais.

export const APPS = [
  { produto: "Meu Studio em Dia", projeto: "proj6747ff0c" },
  { produto: "Enxoval em Dia", projeto: "projb5850c0b" },
  { produto: "Planner Organiza", projeto: "proj1aebd2c2" },
  { produto: "Personal Help", projeto: "projf8bc1a46" },
];

export type Linha = { item: string; dia: string; vendas: number; bruto: number; reembolsado: number; liquido: number };
type Grafico = {
  values?: { cohort: number; measure: number; segment?: number; value: number }[];
  segments?: { display_name: string; is_total: boolean }[] | null;
};

/** "PRO Mensal (iOS) (br.com.x)" → "PRO Mensal (iPhone)"; "pro_mensal:mensal (...)" → "Pro mensal (Google Play)". */
export function nomePlano(bruto: string): string {
  const m = bruto.match(/^(.*) \(([^()]*)\)$/);
  let nome = (m ? m[1] : bruto).trim();
  const id = m ? m[2] : bruto;
  const loja = id.includes(":") ? "Google Play" : /\(iOS\)/i.test(nome) ? "iPhone" : "";
  nome = nome.replace(/\s*\((iOS|Android)\)/i, "");
  if (nome === id) {
    nome = id.split(":")[0].replace(/_/g, " ");
    nome = nome.charAt(0).toUpperCase() + nome.slice(1);
  }
  return loja ? `${nome} (${loja})` : nome;
}

const cent = (n: number) => Math.round(n * 100) / 100;

/** Junta os três gráficos (antes dos reembolsos, depois deles e o que a loja repassa) em uma linha por dia e plano. */
export function juntar(cheio: Grafico, depois: Grafico, repasse: Grafico): Linha[] {
  const m = new Map<string, Linha>();
  const soma = (g: Grafico, campo: "bruto" | "depois" | "liquido") => {
    for (const v of g.values || []) {
      const seg = v.segment == null ? null : g.segments?.[v.segment];
      if (!seg || seg.is_total || !v.value) continue;
      if (v.measure !== 0 && !(v.measure === 1 && campo === "bruto")) continue;
      const item = nomePlano(seg.display_name), dia = new Date(v.cohort * 1000).toISOString().slice(0, 10), k = dia + "|" + item;
      const l = m.get(k) || { item, dia, vendas: 0, bruto: 0, reembolsado: 0, liquido: 0 };
      if (v.measure === 1) l.vendas += v.value;
      else if (campo === "bruto") { l.bruto += v.value; l.reembolsado += v.value; }
      else if (campo === "depois") l.reembolsado -= v.value;
      else l.liquido += v.value;
      m.set(k, l);
    }
  };
  soma(cheio, "bruto"); soma(depois, "depois"); soma(repasse, "liquido");
  return [...m.values()].map((l) => ({ ...l, bruto: cent(l.bruto), reembolsado: cent(l.reembolsado), liquido: cent(l.liquido) }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.item.localeCompare(b.item));
}

async function pedir(caminho: string, chave: string): Promise<any> {
  const r = await fetch("https://api.revenuecat.com/v2/projects/" + caminho, {
    headers: { Authorization: `Bearer ${chave}`, Accept: "application/json" }, signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "a chave da RevenueCat não tem permissão para este app" : `a RevenueCat respondeu ${r.status}`);
  return await r.json();
}

export async function lerApp(projeto: string, chave: string, de: string, ate: string) {
  const grafico = (tipo: string) => pedir(`${projeto}/charts/revenue?` + new URLSearchParams({
    start_date: de, end_date: ate, currency: "BRL", resolution: "0", segment: "product_id", limit_num_segments: "50",
    selectors: JSON.stringify({ revenue_type: tipo }),
  }), chave);
  const [cheio, depois, repasse, geral] = await Promise.all([
    grafico("revenue_before_refunds"), grafico("revenue"), grafico("proceeds"),
    pedir(`${projeto}/metrics/overview?currency=BRL`, chave),
  ]);
  const num = (id: string) => Number((geral.metrics || []).find((x: any) => x.id === id)?.value ?? 0);
  return {
    linhas: juntar(cheio, depois, repasse),
    resumo: { assinaturas: num("active_subscriptions"), testes: num("active_trials"), por_mes: cent(num("mrr")) },
  };
}

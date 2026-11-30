// Piloto de prospecção: usa só o coletor do Rastro (Garimpo) para listar negócios no Google Maps.
// Não manda mensagem a ninguém. Grava o resultado em resultado.json.
import { writeFileSync } from "node:fs";
import { collectPlaces } from "file:///C:/PROJETOS%20DIGITAIS/INFRA/garimpo/servicos/rastro/src/collector.ts";
import { mapsBrowser } from "file:///C:/PROJETOS%20DIGITAIS/INFRA/garimpo/servicos/rastro/src/maps/browser-manager.ts";

const BUSCAS: Array<{ produto: string; termo: string; cidade: string }> = [
  { produto: "planner", termo: "personal organizer", cidade: "Belo Horizonte, MG" },
  { produto: "planner", termo: "personal organizer", cidade: "Nova Lima, MG" },
  { produto: "planner", termo: "organização residencial", cidade: "Belo Horizonte, MG" },
  { produto: "planner", termo: "personal organizer", cidade: "Contagem, MG" },
  { produto: "meustudio", termo: "nail designer", cidade: "Belo Horizonte, MG" },
  { produto: "meustudio", termo: "studio de unhas", cidade: "Belo Horizonte, MG" },
  { produto: "meustudio", termo: "lash designer", cidade: "Belo Horizonte, MG" },
  { produto: "meustudio", termo: "design de sobrancelhas", cidade: "Belo Horizonte, MG" },
];

const saida: unknown[] = [];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (const b of BUSCAS) {
  try {
    const lugares = await collectPlaces({ sessionId: "piloto", termo: b.termo, cidade: b.cidade, target: 20, isCancelled: () => false });
    console.log(`OK ${b.produto} | ${b.termo} | ${b.cidade}: ${lugares.length}`);
    for (const l of lugares) saida.push({ ...b, ...l });
  } catch (e) {
    console.log(`FALHA ${b.termo} | ${b.cidade}: ${(e as Error).message}`);
    if (/intervenção manual/.test((e as Error).message)) break;
  }
  writeFileSync(new URL("./resultado.json", import.meta.url), JSON.stringify(saida, null, 1));
  await espera(8000 + Math.random() * 7000);
}
await mapsBrowser.close();
console.log(`TOTAL ${saida.length}`);

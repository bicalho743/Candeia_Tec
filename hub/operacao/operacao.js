"use strict";

// As telas da Operação agora abrem dentro do Hub (hub/#agenda, hub/#planilha…). Endereço antigo: leva para o novo.
const HUB_DA_OPERACAO = {hoje: "operacao", agenda: "agenda", videos: "videos", metricas: "metricas", perfis: "conexoes",
  campanhas: "gasto-meta", pastas: "pastas", fontes: "planilha"};
const embutido = document.documentElement.classList.contains("embutido");
if (!embutido && !["127.0.0.1", "localhost"].includes(location.hostname)) {
  location.replace(`../#${HUB_DA_OPERACAO[location.hash.slice(1)] || "operacao"}`);
}

const byId = (id) => document.getElementById(id);
const number = new Intl.NumberFormat("pt-BR");
const reais = new Intl.NumberFormat("pt-BR", {style: "currency", currency: "BRL"});
const teamSheet = "https://docs.google.com/spreadsheets/d/1qfFkpP9ACuzrqQV232LqdaUsPi6kgR15tx0Gjqqcx8Y/edit";
const tabs = {
  "Calendário editorial": 587194263, Publicações: 587194264, Campanhas: 1506200755,
  Métricas: 1800137104, Financeiro: 350922962, Aprendizados: 82629023, Atendimento: 43179791,
};
// Prazo de cada aba (dias sem linha nova): até "verde" fica verde, até "amarelo" amarelo, depois vermelho.
const prazos = {
  Campanhas: {tipo: "diária", verde: 1, amarelo: 3}, Métricas: {tipo: "diária", verde: 1, amarelo: 3},
  Publicações: {tipo: "diária", verde: 1, amarelo: 3}, Atendimento: {tipo: "diária", verde: 1, amarelo: 3},
  Financeiro: {tipo: "semanal", verde: 5, amarelo: 8}, Aprendizados: {tipo: "semanal", verde: 5, amarelo: 8},
  "Calendário editorial": {tipo: "semanal", verde: 5, amarelo: 8},
};
const plan = ["organizacaoquevende", "comecarcomoorganizer", "meustudioemdia", "@vidaemmetodo01",
  "organizerquelucra", "plannerorganiza", "freimiguellucero", "tamaracavalcante"];
let data;
let live = false;
const local = location.hostname === "127.0.0.1" || location.hostname === "localhost";
const readingUrl = "https://zottntimhhsgwsgtvguz.supabase.co/functions/v1/hub-operacao";

function element(tag, label, className) {
  const node = document.createElement(tag);
  if (label != null) node.textContent = label;
  if (className) node.className = className;
  return node;
}

function externalLink(url, label) {
  if (typeof url !== "string" || !url.startsWith("https://")) return element("span", "—");
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.protocol !== "https:") return element("span", "—");
    const a = element("a", label);
    a.href = parsed.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  } catch {
    return element("span", "—");
  }
}

function card(title, lines) {
  const box = element("article", null, "card");
  box.append(element("strong", title), ...lines.filter(Boolean).map(line => element("small", line)));
  return box;
}

function table(id, headings, rows, empty = "Nenhum registro para este filtro.", onOpen = null) {
  const target = byId(id);
  if (!rows?.length) {
    target.replaceChildren(element("p", rows ? empty : "Fonte indisponível."));
    return;
  }
  const wrap = element("div", null, "box");
  const table = element("table");
  const head = table.createTHead().insertRow();
  for (const label of headings) {
    const cell = element("th", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  rows.forEach((row, index) => {
    const line = body.insertRow();
    if (onOpen) {
      line.className = "clicavel";
      line.tabIndex = 0;
      line.addEventListener("click", event => { if (!event.target.closest("a")) onOpen(index); });
      line.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(index); }
      });
    }
    for (const value of row) {
      const cell = line.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "—";
    }
  });
  wrap.append(table);
  target.replaceChildren(wrap);
}

function options(id, items) {
  const select = byId(id);
  const previous = select.value;
  select.replaceChildren(new Option("Todos", ""), ...[...new Set(items)].sort().map(name => new Option(name, name)));
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}

function dateLabel(value) {
  if (!value || value === "?") return "—";
  const [date, time] = value.slice(0, 16).replace("T", " ").split(" ");
  const [year, month, day] = date.split("-");
  if (!year || !month || !day) return value;
  return time ? `${day}/${month} ${time}` : `${day}/${month}/${year}`;
}

function brasiliaNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date()).replace("T", " ");
}

function clip(text, size = 80) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  return value.length > size ? `${value.slice(0, size - 1)}…` : value;
}

function tag(label, className = "") {
  return element("span", label, `tag ${className}`.trim());
}

function showPost(row, kind) {
  const body = byId("previa-corpo");
  const parts = [];
  if (typeof row.thumb === "string" && row.thumb.startsWith("https://")) {
    const img = element("img");
    img.src = row.thumb;
    img.alt = "Miniatura do post";
    img.referrerPolicy = "no-referrer";
    img.loading = "lazy";
    img.addEventListener("error", () => img.replaceWith(element("p", "A miniatura venceu. Ela volta na próxima leitura.")));
    parts.push(img);
  } else {
    parts.push(element("p", kind === "agenda"
      ? "Sem miniatura no Upload-Post para este post."
      : "O Upload-Post não guarda miniatura de posts já publicados. Use o link do post."));
  }
  const list = element("dl");
  const add = (label, value) => {
    if (value == null || value === "") return;
    list.append(element("dt", label));
    const cell = element("dd");
    if (value instanceof Node) cell.append(value); else cell.textContent = value;
    list.append(cell);
  };
  add("Horário", dateLabel(row.at));
  add("Perfil", row.profile);
  add("Rede", row.network);
  add("Formato", row.media);
  add("Situação", kind === "agenda" ? row.state || "Agendado" : row.status);
  add("Erro", row.error);
  add("Arquivo", row.file);
  add("Legenda", row.title);
  if (row.url) add("Link", externalLink(row.url, "Abrir post"));
  parts.push(list);
  body.replaceChildren(...parts);
  byId("previa-titulo").textContent = kind === "agenda" ? "Post agendado" : "Post do histórico";
  const dialog = byId("post-previa");
  if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
}

function renderAgendaStamp() {
  const stamp = data.agendaGenerated || data.generated;
  const label = byId("agenda-lida");
  label.className = "";
  if (!stamp) { label.textContent = "Última leitura: —"; return; }
  const minutes = (Date.now() - Date.parse(stamp)) / 60000;
  label.textContent = `Última leitura: ${dateLabel(stamp)}`;
  if (Number.isFinite(minutes) && minutes > 40) {
    label.textContent += " · desatualizada";
    label.className = "stale";
  }
  byId("historico-horas").textContent = data.historyHours ? `(últimas ${data.historyHours} h)` : "";
}

function renderAgenda() {
  const selected = byId("perfil-filtro").value;
  const byProfile = row => !selected || selected === row.profile;
  const now = brasiliaNow();
  renderAgendaStamp();
  const scheduled = data.agenda?.filter(byProfile);
  table("agenda-lista", ["Horário", "Perfil · rede", "Situação", "Post"],
    scheduled?.map(row => {
      const late = row.at < now && (row.state ?? "Agendado") === "Agendado";
      return [dateLabel(row.at), `${row.profile} · ${row.network}`,
        late ? tag("Atrasado", "atrasado") : tag(row.state || "Agendado"),
        clip(row.title || row.file || row.media)];
    }),
    "Nenhum post agendado para este filtro.", index => showPost(scheduled[index], "agenda"));
  const history = data.history?.filter(byProfile);
  table("historico-lista", ["Horário", "Perfil · rede", "Status", "Detalhe"],
    history?.map(row => [
      dateLabel(row.at), `${row.profile} · ${row.network}`,
      tag(row.status, row.status === "Falhou" ? "falhou" : ""),
      row.error ? clip(row.error, 120) : row.title ? clip(row.title) : externalLink(row.url, "Abrir post"),
    ]),
    "Nenhum envio nesse período para este filtro.", index => showPost(history[index], "history"));
}

function renderVideos() {
  const filter = byId("video-filtro").value.trim().toLocaleLowerCase("pt-BR");
  const rows = data.videos.filter(row => `${row.brand} ${row.name}`.toLocaleLowerCase("pt-BR").includes(filter));
  table("video-lista", ["Arquivo", "Projeto", "Modificado", ...(live ? ["Prévia"] : [])], rows.map(row => {
    const columns = [row.name, row.brand, dateLabel(row.date)];
    if (!live) return columns;
    const link = element("a", "Abrir vídeo");
    link.href = `/video/${encodeURIComponent(row.id)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return [...columns, link];
  }));
}

function renderMetrics() {
  const selected = byId("metrica-filtro").value;
  const value = (v) => v == null ? "—" : number.format(v);
  const rows = data.metrics.filter(row => !selected || row.perfil === selected);
  table("metricas-lista", ["Data", "Perfil · rede", "Publicação", "Views", "Alcance", "Compart.", "Amostra"],
    rows.map(row => [dateLabel(row.publicado_brt), `${row.perfil} · ${row.rede}`,
      externalLink(row.url, row.titulo || "Abrir post"), value(row.views),
      row.alcance_base === "reach" ? value(row.alcance) : "—", value(row.compartilhamentos), row.classe]),
    "Sem métricas disponíveis para este canal no arquivo.");
}

function priorityList(items) {
  const list = element("ul", null, "priority-list");
  list.append(...items.map(item => element("li", item)));
  return list;
}

function renderPriorities(scheduled, sent, complete) {
  const alerts = [];
  if (!scheduled || !sent) alerts.push("A cobertura de hoje ainda não pôde ser conferida.");
  const failures = sent?.filter(row => row.status === "Falhou") ?? [];
  for (const failure of failures) alerts.push(`Falha de publicação: ${failure.profile} · ${failure.network} · ${dateLabel(failure.at)}`);
  if (scheduled && sent && complete.length < plan.length) {
    const missing = plan.filter(profile => !complete.includes(profile));
    alerts.push(`Conferir post ou Story de hoje em ${missing.join(", ")}.`);
  }
  byId("alertas-hoje").replaceChildren(alerts.length ? priorityList(alerts) : element("p", "Nenhuma falha ou lacuna de publicação detectada hoje."));

  const decisions = byId("decisoes-hoje");
  if (!data.decisions) {
    decisions.replaceChildren(element("p", "Lista de decisões indisponível."));
    return;
  }
  const {items, updated} = data.decisions;
  decisions.replaceChildren(items.length ? priorityList(items.slice(0, 3)) : element("p", "Nenhuma decisão em aberto na lista."));
  if (items.length > 3) {
    const more = element("details");
    more.append(element("summary", `Ver mais ${items.length - 3}`), priorityList(items.slice(3)));
    decisions.append(more);
  }
  decisions.append(element("small", `Lista da Direção consultada em ${dateLabel(data.generated)} · arquivo atualizado em ${dateLabel(updated)}`));
}

function render() {
  const date = data.generated.slice(0, 10);
  byId("data-hoje").textContent = `${live ? "" : "Leitura de "}${dateLabel(data.generated)} · Brasília`;
  const scheduled = data.agenda?.filter(row => row.at.startsWith(date));
  const sent = data.history?.filter(row => row.at.startsWith(date));
  const coverage = new Map();
  for (const row of scheduled ?? []) {
    const key = row.profile.toLowerCase();
    let counts = coverage.get(key) ?? {post: false, story: false};
    if (/stor/i.test(row.media)) counts.story = true;
    else counts.post = true;
    coverage.set(key, counts);
  }
  for (const row of sent ?? []) {
    if (row.status !== "Publicado") continue;
    const key = row.profile.toLowerCase();
    let counts = coverage.get(key) ?? {post: false, story: false};
    if (/stor/i.test(row.media) || row.url.includes("/stories/")) counts.story = true;
    else counts.post = true;
    coverage.set(key, counts);
  }
  const complete = plan.filter(profile => {
    const counts = coverage.get(profile);
    return counts?.post && counts?.story;
  });
  renderPriorities(scheduled, sent, complete);
  const sales = Object.entries(data.sales).map(([name, total]) =>
    `${name === "kiwify" ? "Kiwify" : "Stripe"}: ${typeof total === "number" ? reais.format(total) : "sem valor"}`);
  byId("resumo").replaceChildren(
    card("Vendas nas fontes conectadas", [
      ...(sales.length ? sales : ["Sem informação disponível"]),
      data.moneyDate ? `Relatório de ${dateLabel(data.moneyDate)} · lojas sem integração` : null,
    ]),
    card("Cobertura do dia", [scheduled && sent ? `${complete.length} de ${plan.length} perfis com post e Story` : "Consulta incompleta"]),
    card("Agendados hoje", [scheduled ? `${scheduled.length} envios na fila` : "Fonte indisponível"]),
    card("Histórico de hoje", [sent ? `${sent.filter(row => row.status === "Publicado").length} envios publicados` : "Fonte indisponível"]),
  );
  byId("produtos").replaceChildren(
    ...data.products.map(app => card(app.nome, [
      app.nome === "Enxoval em Dia" ? "Pré-lançamento · pausado" : app.status,
      app.playStatus ? `Google Play: ${app.playStatus}` : null,
      app.appleStatus ? `App Store: ${app.appleStatus}` : null,
      `Catálogo de ${dateLabel(data.catalogDate)} · métricas do app sem integração na prévia`,
    ])),
    card("Frei Miguel Lucero", ["Canal de crescimento · vídeos UGC", "Ver publicações e métricas por rede."]),
    card("Tâmara Organiza", ["Serviços de organização · agenda, métricas e campanhas"]),
  );
  byId("perfis-lista").replaceChildren(...(data.profiles ?? []).map(({profile, networks}) => {
    const lines = Object.entries(networks).map(([name, account]) => `${name}: ${account}`);
    return card(profile, lines.length ? lines : ["Nenhuma rede conectada"]);
  }));
  options("perfil-filtro", [...(data.profiles ?? []).map(row => row.profile), ...(data.history ?? []).map(row => row.profile)]);
  options("metrica-filtro", data.metrics.map(row => row.perfil).filter(Boolean));
  byId("metricas-data").textContent = data.metricsDate ? `Leitura de ${dateLabel(data.metricsDate)} · Analista da Candeia Tec` : "Fonte indisponível";
  byId("campanhas-data").textContent = data.moneyDate ? `Meta Ads · último relatório de ${dateLabel(data.moneyDate)}` : "Fonte indisponível";
  table("campanhas-lista", ["Campanha", "Gasto registrado no mês"], Object.entries(data.campaigns)
    .sort((a, b) => b[1] - a[1]).map(([name, amount]) => [name, reais.format(amount)]));
  renderAgenda();
  renderVideos();
  renderMetrics();
  renderPlanilha();
}

// Saúde da Planilha do time: última data de cada aba (leitura do PC pelo OpenBot) e espaço do Google
function renderPlanilha() {
  const leitura = data?.planilha;
  const hoje = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"}).format(new Date());
  const dias = iso => Math.round((Date.parse(hoje) - Date.parse(iso)) / 864e5);
  const lidaHa = leitura?.generated ? (Date.now() - Date.parse(leitura.generated)) / 36e5 : Infinity;
  const antiga = lidaHa > 24;
  byId("planilha-lida").textContent = !leitura
    ? "Ainda sem leitura da planilha. A rotina do PC (OpenBot) envia a data de cada aba."
    : `Última leitura: ${dateLabel(leitura.generated)}${antiga ? " · leitura com mais de 1 dia, por isso tudo aparece em cinza" : ""}.`;

  const cota = leitura?.cota;
  const caixa = byId("planilha-cota");
  if (cota && typeof cota.usadoGB === "number") {
    const limite = typeof cota.limiteGB === "number" && cota.limiteGB > 0 ? cota.limiteGB : null;
    const uso = limite ? cota.usadoGB / limite : null;
    const fmt = v => `${number.format(Math.round(v * 10) / 10)} GB`;
    caixa.className = `cota${uso != null && uso >= 0.98 ? " alerta" : uso != null && uso >= 0.9 ? " atencao" : ""}`;
    caixa.textContent = uso != null && uso >= 0.98
      ? `Google sem espaço: ${fmt(cota.usadoGB)} de ${fmt(limite)}. A planilha não aceita gravação até liberar espaço ou renovar o plano.`
      : `Espaço no Google: ${fmt(cota.usadoGB)}${limite ? ` de ${fmt(limite)} (${Math.round(uso * 100)}%)` : ""}.`;
  } else {
    caixa.className = "cota";
    caixa.textContent = "Espaço no Google: sem leitura.";
  }
  byId("planilha-erro")?.remove();
  if (leitura?.erro && !antiga) {
    const aviso = element("p", `Falha na última gravação ou leitura: ${leitura.erro}`, "cota alerta");
    aviso.id = "planilha-erro";
    caixa.after(aviso);
  }

  const lidas = new Map((leitura?.abas ?? []).map(aba => [aba.nome, aba]));
  const linhas = Object.keys(prazos).map(nome => {
    const aba = lidas.get(nome);
    const prazo = prazos[nome];
    let cor = "cinza", texto = "sem leitura", quando = "—";
    if (aba && !antiga) {
      if (aba.erro) { cor = "vermelho"; texto = "falha"; }
      else if (aba.ultima) {
        const n = dias(aba.ultima);
        cor = n <= prazo.verde ? "verde" : n <= prazo.amarelo ? "amarelo" : "vermelho";
        texto = n <= 0 ? "hoje" : n === 1 ? "há 1 dia" : `há ${n} dias`;
      } else { cor = "vermelho"; texto = "aba vazia"; }
    }
    if (aba?.ultima) quando = dateLabel(aba.ultima);
    const gid = aba?.gid ?? tabs[nome];
    return [
      gid != null ? externalLink(`${teamSheet}#gid=${gid}`, nome) : nome,
      prazo.tipo,
      quando,
      element("span", texto, `sinal ${cor}`),
      aba?.erro ?? "",
    ];
  });
  table("planilha-saude", ["Aba", "Atualização", "Última linha", "Situação", "Observação"], linhas);
}

function applyReading(reading, source) {
  const arrays = ["profiles", "agenda", "history", "videos", "metrics", "products", "unavailable"];
  if (!reading || typeof reading.generated !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(reading.generated) ||
      !arrays.every(key => Array.isArray(reading[key]) || reading[key] === null) ||
      !["videos", "metrics", "products", "unavailable"].every(key => Array.isArray(reading[key])) ||
      !reading.sales || !reading.campaigns ||
      (reading.decisions && !Array.isArray(reading.decisions.items))) {
    throw new Error("Leitura inválida");
  }
  const previous = {data, live};
  data = reading;
  live = source === "Consulta local";
  try {
    render();
  } catch (error) {
    ({data, live} = previous);
    if (data) render();
    throw error;
  }
  document.body.classList.remove("sem-dados");
  const unavailable = data.unavailable.length ? ` · Fontes indisponíveis: ${data.unavailable.join(", ")}` : "";
  const brasiliaDate = new Intl.DateTimeFormat("sv-SE", {timeZone: "America/Sao_Paulo"}).format(new Date());
  const stale = data.generated.slice(0, 10) < brasiliaDate ? " · Coleta de outro dia. A agenda pode ter mudado" : "";
  byId("aviso").textContent = `${source}${unavailable}${stale}.`;
}

async function refreshLocal() {
  byId("atualizar").disabled = true;
  byId("aviso").textContent = "Consultando as fontes locais…";
  try {
    const response = await fetch("/api/operacao", {cache: "no-store"});
    if (!response.ok) throw new Error("Fonte indisponível");
    applyReading(await response.json(), "Consulta local");
  } catch {
    byId("aviso").textContent = data
      ? "A atualização falhou. A última consulta continua visível."
      : "As fontes da operação ainda não estão ligadas aqui. Abra a prévia local para consultar os dados.";
  } finally {
    byId("atualizar").disabled = false;
  }
}

byId("importar").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 8 * 1024 * 1024) throw new Error("Arquivo grande demais");
    applyReading(JSON.parse(await file.text()), "Leitura importada nesta aba");
  } catch {
    byId("aviso").textContent = "Não foi possível abrir o arquivo. Use o JSON baixado da prévia local.";
  } finally {
    event.target.value = "";
  }
});

// Uma tela por vez, escolhida pelo menu (#agenda, #videos…). Os links do Hub usam os mesmos endereços.
function showView() {
  const sections = [...document.querySelectorAll("main > section")];
  const current = sections.find(section => `#${section.id}` === location.hash) ?? byId("hoje");
  for (const section of sections) section.hidden = section !== current;
  for (const link of document.querySelectorAll(".top nav a")) {
    if (link.hash === `#${current.id}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showView);
showView();
if (embutido) {
  // Avisa o Hub quando a tela muda por um link daqui, para o endereço e o Voltar do Hub acompanharem.
  window.addEventListener("hashchange", () => { try { parent.hubOpNav?.(location.hash); } catch {} });
  // Links internos (#fontes…) trocam a tela sem passo extra no Voltar: quem registra o passo é o Hub.
  document.addEventListener("click", event => {
    const a = event.target.closest?.('a[href^="#"]');
    if (!a || a.target || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    location.replace(a.getAttribute("href"));
  });
  // Links para o próprio Hub abrem na janela inteira, não dentro do quadro.
  for (const a of document.querySelectorAll('a[href^="https://candeiatec.com.br/hub"], a[href^="../"]')) a.target = "_top";
  // Atalho "/" do Hub (Buscar tela) também funciona aqui dentro
  document.addEventListener("keydown", event => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
    try { if (parent.abrirBusca) { event.preventDefault(); parent.abrirBusca(); } } catch {}
  });
}
renderPlanilha();

// Pastas no PC: no Hub online mostra o caminho para copiar; na prévia local abre a pasta no Explorador.
async function renderPastas() {
  const target = byId("pastas-lista");
  let config, counts = {};
  try {
    const response = await fetch("pastas.json?v=6", {cache: "no-store"});
    if (!response.ok) throw new Error("sem lista");
    config = await response.json();
    if (local) {
      const extra = await fetch("/api/pastas", {cache: "no-store"});
      if (extra.ok) counts = await extra.json();
    }
  } catch {
    target.replaceChildren(element("p", "Lista de pastas indisponível."));
    return;
  }
  byId("pastas-ajuda").textContent = local
    ? "Clique em Abrir pasta para ver os arquivos no Explorador."
    : "Os arquivos ficam no PC. Copie o caminho e cole na barra do Explorador de Arquivos (Win+E).";
  const groups = config.grupos.map(group => {
    const box = element("div");
    box.append(element("h3", group.nome));
    const list = element("div", null, "grid");
    for (const folder of group.pastas) {
      if (folder.url) {   // conteúdo na nuvem: só o link
        const item = card(folder.nome, [folder.nota]);
        const open = externalLink(folder.url, "Abrir");
        open.style.display = "inline-block";
        open.style.marginTop = ".6rem";
        item.append(open);
        list.append(item);
        continue;
      }
      const path = folder.absoluto || `${config.base}\\${folder.caminho}`;
      const info = counts[folder.id];
      const lines = [path, folder.nota];
      if (info) lines.push(info.existe ? `${number.format(info.arquivos)} arquivos · último em ${info.ultimo ? dateLabel(info.ultimo) : "—"}` : "Pasta não encontrada");
      if (info?.partes?.length) lines.push(info.partes.map(part => `${part.rotulo}: ${number.format(part.arquivos)}`).join(" · "));
      const item = card(folder.nome, lines);
      const action = element("button", local ? "Abrir pasta" : "Copiar caminho");
      action.type = "button";
      action.addEventListener("click", async () => {
        try {
          if (local) {
            const response = await fetch(`/abrir-pasta/${encodeURIComponent(folder.id)}`, {method: "POST"});
            if (!response.ok) throw new Error("falhou");
            action.textContent = "Aberta no Explorador";
          } else {
            await navigator.clipboard.writeText(path);
            action.textContent = "Caminho copiado";
          }
        } catch {
          action.textContent = local ? "Não abriu" : "Copie manualmente";
        }
        setTimeout(() => { action.textContent = local ? "Abrir pasta" : "Copiar caminho"; }, 2500);
      });
      item.append(action);
      list.append(item);
    }
    box.append(list);
    return box;
  });
  target.replaceChildren(...groups);
}
renderPastas();

byId("planilha-links").replaceChildren(...Object.entries(tabs).map(([name, gid]) => externalLink(`${teamSheet}#gid=${gid}`, name)));
byId("perfil-filtro").addEventListener("change", () => data && renderAgenda());
byId("agenda-atualizar").addEventListener("click", () => {
  if (local) refreshLocal();
  else byId("atualizar").click();
});
byId("video-filtro").addEventListener("input", () => data && renderVideos());
byId("metrica-filtro").addEventListener("change", () => data && renderMetrics());
if (local) {
  byId("importar").closest("label").hidden = false;
  byId("atualizar").hidden = false;
  byId("exportar").hidden = false;
  byId("atualizar").addEventListener("click", refreshLocal);
  refreshLocal();
} else {
  connectHub();
}

function connectHub() {
  const status = byId("aviso");
  const button = byId("atualizar");
  if (!window.firebase) {
    status.textContent = "Não foi possível carregar o login do Hub.";
    return;
  }
  const auth = firebase.initializeApp({
    apiKey: "AIzaSyAdBDAmVvLfr0ng6LdiSW1yelUVYFbZB_E",
    authDomain: "corujalabs-hub.firebaseapp.com",
    projectId: "corujalabs-hub",
    appId: "1:577213021883:web:1827050ab02e4d4b58739e",
  }).auth();

  async function refreshHub(user) {
    button.disabled = true;
    status.textContent = "Carregando a última coleta da operação…";
    try {
      const token = await user.getIdToken();
      const response = await fetch(readingUrl, {
        headers: {Authorization: `Bearer ${token}`}, cache: "no-store", signal: AbortSignal.timeout(15000),
      });
      if (auth.currentUser !== user) return;
      if (response.status === 401 || response.status === 403) {
        if (data) { location.reload(); return; }
        status.textContent = "Acesso restrito. Entre no Hub com sua conta autorizada.";
      } else if (response.status === 404) {
        status.textContent = "A operação ainda aguarda a primeira coleta.";
      } else if (!response.ok) {
        throw new Error("Leitura indisponível");
      } else {
        const reading = await response.json();
        if (auth.currentUser === user) applyReading(reading, "Coleta da operação");
      }
    } catch {
      if (auth.currentUser === user) status.textContent = data
        ? "A atualização falhou. A última coleta continua visível."
        : "Não foi possível carregar a operação. Tente novamente.";
    } finally {
      button.disabled = false;
    }
  }

  button.addEventListener("click", () => auth.currentUser && refreshHub(auth.currentUser));
  auth.onAuthStateChanged(user => {
    if (data) { location.reload(); return; }
    button.hidden = !user;
    if (user) refreshHub(user);
    else {
      const login = element("a", "Abrir login do Hub");
      login.href = "../";
      status.replaceChildren("Entre no Hub para ver os dados da operação. ", login);
    }
  });
  window.addEventListener("pagehide", event => {
    if (event.persisted && data) document.querySelector("main").hidden = true;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });
}

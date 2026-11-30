"""Prévia privada do Hub. Serve somente em loopback e não altera as fontes."""

import argparse
import json
import mimetypes
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "hub" / "operacao"
BRT = timezone(timedelta(hours=-3))
PROJECTS = {
    "planner-organiza": "Planner Organiza",
    "meu-studio-em-dia": "Meu Studio em Dia",
    "enxoval-em-dia": "Enxoval em Dia",
    "multiplicamente": "MultiplicaMente",
    "frei-miguel-lucero": "Frei Miguel Lucero",
}
STATIC = {"index.html", "operacao.css", "operacao.js", "pastas.json"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def date_key(value):
    return datetime.strptime(value, "%d/%m/%Y %H:%M").strftime("%Y-%m-%d %H:%M")


def read_profiles(raw):
    items = []
    for line in raw.splitlines():
        if line.startswith("- "):
            name, links = line[2:].split(": ", 1)
            networks = dict(pair.split("=", 1) for pair in links.split(", ") if "=" in pair)
            items.append({"profile": name, "networks": networks})
    return items


def read_schedule(raw):
    items = []
    for line in raw.splitlines():
        if not line.startswith("- "):
            continue
        date, profile, networks, media, _, job, file = line[2:].split(" | ", 6)
        items.append({
            "at": date_key(date.removesuffix(" (Brasília)")),
            "profile": profile,
            "network": networks,
            "media": media,
            "job": job.removeprefix("job "),
            "file": file,
        })
    return items


def read_history(raw, today):
    items = []
    profile = None
    for line in raw.splitlines():
        if line.startswith("- "):
            profile = line[2:].split(": ", 1)[0]
        if line.startswith("    ") and profile:
            date, network, status, media, url = line.lstrip().split(" | ", 4)
            if date != "?":
                stamp = datetime.strptime(f"{date[:5]}/{today.year} {date[6:]}", "%d/%m/%Y %H:%M")
                if stamp.date() > today:
                    stamp = stamp.replace(year=stamp.year - 1)
                date = stamp.strftime("%Y-%m-%d %H:%M")
            items.append({
                "at": date, "profile": profile, "network": network,
                "status": "Publicado" if status == "ok" else "Falhou",
                "error": status.removeprefix("FALHOU: ") if status.startswith("FALHOU: ") else None,
                "media": media, "url": url,
            })
    return sorted(items, key=lambda item: item["at"], reverse=True)


class LocalSources:
    def __init__(self, shared):
        self.shared = shared.resolve()
        self.company = self.shared / "candeia-tec"
        self.lock = Lock()
        self.cached = None
        self.cached_at = 0
        self.videos = {}

    def run(self, script, args=()):
        env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
        result = subprocess.run(
            [sys.executable, "-I", str(self.company / "ferramentas" / script), *args],
            env=env, capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=45, check=True,
        )
        return result.stdout

    def parse_source(self, output, heading, parser, failures, label):
        try:
            raw = output.result()
            if not raw.startswith(heading):
                raise ValueError("Resposta inesperada")
            return parser(raw)
        except (OSError, ValueError, subprocess.SubprocessError):
            failures.append(label)
            return None

    def inventory(self):
        project_path = self.shared / "estudio-animado" / "projetos"
        folders = [
            (label, project_path / key / "videos-prontos", "*.mp4")
            for key, label in PROJECTS.items()
        ]
        folders.append(("Clara Organiza", self.company / "clara-organiza" / "out", "clara_*_v*.mp4"))
        files = []
        for label, folder, pattern in folders:
            for path in folder.glob(pattern):
                if path.is_file() and path.resolve().is_relative_to(folder.resolve()):
                    modified = datetime.fromtimestamp(path.stat().st_mtime, BRT)
                    files.append((modified, label, path.resolve()))
        files.sort(reverse=True)
        paths = {}
        rows = []
        for modified, label, path in files:
            key = sha256(str(path.relative_to(self.shared)).encode()).hexdigest()[:24]
            paths[key] = path
            rows.append({
                "date": modified.isoformat(timespec="minutes"), "brand": label,
                "name": path.name, "id": key,
            })
        self.videos = paths
        return rows

    def recent_file(self, folder, pattern, errors, label):
        for path in sorted(folder.glob(pattern), reverse=True):
            try:
                return read_json(path)
            except (OSError, ValueError):
                continue
        errors.append(label)
        return {}

    def owner_decisions(self, errors):
        path = self.shared / "direcao-geral" / "pendencias-ceo.md"
        try:
            lines = path.read_text(encoding="utf-8-sig").splitlines()
            updated = datetime.fromtimestamp(path.stat().st_mtime, BRT)
        except OSError:
            errors.append("Decisões do CEO")
            return None
        return {
            "items": [line[2:].strip() for line in lines if line.startswith("- ") and line[2:].strip()],
            "updated": updated.isoformat(timespec="minutes"),
        }

    def folders(self):
        """Pastas de hub/operacao/pastas.json, só dentro de Shared: {id: Path}."""
        # "absoluto" vale só para pastas escritas no próprio pastas.json do repositório.
        found = {}
        for group in read_json(PAGE / "pastas.json").get("grupos", []):
            for item in group.get("pastas", []):
                if item.get("absoluto"):
                    path = Path(item["absoluto"]).resolve()
                elif not item.get("caminho"):
                    continue   # link externo (url), não é pasta
                else:
                    path = (self.shared / item["caminho"].replace("\\", "/")).resolve()
                    if not path.is_relative_to(self.shared):
                        continue
                found[item["id"]] = (path, item.get("contar", []))
        return found

    def folder_counts(self):
        counts = {}
        for key, (path, patterns) in self.folders().items():
            if not path.is_dir():
                counts[key] = {"existe": False}
                continue
            files = [item for item in path.rglob("*") if item.is_file() and "__pycache__" not in item.parts]
            newest = max((item.stat().st_mtime for item in files), default=None)
            counts[key] = {
                "existe": True, "arquivos": len(files),
                "ultimo": datetime.fromtimestamp(newest, BRT).isoformat(timespec="minutes") if newest else None,
                "partes": [
                    {"rotulo": rule["rotulo"], "arquivos": sum(1 for item in path.glob(rule["padrao"]) if item.is_file())}
                    for rule in patterns
                ],
            }
        return counts

    def saved_agenda(self, now):
        """agenda.json da rotina, se tiver até 60 min. Senão, a prévia consulta o Upload-Post na hora."""
        try:
            saved = read_json(self.shared / "direcao-geral" / "agenda" / "agenda.json")
            age = now - datetime.fromisoformat(saved["agendaGenerated"])
            if timedelta(0) <= age <= timedelta(minutes=60) and isinstance(saved.get("agenda"), list) \
                    and isinstance(saved.get("history"), list):
                return saved
        except (OSError, ValueError, KeyError, TypeError):
            pass
        return None

    def snapshot(self):
        with self.lock:
            if self.cached and time.monotonic() - self.cached_at < 120:
                return self.cached
            now = datetime.now(BRT)
            errors = []
            # Agenda e histórico: arquivo gravado a cada 15 min pela rotina (agenda_upload_post.py).
            saved = self.saved_agenda(now)
            with ThreadPoolExecutor(max_workers=3) as pool:
                profiles = pool.submit(self.run, "uploadpost_perfis.py")
                profile_rows = self.parse_source(profiles, "Perfis no", read_profiles, errors, "Perfis")
                if saved:
                    agenda_rows, history_rows = saved["agenda"], saved["history"]
                else:
                    agenda = pool.submit(self.run, "uploadpost_agendados.py")
                    history = pool.submit(self.run, "uploadpost_historico.py", ("--detalhe", "60"))
                    agenda_rows = self.parse_source(agenda, "Agendados no", read_schedule, errors, "Agenda")
                    history_rows = self.parse_source(
                        history, "Histórico do", lambda data: read_history(data, now.date()), errors, "Histórico"
                    )
            metric = self.recent_file(
                self.company / "analista" / "metricas", "????-??-??.json", errors, "Métricas de posts"
            )
            money = self.recent_file(
                self.shared / "direcao-geral" / "relatorios-diarios",
                ".dinheiro-????-??-??.json", errors, "Relatório financeiro",
            )
            catalog = read_json(ROOT / "apps" / "catalogo.json")
            metrics = []
            for row in metric.get("classificados_7d", []):
                if row.get("metricas_ok"):
                    metrics.append({key: row.get(key) for key in (
                        "perfil", "rede", "titulo", "publicado_brt", "views",
                        "alcance", "alcance_base", "compartilhamentos", "salvamentos", "classe", "url",
                    )})
            products = [
                {key: app.get(key) for key in ("nome", "slug", "status", "playStatus", "appleStatus")}
                for app in catalog.get("apps", []) if app.get("nome") in PROJECTS.values()
            ]
            sources = money.get("fontes", {})
            self.cached = {
                "generated": now.isoformat(timespec="minutes"),
                "profiles": profile_rows, "agenda": agenda_rows, "history": history_rows,
                "agendaGenerated": saved["agendaGenerated"] if saved else now.isoformat(timespec="minutes"),
                "historyHours": saved.get("historyHours") if saved else None,
                "videos": self.inventory(), "metrics": metrics, "metricsDate": metric.get("data"),
                "products": products, "catalogDate": catalog.get("atualizado"),
                "decisions": self.owner_decisions(errors),
                "moneyDate": money.get("hoje"),
                "campaigns": sources.get("meta", {}).get("mes", {}),
                "sales": {
                    name: sources[name].get("hoje_total")
                    for name in ("kiwify", "stripe") if sources.get(name, {}).get("ok")
                },
                "unavailable": errors,
            }
            self.cached_at = time.monotonic()
            return self.cached


class PreviewHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/api/operacao":
            try:
                body = json.dumps(self.server.sources.snapshot(), ensure_ascii=False).encode("utf-8")
            except (OSError, ValueError):
                self.send_error(503, "Dados locais indisponiveis")
                return
            self.respond(200, "application/json; charset=utf-8", len(body))
            self.wfile.write(body)
            return
        if path == "/api/pastas":
            try:
                body = json.dumps(self.server.sources.folder_counts(), ensure_ascii=False).encode("utf-8")
            except (OSError, ValueError, KeyError):
                self.send_error(503, "Pastas indisponiveis")
                return
            self.respond(200, "application/json; charset=utf-8", len(body))
            self.wfile.write(body)
            return
        name = path.removeprefix("/")
        if not name or name in STATIC:
            file = PAGE / (name or "index.html")
            content = file.read_bytes()
            mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
            self.respond(200, f"{mime}; charset=utf-8", len(content))
            self.wfile.write(content)
            return
        if path.startswith("/video/"):
            file = self.server.sources.videos.get(path.removeprefix("/video/"))
            if file and file.is_file():
                with file.open("rb") as stream:
                    self.send_video(stream, file.stat().st_size)
                return
        self.send_error(404)

    def do_POST(self):
        # Só a própria prévia pode pedir: mesmo Host e mesma Origin (bloqueia outros sites).
        own = f"127.0.0.1:{self.server.server_port}"
        if self.headers.get("Host") != own or self.headers.get("Origin") != f"http://{own}":
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path.startswith("/abrir-pasta/"):
            folder = self.server.sources.folders().get(path.removeprefix("/abrir-pasta/"), (None,))[0]
            if folder and folder.is_dir() and hasattr(os, "startfile"):
                os.startfile(folder)
                body = b'{"ok": true}'
                self.respond(200, "application/json; charset=utf-8", len(body))
                self.wfile.write(body)
                return
        self.send_error(404)

    def respond(self, status, mime, length, headers=()):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        for key, value in headers:
            self.send_header(key, value)
        self.end_headers()

    def send_video(self, stream, size):
        start, end = 0, size - 1
        headers = [("Accept-Ranges", "bytes")]
        request_range = self.headers.get("Range")
        if request_range:
            match = re.fullmatch(r"bytes=(\d+)-(\d*)", request_range)
            if not match:
                self.respond(416, "video/mp4", 0, [("Content-Range", f"bytes */{size}")])
                return
            start = int(match[1])
            end = min(int(match[2]), end) if match[2] else end
            if start > end:
                self.respond(416, "video/mp4", 0, [("Content-Range", f"bytes */{size}")])
                return
            headers.append(("Content-Range", f"bytes {start}-{end}/{size}"))
        length = end - start + 1
        self.respond(206 if request_range else 200, "video/mp4", length, headers)
        stream.seek(start)
        while length:
            chunk = stream.read(min(length, 65536))
            if not chunk:
                break
            try:
                self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError):
                break
            length -= len(chunk)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shared", type=Path, default=Path.home() / "OpenBot" / "Shared")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--resumo", action="store_true", help="Confere as fontes e imprime somente contagens.")
    args = parser.parse_args()
    sources = LocalSources(args.shared)
    if args.resumo:
        data = sources.snapshot()
        print(json.dumps({
            key: len(data[key]) if data[key] is not None else None
            for key in ("profiles", "agenda", "history", "videos", "metrics", "products", "campaigns")
        }))
        print("Fontes indisponíveis:", ", ".join(data["unavailable"]) or "nenhuma na coleta local")
        return
    with ThreadingHTTPServer(("127.0.0.1", args.port), PreviewHandler) as server:
        server.sources = sources
        print(f"Prévia local: http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()

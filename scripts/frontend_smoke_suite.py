#!/usr/bin/env python3
"""Prueba de humo HTTP para el frontend y la API de Kotoduo."""

import argparse
import json
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import re


class CheckFailure(Exception):
    """Un check de la suite no paso."""


@dataclass
class Result:
    id: str
    nombre: str
    alcance: str
    estado: str
    detalle: str


def fetch(base_url: str, path: str, timeout: float = 5.0) -> tuple[int, bytes]:
    url = f"{base_url.rstrip('/')}/{path.lstrip('/')}"
    try:
        with urlopen(url, timeout=timeout) as response:
            return response.status, response.read()
    except HTTPError as error:
        return error.code, error.read()
    except (URLError, TimeoutError) as error:
        raise CheckFailure(f"No se pudo consultar {url}: {error}") from error


def fetch_json(base_url: str, path: str, method: str = "GET",
               payload: dict | None = None, timeout: float = 5.0) -> tuple[int, object]:
    url = f"{base_url.rstrip('/')}/{path.lstrip('/')}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = Request(
        url,
        data=data,
        method=method,
        headers={"Accept": "application/json", "Content-Type": "application/json"}
        if data is not None else {"Accept": "application/json"},
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        body = error.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"body": body}
        return error.code, parsed
    except (URLError, TimeoutError) as error:
        raise CheckFailure(f"No se pudo consultar {url}: {error}") from error


def require_status(status: int, expected: int, etiqueta: str) -> None:
    if status != expected:
        raise CheckFailure(f"{etiqueta}: se esperaba HTTP {expected}, recibido HTTP {status}")


def check_home(base_url: str, _timeout: float) -> str:
    status, body = fetch(base_url, "/", _timeout)
    require_status(status, 200, "Pagina principal")
    html = body.decode("utf-8", errors="replace")
    if "<title>Kotoduo | Producción</title>" not in html:
        raise CheckFailure("La pagina no contiene el titulo esperado")
    if 'id="root"' not in html:
        raise CheckFailure("Falta el contenedor React #root")
    return "HTML principal y contenedor React encontrados"


def check_frontend_entry(base_url: str, _timeout: float) -> str:
    status, body = fetch(base_url, "/", _timeout)
    require_status(status, 200, "Entrada frontend")
    html = body.decode("utf-8", errors="replace")

    if "/src/main.tsx" in html:
        status, app_body = fetch(base_url, "/src/App.tsx", _timeout)
        require_status(status, 200, "Modulo App")
        content = app_body.decode("utf-8", errors="replace")
    else:
        assets = re.findall(r'<script[^>]+src="([^"]+\.js[^"]*)"', html)
        if not assets:
            raise CheckFailure("No se encontro el bundle JavaScript")
        content = ""
        for asset in assets:
            status, asset_body = fetch(base_url, asset, _timeout)
            require_status(status, 200, f"Bundle {asset}")
            content += asset_body.decode("utf-8", errors="replace")

    required = ("Operario de taller", "Encargado de producción", "ADMIN_OPERATIVO")
    missing = [marker for marker in required if marker not in content]
    if missing:
        raise CheckFailure(f"Faltan elementos de la app: {', '.join(missing)}")
    return "Perfiles y componente de acceso encontrados"


def check_styles(base_url: str, _timeout: float) -> str:
    status, body = fetch(base_url, "/", _timeout)
    require_status(status, 200, "Pagina para estilos")
    html = body.decode("utf-8", errors="replace")

    if "/src/style.css" in html:
        status, styles_body = fetch(base_url, "/src/style.css", _timeout)
        require_status(status, 200, "Hoja de estilos")
        styles = styles_body.decode("utf-8", errors="replace")
    else:
        stylesheets = re.findall(r'<link[^>]+href="([^"]+\.css[^"]*)"', html)
        if not stylesheets:
            raise CheckFailure("No se encontro la hoja de estilos")
        styles = ""
        for stylesheet in stylesheets:
            status, styles_body = fetch(base_url, stylesheet, _timeout)
            require_status(status, 200, f"CSS {stylesheet}")
            styles += styles_body.decode("utf-8", errors="replace")

    required = (".login-page", ".credential-list", ".persona-admin_operativo", ".app-shell")
    missing = [selector for selector in required if selector not in styles]
    if missing:
        raise CheckFailure(f"Faltan estilos: {', '.join(missing)}")
    return "Estilos de acceso y panel encontrados"


def check_spa_fallback(base_url: str, _timeout: float) -> str:
    status, body = fetch(base_url, "/ordenes", _timeout)
    require_status(status, 200, "Ruta SPA")
    html = body.decode("utf-8", errors="replace")
    if "<title>Kotoduo | Producción</title>" not in html or 'id="root"' not in html:
        raise CheckFailure("La ruta SPA no devolvio la aplicacion principal")
    return "Ruteo interno fallback activo"


def check_api_health(api_url: str, timeout: float) -> str:
    status, body = fetch_json(api_url, "/health", timeout=timeout)
    require_status(status, 200, "Health API")
    if not isinstance(body, dict) or body.get("status") != "ok":
        raise CheckFailure("La respuesta /health no contiene status=ok")
    return "API disponible"


def check_api_auth_required(api_url: str, timeout: float) -> str:
    status, body = fetch_json(api_url, "/api/v1/ordenes", timeout=timeout)
    require_status(status, 401, "Autenticacion requerida")
    if not isinstance(body, dict) or "error" not in body:
        raise CheckFailure("La respuesta 401 no contiene un mensaje de error")
    return "Endpoint protegido rechaza una solicitud sin token"


def check_api_validation(api_url: str, timeout: float) -> str:
    status, body = fetch_json(
        api_url,
        "/api/v1/auth/login",
        method="POST",
        payload={"email": "correo-invalido", "password": "prueba"},
        timeout=timeout,
    )
    if status != 400:
        raise CheckFailure(f"Se esperaba HTTP 400 por datos invalidos, recibido HTTP {status}")
    if not isinstance(body, dict) or "error" not in body:
        raise CheckFailure("La respuesta de validacion no contiene un mensaje de error")
    return "La API rechaza datos de login invalidos"


def show_loading(label: str, delay: float) -> None:
    frames = "|/-\\"
    steps = 8 if delay else 1
    for step in range(steps):
        frame = frames[step % len(frames)]
        progress = int((step + 1) / steps * 100)
        print(f"\r  {frame} Ejecutando {label}... {progress:3d}%", end="", flush=True)
        if delay:
            time.sleep(delay / steps)


def run_check(result_template: tuple[str, str, str], check: Callable[..., str],
              base_url: str, timeout: float, delay: float) -> Result:
    check_id, name, scope = result_template
    show_loading(f"{check_id} {name}", delay)
    try:
        detail = check(base_url, timeout)
        print(f"\r  PASS {check_id} {name}: {detail}", flush=True)
        return Result(check_id, name, scope, "PASS", detail)
    except (CheckFailure, OSError) as error:
        detail = str(error)
        print(f"\r  FAIL {check_id} {name}: {detail}", flush=True)
        return Result(check_id, name, scope, "FAIL", detail)


def write_report(path: str, results: list[Result], destination: str) -> None:
    report = {
        "proyecto": "Kotoduo",
        "destino": destination,
        "resumen": {
            "pass": sum(result.estado == "PASS" for result in results),
            "fail": sum(result.estado == "FAIL" for result in results),
            "total": len(results),
        },
        "casos": [asdict(result) for result in results],
    }
    report_path = Path(path)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Reporte JSON: {report_path}")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Ejecuta el plan de pruebas de humo HTTP de Kotoduo."
    )
    parser.add_argument("--base-url", default="http://127.0.0.1:5173",
                        help="URL del frontend (por defecto: http://127.0.0.1:5173)")
    parser.add_argument("--api-url", default="http://127.0.0.1:3000",
                        help="URL directa de la API (por defecto: http://127.0.0.1:3000)")
    parser.add_argument("--timeout", type=float, default=5.0,
                        help="Timeout HTTP en segundos (por defecto: 5)")
    parser.add_argument("--delay", type=float, default=0.25,
                        help="Tiempo visual por prueba (por defecto: 0.25)")
    parser.add_argument("--report", help="Ruta opcional para guardar el resultado JSON")
    args = parser.parse_args()
    if args.timeout <= 0:
        parser.error("--timeout debe ser mayor que cero")
    if args.delay < 0:
        parser.error("--delay no puede ser negativo")

    frontend_checks: tuple[tuple[tuple[str, str, str], Callable[..., str]], ...] = (
        (("CP-F01", "Carga de pagina principal", "Frontend"), check_home),
        (("CP-F02", "Modulo de perfiles y demo", "Frontend"), check_frontend_entry),
        (("CP-F03", "Estilos principales", "Frontend"), check_styles),
        (("CP-F04", "Fallback de ruteo SPA", "Frontend"), check_spa_fallback),
    )
    api_checks: tuple[tuple[tuple[str, str, str], Callable[..., str]], ...] = (
        (("CP-A01", "Estado de salud de API", "Backend"), check_api_health),
        (("CP-A02", "Proteccion sin autenticacion", "Backend"), check_api_auth_required),
        (("CP-A03", "Validacion de credenciales", "Backend"), check_api_validation),
    )

    print("Plan de pruebas de humo - Kotoduo")
    print(f"Frontend: {args.base_url}")
    print(f"Backend:  {args.api_url}")

    results = [
        run_check(template, check, args.base_url, args.timeout, args.delay)
        for template, check in frontend_checks
    ]
    results += [
        run_check(template, check, args.api_url, args.timeout, args.delay)
        for template, check in api_checks
    ]

    passed = sum(result.estado == "PASS" for result in results)
    failed = len(results) - passed
    print("-" * 68)
    print(f"Resultado: {passed} PASS, {failed} FAIL")
    if args.report:
        write_report(
            args.report,
            results,
            f"frontend={args.base_url}; api={args.api_url}",
        )
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

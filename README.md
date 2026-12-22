# Sistema de gestión y trazabilidad de producción Kotoduo

Aplicación con React/Vite, API Express/TypeScript, PostgreSQL 16 y MongoDB 7. El backend usa consultas parametrizadas, validación Zod, Argon2id, JWT y eventos de auditoría con encadenamiento SHA-256.

## Requisitos

- Docker Desktop con el complemento `docker compose`.
- Puertos locales `3000`, `5173`, `5432` y `27017` disponibles.

## Configuración y arranque

Desde la raíz del proyecto, crea `.env` con secretos aleatorios (no reutilices los valores demo):

```powershell
@"
POSTGRES_PASSWORD=$( [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N') )
JWT_ACCESS_SECRET=$( [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N') )
JWT_REFRESH_SECRET=$( [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N') )
FRONTEND_ORIGIN=http://localhost:5173
COOKIE_SECURE=true
"@ | Set-Content -Encoding ascii .env
```

`.env` contiene secretos y no debe subirse al repositorio. Levanta el stack:

```powershell
docker compose up --build -d
docker compose ps
docker compose logs -f backend
```

Abre `http://localhost:5173`; la interfaz usa la API mediante el proxy de Nginx. La API también responde en `http://localhost:3000/health`. Los puertos quedan enlazados a `127.0.0.1`, no a todas las interfaces de red.

`COOKIE_SECURE` controla el atributo `Secure` de la cookie de renovación y debe permanecer en `true` en producción con HTTPS. Desactivarlo para una demostración HTTP transmite credenciales y tokens sin cifrar; úsalo solo temporalmente y vuelve a `true` al cerrar la exposición.

### Acceso a una instancia EC2

Por seguridad, no se publica el login demo directamente en Internet. En tu PC Windows, crea un túnel SSH:

```powershell
ssh -i "C:\Users\david\Downloads\docker.pem" -L 5173:127.0.0.1:5173 ubuntu@54.88.118.193
```

Mientras esa terminal siga abierta, visita `http://localhost:5173`. La conexión entre tu PC y EC2 va cifrada por SSH. Configura TLS y cambia las credenciales demo antes de permitir acceso público.

### Exposición HTTP temporal para una demo

La configuración normal mantiene los puertos enlazados a localhost. Si se autoriza una demo pública temporal, publica solo Nginx en `80:80`, configura `FRONTEND_ORIGIN=http://<IP_PUBLICA>` y `COOKIE_SECURE=false`; backend y bases de datos deben permanecer sin puertos publicados. HTTP transmite contraseñas y tokens sin cifrar, y las cuentas demo tienen credenciales conocidas. No uses esta configuración para producción. Después de la demo, vuelve a `127.0.0.1:5173:80`, `FRONTEND_ORIGIN=http://localhost:5173` y `COOKIE_SECURE=true`, y recrea los servicios.

PostgreSQL inicializa el esquema y el backend inserta automáticamente los datos demo cuando arranca. Las credenciales de demostración son solo para pruebas y no deben usarse en un entorno público.

| Rol | Usuario | Contraseña |
|---|---|---|
| Operario | `operario@kotoduo.cl` | `Taller2026*` |
| Encargada | `bianca@kotoduo.cl` | `AdminKoto2026!` |
| Vendedor | `vendedor@kotoduo.cl` | `Ventas2026*` |
| Admin operativo | `rene@kotoduo.cl` | `AdminOps2026!` |
| Admin TI | `admin@kotoduo.cl` | `SecAdmin2026!` |

En la pantalla de acceso puedes elegir Operario, Encargada o Vendedor para abrir una demo interactiva sin iniciar sesión ni conectar la API. Sus órdenes e insumos son datos de muestra y los cambios solo viven durante esa sesión; usa el formulario de inicio de sesión para probar la integración real.

Usa valores distintos y aleatorios de al menos 32 caracteres para `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET`. El refresh JWT se entrega exclusivamente en una cookie `HttpOnly`, `SameSite=Strict` y, en producción, `Secure`.

## Esquema y seed manual

El esquema está en `backend/sql/init.sql`. Para ejecutar el seed manualmente sin iniciar el servicio:

```powershell
docker compose run --build --rm backend npm run seed
```

## Pruebas de humo del frontend local

Con el frontend y el backend ya iniciados, ejecuta desde la raíz:

```powershell
python .\scripts\frontend_smoke_suite.py
```

La suite CP-F01 a CP-F04 comprueba el frontend, el fallback SPA y los estilos. La suite CP-A01 a CP-A03 comprueba salud, autenticación y validación de la API. Puedes cambiar los destinos o guardar un reporte JSON:

```powershell
python .\scripts\frontend_smoke_suite.py --base-url http://127.0.0.1:5173 --api-url http://127.0.0.1:3000 --report .\smoke-report.json
```

## Pruebas de integración Jest/Supertest

Las pruebas usan una instancia y volumen PostgreSQL separados, más una base MongoDB separada (`kotoduo_audit_test`). No apuntes `MONGODB_URI` de pruebas a una base de producción ni ejecutes pruebas sobre datos operativos.

```powershell
docker compose --profile test up -d postgres-test mongodb
docker compose --profile test run --build --rm backend-tests
```

La suite cubre CP-01 (aislamiento de órdenes por operario), CP-02 (descuento y consumo en una transacción), CP-03 (403 en acciones no autorizadas), CP-04 (bloqueo tras cinco intentos), CP-05 (evento con hash SHA-256) y el caso de material aportado por el cliente.

## Prueba de carga k6 (CP-06)

Con los servicios arriba y k6 instalado:

```powershell
k6 run backend/load-test.js
```

Opcionalmente configura `BASE_URL`, `K6_EMAIL` y `K6_PASSWORD` para apuntar a otro entorno demo. El script valida el login y carga el listado de órdenes con 10 usuarios virtuales durante 30 segundos.

## Detener servicios

```powershell
docker compose down
```

Los volúmenes de datos se conservan. Para eliminarlos deliberadamente en un entorno de desarrollo:

```powershell
docker compose down --volumes
```

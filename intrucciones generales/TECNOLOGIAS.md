# Tecnologías del proyecto Kotoduo

Este documento describe las tecnologías que aparecen en el código y cómo se relacionan. La demo de roles del frontend puede ejecutarse sola; las funciones conectadas y las pruebas de integración necesitan los servicios de backend y bases de datos.

## Arquitectura

```text
Navegador
  └─ React + TypeScript + Vite
       └─ API REST de Express (TypeScript)
            ├─ PostgreSQL: usuarios, órdenes e inventario
            └─ MongoDB: eventos de auditoría

Docker Compose coordina los servicios.
Nginx sirve el frontend compilado y deriva /api al backend.
```

## Interfaz web

- **React 18 y React DOM**: interfaz de una sola página y componentes para inicio, órdenes, insumos y auditoría.
- **TypeScript**: tipado estático de componentes, modelos y llamadas del frontend.
- **Vite 5**: servidor de desarrollo y compilación para producción. La configuración incluye React y la integración PWA.
- **Tailwind CSS 3, PostCSS y Autoprefixer**: herramientas CSS del proyecto. Los estilos de la interfaz también están organizados en `frontend/src/style.css`.
- **vite-plugin-pwa**: genera el manifiesto y el service worker para capacidades de aplicación web progresiva.

La selección de Operario, Encargado y Administrador es una demo interactiva local: usa datos de ejemplo en memoria y no necesita iniciar sesión. No equivale a una sesión autenticada ni persiste los cambios.

## API y seguridad

- **Node.js y TypeScript**: entorno y lenguaje del backend. El manifiesto de backend declara Node.js `>=20 <21`.
- **Express 4**: API HTTP bajo `/api/v1`.
- **Zod**: validación estricta de cuerpos y datos recibidos por la API.
- **PostgreSQL (`pg`)**: persistencia relacional; el esquema inicial se encuentra en `backend/sql/init.sql`.
- **Mongoose y MongoDB**: almacenamiento de eventos de auditoría.
- **Argon2**: hash de contraseñas.
- **jsonwebtoken (JWT)**: tokens de acceso y renovación. La cookie de renovación se configura como `HttpOnly`.
- **Helmet, CORS y express-rate-limit**: cabeceras de seguridad, política de origen y limitación de solicitudes.
- **cookie-parser y dotenv**: lectura de cookies y configuración desde variables de entorno.

La interfaz puede abrirse sin la API, pero iniciar sesión, usar datos persistentes o probar operaciones del servidor requiere que backend y bases de datos estén disponibles.

## Ejecución y despliegue

- **Docker Compose**: define frontend, backend, PostgreSQL y MongoDB, además de servicios separados para pruebas de integración.
- **Docker**: cada servicio se construye a partir de su Dockerfile.
- **Nginx**: publica los archivos compilados del frontend y actúa como proxy de `/api/` hacia el backend.
- **Variables de entorno**: contraseñas y secretos se leen desde `.env`; no se deben subir secretos reales al repositorio.

Los pasos de configuración detallados están en el [README principal](../../README.md). En Windows, el arranque sin Docker de la demo visual es:

```powershell
Set-Location .\frontend
npm install
npm run dev -- --host 127.0.0.1
```

Luego abre `http://127.0.0.1:5173`. Este modo sirve la interfaz y sus datos de demo; no levanta por sí solo PostgreSQL, MongoDB ni la API.

## Pruebas y verificación

- **Jest, ts-jest y Supertest**: pruebas de integración del backend, configuradas en `backend/jest.config.cjs` y `backend/tests/orders.test.ts`. En el flujo de Compose usan bases de datos separadas.
- **k6**: prueba de carga definida en `backend/load-test.js`; requiere la API y una cuenta de prueba válida.
- **Python 3 estándar**: `scripts/frontend_smoke_suite.py` ejecuta pruebas HTTP de humo sobre el frontend y la API. Los casos CP-F01 a CP-F04 revisan el HTML, perfiles, estilos y fallback SPA. Los casos CP-A01 a CP-A03 revisan salud, autenticación y validación.

Ejecuta la prueba de humo desde la raíz con el frontend y el backend iniciados:

```powershell
python .\scripts\frontend_smoke_suite.py
```

También puede guardar un reporte JSON:

```powershell
python .\scripts\frontend_smoke_suite.py --report .\smoke-report.json
```

La prueba de humo confirma disponibilidad y respuestas básicas; no sustituye las pruebas de integración ni valida todas las operaciones de navegador.

## Archivos de referencia

- `frontend/package.json`: dependencias y comandos del frontend.
- `backend/package.json`: dependencias, versión de Node declarada y comandos del backend.
- `frontend/vite.config.ts`: configuración de Vite, React y PWA.
- `backend/src/app.ts`: rutas, validaciones y middleware de la API.
- `backend/sql/init.sql`: esquema relacional inicial.
- `docker-compose.yml`: servicios, puertos, volúmenes y dependencias de Compose.
- `frontend/nginx.conf`: publicación de archivos y proxy de API.

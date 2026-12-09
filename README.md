# EduForge Enterprise V8 — Plataforma SaaS Multi-Empresa, Studio Académico, SUNAFIL/ISO & Supabase Cloud Ready

Ecosistema educativo e industrial de 4 niveles diseñado en tema claro institucional por defecto (con modo oscuro opcional), listo para lanzamiento en producción en **Vercel / Netlify / Lovable Cloud (Supabase)** o en operación local (`server.ps1`), con PWA (`manifest.webmanifest`), metadatos SEO/OpenGraph y gobierno estricto de seguridad.

## Novedades EduForge Enterprise V8.1.0 (Listo para Lanzamiento)
- **Hardening Multi-Tenant y Roles (`app.js` + `api-fallback.js`)**: guardas de ruta y rol en cliente (`canAccessView`), cierre automático de sesión si cuenta o licencia B2B se suspende, aislamiento por tenant en `/api/bootstrap` (`sanitizeDbForClient`), códigos de certificado sin colisiones por DNI faltante, validación de cupones/convocatoria en checkout y cotizaciones B2B calculadas autoritativamente en servidor.
- **UX, Analítica Real y PDFs Pulidos**: buscador parcial de catálogo y certificados sin pérdida de foco/IME, temporizador de evaluación persistente en `sessionStorage`, salto de temario móvil sin alterar el hash (`button`), analítica de cohorte calculada sobre `bestScore` y `lastFeedback.id`, importación CSV RFC-4180 con comillas, tablero Master de 4 KPI en una fila sin cortes y encabezados repetidos/texto envuelto en `jsPDF`.
- **Paridad Completa Cloud (`Supabase / Lovable Cloud`)**: RPC SQL `public.eduforge_dispatch_action` completo en `supabase/migrations/001_eduforge_v8.sql`, mapeo `snake_case → camelCase` completo e impersonación Master (`auth.impersonate`) en `src/supabase-client.js`.
- **Higiene y UX de Producción**: formulario de inicio de sesión limpio (accesos rápidos ocultos solo en entorno QA/local bajo `<details>` o `?demo=1`), enlaces compartibles `?verify=CODE` y `?course=ID`, formato monetario `S/`, confirmación visual estilizada `confirmModal()`, `favicon.svg` + `manifest.webmanifest`, y IA desactivada por defecto en modo regular (habilitable desde Consola Master).
- **Aula Virtual Pro Optimizada**: las pestañas (`Materiales`, `Entregas`, `Evaluaciones`, `Tutor IA`, `Certificación`, `Comentarios`, `Mis Apuntes`) actualizan solo el panel inferior sin recargar el reproductor de video, botón **Completar y Siguiente**, compuerta previa **"Iniciar Evaluación"** con auto-envío por tiempo límite, y subida limpia de archivos con chips.
- **Seguridad y Servidor Endurecido (`server.ps1` + `api-fallback.js`)**: sanitización estricta de URLs e iframes (`sanitizeUrl`), prevención de escalada de roles en `company.addStaff`, bloqueo de automatrícula sin inscripción en aula, recálculo de totales del checkout en backend, sanitización de `/api/bootstrap`, protección ante `QuotaExceededError` y bloqueo de rutas sensibles en `server.ps1`.
- **Andamiaje Cloud Bloque 2 (`Supabase / Lovable Cloud`)**: esquema SQL completo con RLS multi-tenant y buckets Storage en `supabase/migrations/001_eduforge_v8.sql`, adaptador dual no invasivo `src/supabase-client.js`, plantilla `.env.example`, `vercel.json` y `netlify.toml`.

## Conexión Rápida a Supabase / Lovable Cloud (2 minutos)
1. Ejecuta [supabase/migrations/001_eduforge_v8.sql](supabase/migrations/001_eduforge_v8.sql) en el **SQL Editor** de tu proyecto Supabase (o deja que Lovable Cloud aplique la migración).
2. Copia `.env.example` a `.env` (o configura Variables de Entorno en Vercel/Netlify/Lovable):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Si dichas variables están vacías, EduForge continúa funcionando 100% sin fricción en modo disco local (`server.ps1`) o nube estática (`localStorage`).

## Niveles de Cuenta Preconfigurados

| Nivel | Correo de Acceso | Clave Demo | Rol y Alcance |
| :--- | :--- | :--- | :--- |
| **1. Administrador Master (Oficial)** | `cesar.nieto.ore@gmail.com` | `master2026` | Gobierno global SaaS (8 módulos): cupos máximos por empresa (`maxClients`), kill-switch de licencias, **activación de funciones de IA por empresa, por cliente individual o global B2C**, feature flags, MRR, NPS global, alertas de vencimiento, lotes B2B, matrícula manual, configuración de Motor LLM, revocación de certificados y auditoría. |
| **2. Cuenta Empresa (Enterprise)** | `empresa@volcan.pe` *(referencial)* | `demo123` | Compañía Minera Volcan (2/50 cupos activos, carga masiva CSV, alertas de recertificación, cursos In-House, Studio Académico regular por defecto y herramientas IA habilitables por el Master, White-Label, matriz de cumplimiento PDF/CSV). |
| **2. Cuenta Empresa (Tope de Cuota)** | `empresa@aesa.pe` *(referencial)* | `demo123` | AESA Infraestructura (2/2 cupos al límite para probar el bloqueo automático de licencias tanto unitario como en importación CSV y solicitud de ampliación al Master). |
| **2b. Colaborador / Docente** | `instructor@volcan.pe` *(referencial)* | `demo123` | Creación/edición de semanas, videos HD, sesiones Zoom con fecha programada, multi-materiales, revisión de entregas prácticas, analítica de cohorte CSV y evaluaciones semanales. |
| **3. Cliente / Estudiante B2C** | `estudiante@demo.pe` *(referencial)* | `demo123` | Portal completo con `Mis Cursos`, `Aula Virtual Pro 3 Zonas` (**Entregas**, **Evaluaciones**, **Tutor IA & Flashcards** cuando la IA está activa, **Certificación** PDF+QR y encuesta NPS 1–5★), `Mis Pedidos`, `Mis Certificados` con vigencia y bóveda externa SHA-256, y `Mi Perfil`. |
| **3. Cliente / Trabajador B2B** | `cliente@volcan.pe` *(referencial)* | `demo123` | Trabajador corporativo con acceso directo por convenio empresarial Volcan y alerta de recertificación próxima en su certificado. |

## Estructura Modular V7
- `index.html` & `styles.css`: Sistema de diseño claro institucional con modo oscuro opcional, `qrcode-generator@1.4.4` CDN y modal overlay limpio sobre reproductores de video.
- `database.json`: Base de datos relacional en JSON con empresas, planes, 6 programas completos, evaluaciones mixtas, flashcards, matrículas, **entregas (`submissions`)**, **reseñas NPS (`reviews`)**, certificados con `fechaVencimiento`, bitácora de auditoría y ajustes de motor IA (`settings.llm`).
- `api-fallback.js` & `server.ps1`: Motor transaccional unificado (`eduforge_v7_cloud_db` en `localStorage` cloud / `database.json` en disco local `http://localhost:3000`).
- `src/llm-engine.js`: Motor híbrido IA (`expert-local` sin costo + proveedores Live configurables `gemini` / `openai` / `deepseek` / `openrouter`).
- `src/state.js` & `src/pdf-generators.js`: Estado reactivo, helpers (`getCertValidity`, `getCourseRatingStats`, `exportRowsToCSV`) y generadores `jsPDF` con QR ISO estándar y `?verify=` deep-link.
- `src/public-views.js`: Portal Público Abierto (Catálogo con calificación ★, Ficha de Curso con Opiniones Verificadas, Nosotros & Planes B2B, Validador Criptográfico con vigencia y Registro).
- `src/student-views.js`: Portal Cliente / Estudiante y Aula Virtual Pro (Entregas prácticas, Evaluaciones, Tutor IA opcional, Encuesta NPS 5★ y Certificados con semáforo de vigencia).
- `src/company-views.js`: Portal Corporativo y Studio Académico Pro (Importación masiva CSV, exportación CSV de cumplimiento, Revisión de Entregas Prácticas y Analítica de Cohorte & Acta CSV).
- `src/master-views.js`: Consola de Gobierno SaaS de 8 módulos del Administrador Master (NPS global, entregas pendientes, vigencia CIP y control granular de IA).

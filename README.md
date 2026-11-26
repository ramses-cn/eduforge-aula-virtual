# EduForge Enterprise V7 — Plataforma SaaS Multi-Empresa, Studio Académico, SUNAFIL/ISO & Aula Virtual Pro

Ecosistema educativo e industrial de 4 niveles diseñado en tema claro institucional por defecto (con modo oscuro opcional), listo para operación local (`server.ps1`), despliegue estático Vite y edición visual en **Lovable** vía GitHub.

## Novedades Clave EduForge Enterprise V7 (Bloque 1)
- **QR Escaneable ISO + Deep-Link Público (`?verify=CODE`)**: los certificados PDF generan un código QR estándar (`qrcode-generator`) que enlaza directo al validador público (`index.html?verify=CODIGO`), validando autenticidad y vigencia automáticamente al abrir la URL.
- **Carga Masiva de Personal B2B por CSV**: plantilla descargable e importador CSV en vivo (`company.bulkAddClients`) en el portal de empresa, respetando estrictamente el tope `maxClients` asignado por el Master.
- **Vigencia Anual y Alertas de Recertificación (SUNAFIL / ISO)**: campo `fechaVencimiento` en certificados emitidos y semáforo automático (`Vigente`, `Por vencer (Xd)`, `Vencido`, `Revocado`) en Empresa, Master, Validador QR y Mis Certificados.
- **Entregas Prácticas y Revisión Docente**: pestaña **Entregas** en el Aula Virtual Pro (`student.submitAssignment`) y modal **Revisión de Entregas Prácticas** (`course.gradeSubmission`) con calificación 0–20 y retroalimentación en el Studio Académico.
- **Analítica de Cohorte, Preguntas Críticas y Actas CSV**: botón **Exportar Excel / CSV** en Cumplimiento B2B y modal **Analítica & Acta CSV** con tasa de aprobación, promedio real, NPS, preguntas con mayor error y descarga CSV (`exportRowsToCSV`).
- **Encuestas NPS Verificadas (1–5★)**: valoración de egresados desde la pestaña **Certificación** (`student.submitReview`) visible en Catálogo y Ficha del Curso (`Opiniones Verificadas de Egresados`).

## Niveles de Cuenta Preconfigurados

| Nivel | Correo de Acceso | Clave Demo | Rol y Alcance |
| :--- | :--- | :--- | :--- |
| **1. Administrador Master (Oficial)** | `cesar.nieto.ore@gmail.com` | `IPG#Master2026!` | Gobierno global SaaS (8 módulos): cupos máximos por empresa (`maxClients`), kill-switch de licencias, **activación de funciones de IA por empresa, por cliente individual o global B2C**, feature flags, MRR, NPS global, alertas de vencimiento, lotes B2B, matrícula manual, configuración de Motor LLM, revocación de certificados y auditoría. |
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

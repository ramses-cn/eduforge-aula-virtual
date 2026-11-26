# EduForge Enterprise V6 — Plataforma SaaS Multi-Empresa, Studio Académico IA & Aula Virtual Pro

Ecosistema educativo e industrial de 4 niveles diseñado en tema claro institucional por defecto (con modo oscuro opcional), listo para operación local (`server.ps1`), despliegue estático Vite y edición visual en **Lovable** vía GitHub.

## Niveles de Cuenta Preconfigurados

| Nivel | Correo de Acceso | Clave Demo | Rol y Alcance |
| :--- | :--- | :--- | :--- |
| **1. Administrador Master (Oficial)** | `cesar.nieto.ore@gmail.com` | `master2026` | Gobierno global SaaS (8 módulos): cupos máximos por empresa (`maxClients`), kill-switch de licencias, **activación de funciones de IA por empresa, por cliente individual o global B2C**, feature flags, MRR, conciliación de pedidos, lotes B2B, matrícula manual, configuración de Motor LLM, revocación de certificados, modo supervisión (*"Ver como..."*) y auditoría. |
| **2. Cuenta Empresa (Enterprise)** | `empresa@volcan.pe` *(referencial)* | `demo123` | Compañía Minera Volcan (2/50 cupos activos, cursos In-House, Studio Académico regular por defecto y herramientas IA habilitables por el Master, White-Label, matriz de cumplimiento PDF). |
| **2. Cuenta Empresa (Tope de Cuota)** | `empresa@aesa.pe` *(referencial)* | `demo123` | AESA Infraestructura (2/2 cupos al límite para probar el bloqueo automático de licencias y solicitud de ampliación al Master). |
| **2b. Colaborador / Docente** | `instructor@volcan.pe` *(referencial)* | `demo123` | Creación/edición de semanas, videos HD, sesiones Zoom con fecha programada, multi-materiales, guías de estudio IA y evaluaciones semanales. |
| **3. Cliente / Estudiante B2C** | `estudiante@demo.pe` *(referencial)* | `demo123` | Portal completo con `Mis Cursos`, `Aula Virtual Pro 3 Zonas` (7 pestañas incluyendo **Evaluaciones mixtas Bloom + Rúbrica LLM**, temporizador + proctoring y **Tutor IA & Flashcards**), `Mis Pedidos` (`#000206` PDF), `Mis Certificados` CIP con matriz QR y bóveda externa SHA-256, y `Mi Perfil`. |
| **3. Cliente / Trabajador B2B** | `cliente@volcan.pe` *(referencial)* | `demo123` | Trabajador corporativo con acceso directo por convenio empresarial Volcan. |

## Estructura Modular V6
- `index.html` & `styles.css`: Sistema de diseño claro institucional con modo oscuro opcional y cinta de supervisión Master.
- `database.json`: Base de datos relacional en JSON con empresas, planes, 6 programas completos, evaluaciones mixtas (opción múltiple + caso abierto LLM), flashcards, matrículas, pedidos, cotizaciones, certificados CIP, bitácora de auditoría y ajustes de motor IA (`settings.llm`).
- `api-fallback.js` & `server.ps1`: Motor transaccional unificado que persiste en disco (`database.json`) en local (`http://localhost:3000`) y en `localStorage` en entornos cloud/Vite/Lovable (`http://localhost:8080`).
- `src/llm-engine.js`: Motor híbrido IA (`expert-local` sin costo + proveedores Live configurables `gemini` / `openai` / `deepseek` / `openrouter`) para generar sílabos completos, bancos de preguntas Bloom + casos LLM, calificación por rúbrica, guías de estudio con flashcards y Tutor IA del aula.
- `src/state.js` & `src/pdf-generators.js`: Estado reactivo y generadores `jsPDF` (Certificados CIP con matriz QR visual, Comprobantes de Pedido, Cotizaciones B2B y Reportes de Auditoría SUNAFIL/ISO).
- `src/public-views.js`: Portal Público Abierto (Catálogo 5 filtros, Ficha de Curso, Nosotros & Planes B2B, Validador Criptográfico, Login/Registro y Checkout).
- `src/student-views.js`: Portal Cliente / Estudiante y Aula Virtual Pro de 3 zonas (Materiales múltiples, Evaluaciones con temporizador/proctoring/rúbrica IA y Tutor IA & Flashcards).
- `src/company-views.js`: Portal Corporativo y Studio Académico Pro (creación/duplicación/eliminación de cursos Global o In-House, estructura IA, semanas, gestor multi-material y constructor de evaluaciones LLM).
- `src/master-views.js`: Consola de Gobierno SaaS de 8 módulos del Administrador Master (incluyendo Motor LLM Global y Matrícula Manual).

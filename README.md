# EduForge Enterprise V5 — Plataforma SaaS Multi-Empresa & Aula Virtual Pro

Ecosistema educativo e industrial de 4 niveles diseñado en tema claro institucional por defecto, listo para operación local (`server.ps1`), despliegue estático y edición visual en **Lovable** vía GitHub.

## Niveles de Cuenta Preconfigurados

| Nivel | Correo de Acceso | Rol y Alcance |
| :--- | :--- | :--- |
| **1. Administrador Master (Oficial)** | `cesar.nieto.ore@gmail.com` | Gobierno global SaaS (8 módulos): control de cupos máximos de clientes por empresa (`maxClients`), kill-switch de licencias, feature flags, MRR, conciliación de pedidos, aprobación automática de lotes B2B, revocación de certificados, modo supervisión en vivo (*"Ver como..."*) y auditoría. |
| **2. Cuenta Empresa (Enterprise)** | `empresa@volcan.pe` *(referencial)* | Compañía Minera Volcan (2/50 cupos activos, cursos In-House, White-Label, matriz de cumplimiento PDF). |
| **2. Cuenta Empresa (Tope de Cuota)** | `empresa@aesa.pe` *(referencial)* | AESA Infraestructura (2/2 cupos al límite para probar el bloqueo automático de licencias y solicitud de ampliación al Master). |
| **2b. Colaborador / Docente** | `instructor@volcan.pe` *(referencial)* | Carga de clases grabadas, sesiones Zoom en vivo y materiales descargables. |
| **3. Cliente / Estudiante B2C** | `estudiante@demo.pe` *(referencial)* | Portal completo con `Mis Cursos`, `Aula Virtual Pro 3 Zonas` (6 pestañas + evaluaciones semanales), `Mis Pedidos` (`#000206` PDF), `Mis Certificados` CIP + Bóveda Externa SHA-256 y `Mi Perfil` con DNI. |
| **3. Cliente / Trabajador B2B** | `cliente@volcan.pe` *(referencial)* | Trabajador corporativo con acceso directo por convenio empresarial. |

## Estructura Modular V5
- `index.html` & `styles.css`: Sistema de diseño claro institucional con modo oscuro opcional y cinta de supervisión Master.
- `database.json`: Base de datos relacional en JSON con empresas, planes, 6 programas completos, matrículas, pedidos, cotizaciones, certificados CIP y bitácora de auditoría.
- `api-fallback.js` & `server.ps1`: Motor transaccional unificado que persiste en disco (`database.json`) en local (`http://localhost:3000`) y en `localStorage` en entornos cloud/Vite/Lovable (`http://localhost:8080`).
- `src/state.js` & `src/pdf-generators.js`: Estado reactivo y generadores `jsPDF` (Certificados CIP, Comprobantes de Pedido, Cotizaciones B2B y Reportes de Auditoría SUNAFIL/ISO).
- `src/public-views.js`: Portal Público Abierto (Catálogo 5 filtros, Ficha de Curso, Nosotros & Planes B2B, Validador Criptográfico, Login/Registro y Checkout).
- `src/student-views.js`: Portal Cliente / Estudiante y Aula Virtual Pro de 3 zonas.
- `src/company-views.js`: Portal Corporativo para Cuentas Empresas y Colaboradores.
- `src/master-views.js`: Consola de Gobierno SaaS de 8 módulos del Administrador Master.

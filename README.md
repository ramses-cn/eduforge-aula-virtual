# EduForge Enterprise V4 — Aula Virtual & Consola SaaS B2B

Plataforma integral de capacitación industrial especializada (SSOMAC, Ambiental, Calidad) con arquitectura multi-empresa (B2B SaaS), tema claro premium por defecto, motor financiero multi-divisa y emisión de certificados verificados con hash SHA-256.

## Cuentas Demo Preconfiguradas
- **Estudiante B2B (Minera Volcan)**: `psico.csar@gmail.com`
- **Súper Administrador SaaS**: `jose.saucedo@gmail.com`
- **Colaborador Académico (Content Loader)**: `maria.lopez@eduforge.com`

## Módulos Principales
1. **Aula Virtual Interactiva**: Reproductor de clases grabadas y sesiones en vivo, control de progreso por lección, recursos descargables y foro de comentarios/respuestas.
2. **Motor de Evaluaciones y Certificados PDF**: Examen final con calificación automática, control de intentos y generación de certificados PDF con firma criptográfica (`jsPDF`) + validador público.
3. **Portafolio del Estudiante**: Bóveda para certificados oficiales de EduForge y carga de diplomas externos.
4. **Consola Súper Admin B2B (6 Pestañas)**:
   - **Empresas & Planes**: Configuración de planes SaaS, colores corporativos dinámicos y permisos por organización.
   - **Cursos & Precios**: Gestión de catálogo, instructores, enlaces de WhatsApp y brochures.
   - **Cupones**: Creación y baja de cupones porcentuales (`IPG50`, `IPGFREE`).
   - **Cotizaciones B2B**: Solicitud de lotes de licencias con descuentos por volumen y descarga de propuestas comerciales formales en PDF.
   - **Finanzas & Cyber**: Multi-moneda (`PEN`, `USD`, `EUR`), desglose de impuestos (`IGV`) en checkout y campañas de descuento global.
   - **Colaboradores**: Gestión de accesos y roles del equipo académico.

## Ejecución
- **Modo Servidor Local PowerShell**: `powershell -ExecutionPolicy Bypass -File server.ps1` (`http://localhost:3000`)
- **Modo Web / Vite / Lovable**: `npm run dev` (cuenta con interceptor autónomo `api-fallback.js` sincronizado con `database.json` y `localStorage`).

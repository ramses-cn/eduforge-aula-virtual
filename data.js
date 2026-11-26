// Data Management and LocalStorage Persistency for EduForge

const DEFAULT_COURSE = {
  id: "6b1f8a01-8dd5-46f9-ab66-78f7d17a1983",
  slug: "supervisor-ssomac-seguridad-salud-ocupacional-medio-ambiente-y-calidad",
  titulo: "Supervisor SSOMAC (Seguridad, Salud Ocupacional, Medio Ambiente y Calidad)",
  descripcion: "El curso de SSOMAC brinda una formación integral para gestionar de manera eficiente la seguridad, la salud ocupacional, el medio ambiente y la calidad dentro de las organizaciones. Su propósito es desarrollar competencias para identificar peligros, evaluar riesgos, prevenir accidentes laborales, proteger el medio ambiente y asegurar el cumplimiento de la normativa vigente.",
  categoria: "Seguridad",
  miniatura: "https://images.unsplash.com/photo-1581092918056-0c4c3acd3789?auto=format&fit=crop&q=80&w=600",
  profesor: {
    nombre: "Ing. José",
    apellido: "Saucedo Vergara",
    avatar: "JS",
    telefono: "923944313"
  },
  whatsappGroup: "https://rebrand.ly/ssomacipg",
  brochure: "https://rebrand.ly/ipgssomacjl-01",
  modulos: [
    {
      id: "mod-1",
      titulo: "SEMANA 01: Fundamentos y Gestión de Seguridad",
      orden: 0,
      lecciones: [
        {
          id: "lec-1-1",
          titulo: "LECCIÓN 01: Fundamentos de SSOMAC",
          contenido: "En esta lección aprenderás los conceptos clave que componen el marco de SSOMAC. Revisaremos los pilares de la Seguridad, Salud Ocupacional, Medio Ambiente y la Calidad en el ámbito empresarial e industrial.",
          orden: 0,
          video_url: "https://www.youtube.com/embed/uPCbjEoV2Jc",
          completada: false,
          recursos: [
            { id: "rec-1", nombre: "Manual de Fundamentos SSOMAC.pdf", url: "https://drive.google.com/drive/folders/1rN8tvdOvNz1ifzLofTyZSuMCH_XwMQTU", tipo: "pdf" }
          ]
        },
        {
          id: "lec-1-2",
          titulo: "LECCIÓN 02: Seguridad en el Trabajo – IPERC",
          contenido: "La identificación de Peligros, Evaluación de Riesgos y Medidas de Control (IPERC) es el núcleo de la prevención de accidentes. Veremos cómo llenar una matriz IPERC de forma práctica.",
          orden: 1,
          video_url: "https://www.youtube.com/embed/6AvmEgB8QDA",
          completada: false,
          recursos: [
            { id: "rec-2", nombre: "Plantilla Matriz IPERC.xlsx", url: "https://drive.google.com/drive/folders/1DkVY3lXUbfuDIXGeq6PNTCcB1UYAR-uA", tipo: "excel" }
          ]
        }
      ]
    },
    {
      id: "mod-2",
      titulo: "SEMANA 02: Salud Ocupacional y Controles",
      orden: 1,
      lecciones: [
        {
          id: "lec-2-1",
          titulo: "LECCIÓN 03: Salud Ocupacional",
          contenido: "Entenderemos los agentes de riesgo ocupacional (físicos, químicos, biológicos, ergonómicos y psicosociales) y el diseño de programas de vigilancia médica.",
          orden: 0,
          video_url: "https://www.youtube.com/embed/Q0K7EgL8rWE",
          completada: false,
          recursos: [
            { id: "rec-3", nombre: "Guía de Vigilancia Médica.pdf", url: "https://drive.google.com/file/d/1bnpZGTs1DVEEAIu6yFExFf5IKDAkww1L/view", tipo: "pdf" }
          ]
        },
        {
          id: "lec-2-2",
          titulo: "LECCIÓN 04: Controles Operativos y Permisos de Trabajo",
          contenido: "Revisaremos la jerarquía de controles operativos y la gestión de Permisos de Trabajo de Alto Riesgo (PETAR), como trabajos en caliente, espacios confinados y altura.",
          orden: 1,
          video_url: "https://www.youtube.com/embed/dPI8tBQJfF4",
          completada: false,
          recursos: [
            { id: "rec-4", nombre: "Formato PETAR Estándar.docx", url: "https://drive.google.com/drive/folders/1UGgH0UJeXm3MEeQXWNpiV5U6c7jFIeYF", tipo: "word" }
          ]
        }
      ]
    },
    {
      id: "mod-3",
      titulo: "SEMANA 03: Incidentes y Gestión Ambiental",
      orden: 2,
      lecciones: [
        {
          id: "lec-3-1",
          titulo: "LECCIÓN 05: Investigación de Incidentes y Accidentes",
          contenido: "Clase interactiva en vivo sobre metodologías de análisis de causa raíz (como los 5 Porqués y el diagrama de Ishikawa) para reportar accidentes de trabajo.",
          orden: 0,
          video_url: "", // Live
          esEnVivo: true,
          fechaProgramada: "2026-07-22T19:00:00.000Z",
          completada: false,
          recursos: []
        },
        {
          id: "lec-3-2",
          titulo: "LECCIÓN 06: Gestión Ambiental",
          contenido: "Aprenderás a estructurar un plan de manejo ambiental, la gestión de residuos sólidos bajo la normativa nacional y el control de efluentes y emisiones.",
          orden: 1,
          video_url: "", // Live
          esEnVivo: true,
          fechaProgramada: "2026-07-24T19:00:00.000Z",
          completada: false,
          recursos: []
        }
      ]
    },
    {
      id: "mod-4",
      titulo: "SEMANA 04: Calidad y Sistemas Integrados",
      orden: 3,
      lecciones: [
        {
          id: "lec-4-1",
          titulo: "LECCIÓN 07: Gestión de la Calidad e Indicadores SSOMAC",
          contenido: "Cómo medir el rendimiento del sistema SSOMAC utilizando indicadores clave (KPI) de accidentabilidad, severidad y cumplimiento de estándares de calidad.",
          orden: 0,
          video_url: "", // Live
          esEnVivo: true,
          fechaProgramada: "2026-07-29T19:00:00.000Z",
          completada: false,
          recursos: []
        },
        {
          id: "lec-4-2",
          titulo: "LECCIÓN 08: Sistemas Integrados, Auditorías y Mejora Continua",
          contenido: "Introducción a la integración de normas ISO 9001 (Calidad), ISO 14001 (Medio Ambiente) e ISO 45001 (Seguridad). Estructura de auditorías internas.",
          orden: 1,
          video_url: "", // Live
          esEnVivo: true,
          fechaProgramada: "2026-07-31T19:00:00.000Z",
          completada: false,
          recursos: []
        }
      ]
    }
  ],
  examen: {
    id: "exam-final",
    titulo: "Evaluación Final SSOMAC",
    puntajeAprobacion: 12, // de 20
    intentosMaximos: 2,
    preguntas: [
      {
        id: "p1",
        texto: "¿Qué significan las siglas IPERC?",
        puntos: 5,
        opciones: [
          { id: "o1a", texto: "Identificación de Peligros, Evaluación de Riesgos y Medidas de Control" },
          { id: "o1b", texto: "Inducción del Personal, Evaluación de Recursos y Control" },
          { id: "o1c", texto: "Investigación de Peligros, Eliminación de Riesgos y Calidad" }
        ],
        correctaId: "o1a"
      },
      {
        id: "p2",
        texto: "En la jerarquía de controles de seguridad, ¿cuál es la medida más efectiva?",
        puntos: 5,
        opciones: [
          { id: "o2a", texto: "Uso de Equipos de Protección Personal (EPP)" },
          { id: "o2b", texto: "Eliminación del peligro" },
          { id: "o2c", texto: "Controles administrativos y señalización" }
        ],
        correctaId: "o2b"
      },
      {
        id: "p3",
        texto: "¿Cuál de las siguientes normas internacionales corresponde a la Gestión de Seguridad y Salud en el Trabajo?",
        puntos: 5,
        opciones: [
          { id: "o3a", texto: "ISO 9001" },
          { id: "o3b", texto: "ISO 14001" },
          { id: "o3c", texto: "ISO 45001" }
        ],
        correctaId: "o3c"
      },
      {
        id: "p4",
        texto: "¿Qué método se utiliza principalmente para analizar la causa raíz de un accidente laboral?",
        puntos: 5,
        opciones: [
          { id: "o4a", texto: "Los 5 Porqués (Ishikawa)" },
          { id: "o4b", texto: "Matriz FODA" },
          { id: "o4c", texto: "Análisis de Pareto" }
        ],
        correctaId: "o4a"
      }
    ]
  }
};

const DEFAULT_CATALOG = [
  { id: "c1", titulo: "Supervisor SSOMAC", categoria: "Seguridad", precio: "PEN 150.00", estado: "adquirido" },
  { id: "c2", titulo: "Economía Circular", categoria: "Ambiental", precio: "PEN 890.90", estado: "disponible" },
  { id: "c3", titulo: "Gestión de Calidad y Seguridad Alimentaria (HACCP, BPM)", categoria: "Calidad", precio: "GRATIS", estado: "disponible" },
  { id: "c4", titulo: "Derecho Ambiental", categoria: "Ambiental", precio: "PEN 899.90", estado: "disponible" },
  { id: "c5", titulo: "Modelamiento Atmosférico", categoria: "Ambiental", precio: "PEN 899.90", estado: "disponible" }
];

const DEFAULT_COMMENTS = [
  {
    id: "com-1",
    leccionId: "lec-1-1",
    usuario: { nombre: "César", apellido: "Nieto Oré", rol: "ESTUDIANTE", avatar: "CN" },
    contenido: "Excelente introducción. ¿El manual de fundamentos también cubre normativas internacionales?",
    creado_en: new Date(Date.now() - 3600000 * 24).toISOString(),
    respuestas: [
      {
        id: "com-1r",
        usuario: { nombre: "Ing. José", apellido: "Saucedo", rol: "PROFESOR", avatar: "JS" },
        contenido: "Hola César. Sí, en el capítulo 3 se detallan las normas ISO asociadas.",
        creado_en: new Date(Date.now() - 3600000 * 20).toISOString()
      }
    ]
  }
];

// Initialize local data
export function initDB() {
  if (!localStorage.getItem("eduforge_initialized")) {
    localStorage.setItem("eduforge_course", JSON.stringify(DEFAULT_COURSE));
    localStorage.setItem("eduforge_catalog", JSON.stringify(DEFAULT_CATALOG));
    localStorage.setItem("eduforge_comments", JSON.stringify(DEFAULT_COMMENTS));
    localStorage.setItem("eduforge_student_progress", JSON.stringify({
      lecCompleted: {},
      examAttempts: 0,
      bestScore: null,
      passed: false,
      certificateCode: null
    }));
    localStorage.setItem("eduforge_certificates", JSON.stringify({}));
    localStorage.setItem("eduforge_role", "estudiante");
    localStorage.setItem("eduforge_initialized", "true");
  }
}

// Get Current User/Role
export function getRole() {
  return localStorage.getItem("eduforge_role") || "estudiante";
}

export function setRole(role) {
  localStorage.setItem("eduforge_role", role);
}

// Course Data Operations
export function getCourse() {
  return JSON.parse(localStorage.getItem("eduforge_course"));
}

export function saveCourse(course) {
  localStorage.setItem("eduforge_course", JSON.stringify(course));
}

// Catalog Operations
export function getCatalog() {
  return JSON.parse(localStorage.getItem("eduforge_catalog"));
}

export function buyCourse(courseId) {
  const catalog = getCatalog();
  const item = catalog.find(c => c.id === courseId);
  if (item) {
    item.estado = "adquirido";
    localStorage.setItem("eduforge_catalog", JSON.stringify(catalog));
  }
}

// Comments Operations
export function getComments(leccionId) {
  const comments = JSON.parse(localStorage.getItem("eduforge_comments")) || [];
  return comments.filter(c => c.leccionId === leccionId);
}

export function addComment(leccionId, content, parentId = null) {
  const comments = JSON.parse(localStorage.getItem("eduforge_comments")) || [];
  const role = getRole();
  const user = role === "administrador"
    ? { nombre: "Ing. José", apellido: "Saucedo (Admin)", rol: "PROFESOR", avatar: "JS" }
    : { nombre: "César", apellido: "Nieto Oré", rol: "ESTUDIANTE", avatar: "CN" };

  if (parentId) {
    const parent = comments.find(c => c.id === parentId);
    if (parent) {
      if (!parent.respuestas) parent.respuestas = [];
      parent.respuestas.push({
        id: `com-reply-${Date.now()}`,
        usuario: user,
        contenido: content,
        creado_en: new Date().toISOString()
      });
    }
  } else {
    comments.push({
      id: `com-${Date.now()}`,
      leccionId,
      usuario: user,
      contenido: content,
      creado_en: new Date().toISOString(),
      respuestas: []
    });
  }
  localStorage.setItem("eduforge_comments", JSON.stringify(comments));
}

// Progress and Exam Operations
export function getStudentProgress() {
  return JSON.parse(localStorage.getItem("eduforge_student_progress"));
}

export function saveStudentProgress(progress) {
  localStorage.setItem("eduforge_student_progress", JSON.stringify(progress));
}

export function toggleLeccionCompleted(leccionId) {
  const progress = getStudentProgress();
  const current = !!progress.lecCompleted[leccionId];
  progress.lecCompleted[leccionId] = !current;
  saveStudentProgress(progress);
  return !current;
}

export function submitExam(answers) {
  const course = getCourse();
  const progress = getStudentProgress();
  
  if (progress.examAttempts >= course.examen.intentosMaximos) {
    return { success: false, message: "Has superado el número máximo de intentos." };
  }

  let correctCount = 0;
  const totalQuestions = course.examen.preguntas.length;

  course.examen.preguntas.forEach(p => {
    if (answers[p.id] === p.correctaId) {
      correctCount++;
    }
  });

  const score = Math.round((correctCount / totalQuestions) * 20); // Scale to 20
  const passed = score >= course.examen.puntajeAprobacion;

  progress.examAttempts++;
  if (progress.bestScore === null || score > progress.bestScore) {
    progress.bestScore = score;
  }
  
  if (passed) {
    progress.passed = true;
    if (!progress.certificateCode) {
      progress.certificateCode = `CER-${new Date().getFullYear()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      // Save globally in certificates DB for validation
      const certs = JSON.parse(localStorage.getItem("eduforge_certificates")) || {};
      certs[progress.certificateCode] = {
        estudiante: "César Nieto Oré",
        curso: course.titulo,
        nota: score,
        fecha: new Date().toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" }),
        gerente: "Leonardo R. Arias Limaylla",
        directora: "Maleny M. Uscamayta Crisostomo"
      };
      localStorage.setItem("eduforge_certificates", JSON.stringify(certs));
    }
  }

  saveStudentProgress(progress);
  return {
    success: true,
    score,
    passed,
    correctCount,
    totalQuestions,
    attemptsLeft: course.examen.intentosMaximos - progress.examAttempts,
    certificateCode: progress.certificateCode
  };
}

// Certificate Validation
export function validateCertificate(code) {
  const certs = JSON.parse(localStorage.getItem("eduforge_certificates")) || {};
  return certs[code.trim().toUpperCase()] || null;
}

// Admin Dashboard KPIs
export function getAdminKPIs() {
  const course = getCourse();
  const progress = getStudentProgress();
  const totalLecciones = course.modulos.flatMap(m => m.lecciones).length;
  const completedLecciones = Object.values(progress.lecCompleted).filter(Boolean).length;
  const advance = totalLecciones > 0 ? Math.round((completedLecciones / totalLecciones) * 100) : 0;

  return {
    totalStudents: 1, // Only Cesar in prototype
    averageProgress: advance,
    examsTaken: progress.examAttempts,
    certificatesIssued: progress.passed ? 1 : 0
  };
}

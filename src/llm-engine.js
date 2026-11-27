// EduForge Enterprise V8 — Hybrid LLM Engine (Edge Function + Live Gemini/OpenAI/DeepSeek/OpenRouter + Expert Engine Fallback)
// Inspired by ramses-cn/Evaluaciones- (geminiService.ts), AI_Learning_Management_System (prompts.js) & llm-generated-rubrics

import { appState } from './state.js';
import { invokeEdgeLLM } from './supabase-client.js';

function getLLMConfig() {
  const cfg = appState.db?.settings?.llm || {};
  return {
    provider: cfg.provider || 'expert-local',
    model: cfg.model || 'gemini-2.5-flash',
    apiKey: (cfg.apiKey || '').trim()
  };
}

async function callConfiguredLLM(systemPrompt, userPrompt, expectJson = false) {
  const edgeRes = await invokeEdgeLLM({ systemPrompt, userPrompt, expectJson });
  if (edgeRes?.text) {
    return { text: edgeRes.text, source: edgeRes.source || 'edge-llm' };
  }
  const { provider, model, apiKey } = getLLMConfig();
  if (!apiKey || provider === 'expert-local') return null;

  try {
    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.4,
            ...(expectJson ? { responseMimeType: 'application/json' } : {})
          }
        })
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return { text, source: 'gemini-live' };
    }

    const endpointMap = {
      openai: 'https://api.openai.com/v1/chat/completions',
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions'
    };
    const url = endpointMap[provider];
    if (!url) return null;

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: model || (provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini'),
        temperature: 0.4,
        ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]
      })
    });
    if (!res.ok) throw new Error(`${provider} HTTP ${res.status}`);
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || '';
    return { text, source: `${provider}-live` };
  } catch (err) {
    console.warn('[EduForge LLM] Falling back to expert-engine:', err.message);
    return null;
  }
}

function safeParseJSON(raw) {
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

export async function generateCourseOutlineAI({ topic, category, level, hours }) {
  const sys = 'Eres un Diseñador Instruccional Senior experto en normativa industrial, calidad ISO, seguridad SSOMAC y capacitación empresarial en Latinoamérica. Responde exclusivamente en JSON válido.';
  const prompt = `Crea la estructura completa de un curso sobre "${topic}" (Categoría: ${category}, Nivel: ${level}, Duración: ${hours} horas).
Devuelve un JSON con exactamente esta estructura:
{
  "descripcion": "Resumen profesional del curso de 2-3 oraciones.",
  "modulos": [
    {
      "titulo": "SEMANA 01: Título descriptivo con palabras clave del tema (nunca genérico)",
      "lecciones": [
        {
          "titulo": "LECCIÓN 01: Título específico",
          "contenido": "Explicación práctica de 2-3 oraciones",
          "duracion": "2h 00m",
          "esEnVivo": false
        }
      ]
    }
  ]
}
Genera 3 semanas y 2 lecciones por semana.`;

  const live = await callConfiguredLLM(sys, prompt, true);
  if (live) {
    const parsed = safeParseJSON(live.text);
    if (parsed && Array.isArray(parsed.modulos)) {
      return { ...parsed, source: live.source };
    }
  }

  // Expert Engine Fallback
  const cleanTopic = (topic || 'Gestión Especializada').trim();
  return {
    source: 'expert-engine',
    descripcion: `Programa de formación ${level.toLowerCase()} orientado a dominar ${cleanTopic} en entornos operativos y corporativos. Abarca marco normativo aplicable, herramientas de diagnóstico en campo, indicadores KPI y auditoría de cumplimiento.`,
    modulos: [
      {
        titulo: `SEMANA 01: Marco Normativo y Fundamentos de ${cleanTopic}`,
        lecciones: [
          {
            titulo: `LECCIÓN 01: Normativa Aplicable y Roles en ${cleanTopic}`,
            contenido: `Revisión integral de requisitos legales, estándares sectoriales y responsabilidades técnicas para implementar ${cleanTopic} sin brechas de cumplimiento.`,
            duracion: '2h 00m',
            esEnVivo: false
          },
          {
            titulo: `LECCIÓN 02: Diagnóstico de Línea Base y Matriz de Riesgos`,
            contenido: `Metodología práctica paso a paso para levantar la línea base operativa, priorizar brechas críticas y diseñar controles efectivos.`,
            duracion: '2h 15m',
            esEnVivo: false
          }
        ]
      },
      {
        titulo: `SEMANA 02: Implementación Operativa y Controles en Campo`,
        lecciones: [
          {
            titulo: `LECCIÓN 03: Protocolos, Permisos y Estandarización de Procesos`,
            contenido: `Diseño de instructivos operativos, listas de verificación (checklists) y herramientas de control preventivo aplicables en planta u obra.`,
            duracion: '2h 00m',
            esEnVivo: false
          },
          {
            titulo: `LECCIÓN 04: Casos Prácticos y Respuesta ante Desviaciones`,
            contenido: `Análisis de casos reales de la industria latinoamericana, análisis de causa raíz y planes de acción correctiva.`,
            duracion: '2h 00m',
            esEnVivo: true
          }
        ]
      },
      {
        titulo: `SEMANA 03: Indicadores KPI, Auditoría y Mejora Continua`,
        lecciones: [
          {
            titulo: `LECCIÓN 05: Tablero de Indicadores KPI y Reportes Gerenciales`,
            contenido: `Construcción de métricas de desempeño preventivo y correctivo para sustentar resultados ante gerencia y entes fiscalizadores.`,
            duracion: '1h 50m',
            esEnVivo: false
          },
          {
            titulo: `LECCIÓN 06: Auditoría Interna y Preparación para Certificación`,
            contenido: `Simulación de auditoría documental y de campo, redacción de hallazgos y cierre efectivo de no conformidades.`,
            duracion: '2h 10m',
            esEnVivo: true
          }
        ]
      }
    ]
  };
}

export async function generateQuestionsAI({ courseTitle, weekTitle, lessonContext, count = 4, includeOpenLLM = true }) {
  const sys = 'Eres un evaluador académico experto que diseña preguntas situacionales (no memorísticas) según taxonomía de Bloom y rúbricas estructuradas para preguntas abiertas evaluadas por LLM. Responde solo JSON válido.';
  const prompt = `Para el curso "${courseTitle}" (${weekTitle}), basándote en: "${lessonContext || courseTitle}", genera ${count} preguntas.
Devuelve JSON:
{
  "preguntas": [
    {
      "tipo": "opcion_multiple",
      "bloom": "Aplicar",
      "contextScenario": "Breve situación operativa real de 1-2 líneas",
      "texto": "Pregunta situacional",
      "opciones": [
        { "id": "a", "texto": "Opción correcta" },
        { "id": "b", "texto": "Distractor realista 1" },
        { "id": "c", "texto": "Distractor realista 2" }
      ],
      "correctaId": "a",
      "explicacion": "Por qué la respuesta correcta es la adecuada"
    }${includeOpenLLM ? `,
    {
      "tipo": "abierta_llm",
      "bloom": "Analizar",
      "contextScenario": "Caso práctico operativo para redactar respuesta",
      "texto": "Pregunta abierta de análisis",
      "rubrica": ["Identifica causa raíz / peligro crítico", "Propone control según jerarquía o norma", "Sustenta verificación o seguimiento"],
      "palabrasClave": ["control", "riesgo", "norma", "causa", "verificacion"]
    }` : ''}
  ]
}`;

  const live = await callConfiguredLLM(sys, prompt, true);
  if (live) {
    const parsed = safeParseJSON(live.text);
    if (parsed && Array.isArray(parsed.preguntas) && parsed.preguntas.length > 0) {
      const normalized = parsed.preguntas.map((q, i) => ({
        id: `q-ai-${Date.now()}-${i}`,
        tipo: q.tipo === 'abierta_llm' ? 'abierta_llm' : 'opcion_multiple',
        bloom: q.bloom || 'Aplicar',
        contextScenario: q.contextScenario || '',
        texto: q.texto || 'Pregunta generada',
        opciones: q.opciones || [],
        correctaId: q.correctaId || 'a',
        explicacion: q.explicacion || '',
        rubrica: q.rubrica || [],
        palabrasClave: q.palabrasClave || []
      }));
      return { preguntas: normalized, source: live.source };
    }
  }

  // Expert Engine Fallback (Bloom-tagged situational + LLM rubric open questions)
  const topic = weekTitle || courseTitle;
  const bank = [
    {
      id: `q-ai-${Date.now()}-1`,
      tipo: 'opcion_multiple',
      bloom: 'Aplicar',
      contextScenario: `Durante una inspección inopinada en "${topic}", detectas una condición subestándar con potencial de daño inmediato.`,
      texto: '¿Cuál debe ser la primera acción operativa del responsable técnico antes de reanudar la actividad?',
      opciones: [
        { id: 'a', texto: 'Detener la actividad insegura, asegurar el área e implementar el control inmediato antes de autorizar la continuidad.' },
        { id: 'b', texto: 'Continuar el turno para cumplir la meta diaria y reportar la observación recién al cierre de mes.' },
        { id: 'c', texto: 'Limitarse a tomar una fotografía sin comunicar al personal expuesto en el frente de trabajo.' }
      ],
      correctaId: 'a',
      explicacion: 'Ante riesgo grave e inminente prima la paralización preventiva y corrección en la fuente antes de continuar operaciones.'
    },
    {
      id: `q-ai-${Date.now()}-2`,
      tipo: 'opcion_multiple',
      bloom: 'Analizar',
      contextScenario: `Al auditar registros del módulo "${topic}", observas que un procedimiento escrito existe pero los operarios aplican una práctica distinta en campo.`,
      texto: '¿Cómo se clasifica técnicamente este hallazgo y cuál es el tratamiento correcto?',
      opciones: [
        { id: 'a', texto: 'Es un ejemplo de cumplimiento pleno porque el documento físico está archivado.' },
        { id: 'b', texto: 'Constituye una desviación/no conformidad operativa que requiere analizar causa raíz, reinducción y verificación de eficacia.' },
        { id: 'c', texto: 'Se resuelve cambiando únicamente la fecha de firma del documento sin capacitar al equipo.' }
      ],
      correctaId: 'b',
      explicacion: 'La eficacia de un sistema exige coherencia entre el estándar documentado y su ejecución real en campo.'
    },
    {
      id: `q-ai-${Date.now()}-3`,
      tipo: 'opcion_multiple',
      bloom: 'Comprender',
      contextScenario: `La gerencia solicita evidenciar resultados de la implementación de ${courseTitle} ante una auditoría externa.`,
      texto: '¿Qué combinación de indicadores brinda una gestión verdaderamente preventiva y trazable?',
      opciones: [
        { id: 'a', texto: 'Indicadores reactivos únicamente después de ocurridas las fallas o accidentes.' },
        { id: 'b', texto: 'Indicadores proactivos (inspecciones, cierres de acción, capacitaciones) combinados con indicadores de resultado y seguimiento.' },
        { id: 'c', texto: 'Opiniones verbales sin registros ni trazabilidad temporal.' }
      ],
      correctaId: 'b',
      explicacion: 'Los sistemas integrados modernos equilibran indicadores proactivos (liderazgo/prevención) con métricas reactivas.'
    }
  ];

  if (includeOpenLLM) {
    bank.push({
      id: `q-ai-${Date.now()}-4`,
      tipo: 'abierta_llm',
      bloom: 'Evaluar',
      contextScenario: `Caso Práctico (${topic}): Un equipo de contratistas debe ejecutar una tarea crítica bajo presión de tiempo y solicita omitir un paso de verificación previa.`,
      texto: 'Redacta tu decisión técnica: 1) qué riesgos o incumplimientos identificas, 2) qué controles obligatorios exigirías aplicando la jerarquía de controles/norma, y 3) cómo verificarías su cumplimiento antes del inicio.',
      rubrica: [
        'Identifica el peligro o incumplimiento normativo y rechaza omitir controles',
        'Aplica jerarquía de controles / procedimiento o permiso técnico (IPERC / PETAR / ISO)',
        'Define mecanismo concreto de verificación y seguimiento en campo'
      ],
      palabrasClave: ['riesgo', 'peligro', 'control', 'norma', 'permiso', 'iperc', 'petar', 'verificar', 'capacitacion', 'seguridad', 'detener', 'auditoria', 'causa', 'epp']
    });
  }

  return { preguntas: bank.slice(0, Math.max(1, count)), source: 'expert-engine' };
}

export async function gradeOpenAnswerWithLLM({ questionText, contextScenario, rubric = [], keywords = [], studentAnswer, courseTitle }) {
  const answer = (studentAnswer || '').trim();
  if (!answer || answer.length < 12) {
    return {
      score: 2,
      passed: false,
      feedback: 'La respuesta es demasiado breve para evidenciar análisis técnico. Desarrolla el riesgo, el control propuesto y la verificación.',
      criteriaBreakdown: rubric.map(r => ({ criterion: r, met: false, comment: 'No desarrollado en la respuesta.' })),
      source: 'expert-engine'
    };
  }

  const sys = 'Eres un docente auditor calificando una respuesta abierta de examen profesional de 0 a 20 según rúbrica. Devuelve solo JSON válido.';
  const prompt = `Curso: "${courseTitle}"
Contexto: "${contextScenario || ''}"
Pregunta: "${questionText}"
Criterios de rúbrica: ${JSON.stringify(rubric)}
Respuesta del estudiante: "${answer}"

Devuelve JSON:
{
  "score": 17,
  "feedback": "Retroalimentación constructiva específica en 2-3 oraciones.",
  "criteriaBreakdown": [
    { "criterion": "Nombre criterio", "met": true, "comment": "Breve justificación" }
  ]
}`;

  const live = await callConfiguredLLM(sys, prompt, true);
  if (live) {
    const parsed = safeParseJSON(live.text);
    if (parsed && typeof parsed.score === 'number') {
      const score = Math.max(0, Math.min(20, Math.round(parsed.score)));
      return {
        score,
        passed: score >= 12,
        feedback: parsed.feedback || 'Evaluación procesada por LLM.',
        criteriaBreakdown: Array.isArray(parsed.criteriaBreakdown) ? parsed.criteriaBreakdown : [],
        source: live.source
      };
    }
  }

  // Deterministic Domain-Aware Rubric Evaluator (Expert Fallback)
  const norm = answer.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wordsCount = norm.split(/\s+/).filter(Boolean).length;
  const defaultKeys = keywords.length ? keywords : ['riesgo', 'control', 'norma', 'verificar', 'causa', 'seguridad', 'procedimiento', 'accion'];
  const matchedKeys = defaultKeys.filter(k => norm.includes(k.toLowerCase()));

  const lengthScore = Math.min(6, Math.round((wordsCount / 32) * 6));
  const conceptScore = Math.min(11, Math.round((matchedKeys.length / Math.max(3, Math.min(6, defaultKeys.length))) * 11));
  const structureBonus = (norm.includes('1') || norm.includes('primero') || norm.includes('luego') || norm.includes('antes') || norm.includes('verificar')) ? 3 : 1;
  const finalScore = Math.max(6, Math.min(20, lengthScore + conceptScore + structureBonus));

  const criteriaBreakdown = (rubric.length ? rubric : [
    'Diagnóstico técnico del riesgo / desviación',
    'Propuesta de control operativo o normativo',
    'Sustento de verificación y seguimiento'
  ]).map((crit, idx) => {
    const threshold = idx === 0 ? 1 : (idx === 1 ? 2 : 3);
    const met = matchedKeys.length >= threshold && wordsCount >= (idx + 1) * 7;
    return {
      criterion: crit,
      met,
      comment: met ? 'Criterio abordado con terminología técnica pertinente.' : 'Conviene explicitar acciones y evidencias verificables concretas.'
    };
  });

  const feedback = finalScore >= 16
    ? `Excelente análisis técnico (${finalScore}/20). Integraste conceptos clave (${matchedKeys.slice(0, 4).join(', ')}) con enfoque preventivo y verificable.`
    : finalScore >= 12
      ? `Respuesta aprobatoria (${finalScore}/20). Cubres los fundamentos principales; puedes fortalecerla detallando los mecanismos de verificación en campo y referencia normativa.`
      : `Respuesta en desarrollo (${finalScore}/20). Amplía tu explicación incorporando identificación de peligros/causas, controles jerárquicos y criterios de verificación.`;

  return { score: finalScore, passed: finalScore >= 12, feedback, criteriaBreakdown, source: 'expert-engine' };
}

export async function generateLessonStudyKitAI({ courseTitle, lessonTitle, lessonContent }) {
  const sys = 'Eres un tutor pedagógico experto. Genera una guía de estudio concisa en español y 4 tarjetas de repaso activo (flashcards). Devuelve solo JSON válido.';
  const prompt = `Curso: "${courseTitle}". Lección: "${lessonTitle}". Contenido: "${lessonContent}".
Devuelve JSON:
{
  "studyNotes": "Resumen estructurado en puntos clave accionables (máx 150 palabras).",
  "flashcards": [
    { "front": "Pregunta de repaso activo", "back": "Respuesta directa y práctica" }
  ]
}`;

  const live = await callConfiguredLLM(sys, prompt, true);
  if (live) {
    const parsed = safeParseJSON(live.text);
    if (parsed && parsed.studyNotes) {
      return { ...parsed, source: live.source };
    }
  }

  return {
    source: 'expert-engine',
    studyNotes: `• Objetivo central: Aplicar los criterios técnicos de "${lessonTitle}" en operaciones reales.\n• Puntos críticos: 1) Identificar desviaciones antes de ejecutar la tarea; 2) Documentar la evidencia en los formatos estándar del curso (${courseTitle}); 3) Validar eficacia mediante inspección en campo.\n• Tip de examen: Recuerda priorizar la eliminación del peligro y el cumplimiento documental previo antes que medidas reactivas.`,
    flashcards: [
      { front: `¿Cuál es el propósito operativo principal de ${lessonTitle}?`, back: `Prevenir desviaciones operativas, asegurar cumplimiento normativo y estandarizar controles verificables en campo.` },
      { front: `¿Qué evidencia debes conservar tras aplicar esta lección?`, back: `Registros firmados (matrices, permisos o listas de verificación) con fecha, responsables y acciones de seguimiento.` },
      { front: `¿Qué hacer si detectas incumplimiento durante la ejecución?`, back: `Detener temporalmente la actividad, corregir la condición subestándar y revalidar condiciones seguras.` },
      { front: `¿Cómo se mide la eficacia de los controles tratados en "${courseTitle}"?`, back: `Mediante indicadores proactivos (% cumplimiento e inspecciones) y verificación de cierre de hallazgos.` }
    ]
  };
}

export async function askClassroomTutorAI({ courseTitle, lessonTitle, lessonContent, userQuestion }) {
  const q = (userQuestion || '').trim();
  if (!q) return { answer: 'Escribe una duda sobre esta clase para ayudarte.', source: 'expert-engine' };

  const sys = `Eres el Tutor IA oficial de EduForge para el curso "${courseTitle}". Responde en español, de forma clara, práctica y orientada a la industria, citando el contexto de la lección "${lessonTitle}".`;
  const prompt = `Contexto de la lección: ${lessonContent}\n\nPregunta del estudiante: ${q}`;

  const live = await callConfiguredLLM(sys, prompt, false);
  if (live && live.text) {
    return { answer: live.text, source: live.source };
  }

  const lower = q.toLowerCase();
  let advice = `En el contexto de **${lessonTitle}** (${courseTitle}), el enfoque recomendado es aplicar primero una evaluación preventiva en campo antes de ejecutar cualquier maniobra o proceso.`;
  if (lower.includes('iperc') || lower.includes('peligro') || lower.includes('riesgo')) {
    advice = `Respecto a IPERC y gestión de riesgos en **${lessonTitle}**: recuerda distinguir **Peligro** (fuente con potencial de daño) de **Riesgo** (probabilidad × severidad), y aplicar la jerarquía de 5 niveles (Eliminación → Sustitución → Ingeniería → Administrativos → EPP) antes de iniciar la tarea.`;
  } else if (lower.includes('petar') || lower.includes('permiso') || lower.includes('altura')) {
    advice = `Para Permisos de Trabajo de Alto Riesgo (PETAR) tratados en **${lessonTitle}**: el permiso debe llenarse *in situ* antes de iniciar la labor, con firma del supervisor ejecutante, verificación de energía cero / línea de vida y validez exclusiva para el turno y área específica.`;
  } else if (lower.includes('iso') || lower.includes('auditor') || lower.includes('calidad')) {
    advice = `Sobre auditorías e integración ISO en **${lessonTitle}**: la clave ante cualquier auditoría es mostrar la trazabilidad completa (*Planificar → Hacer → Verificar → Actuar*) con evidencias objetivas, registros firmados y eficacia comprobada de las acciones correctivas.`;
  } else if (lower.includes('ejemplo') || lower.includes('caso')) {
    advice = `Ejemplo práctico aplicado a **${lessonTitle}**: Supón un mantenimiento no rutinario bajo presión operativa; el supervisor exige análisis previo de riesgos, verifica las barreras físicas en el punto de trabajo, registra los controles con el equipo y recién autoriza el inicio.`;
  }

  return {
    answer: `${advice}\n\n💡 *Sugerencia:* Revisa los archivos descargables de la pestaña **Materiales** y practica con las **Flashcards IA** de esta clase.`,
    source: 'expert-engine'
  };
}

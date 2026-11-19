export const documentSpec = {
  version: '1.0', meta: { title: 'Prueba local de Documenter V2', subtitle: 'Datos sintéticos — no es un informe operativo', author: 'Fixture de integración', date: '13 de noviembre de 2026', audience: 'Validación técnica', purpose: 'Comprobar el pipeline multiformato', sampleData: true },
  theme: 'executive-light',
  sections: [
    { title: 'El pipeline conserva contenido editable', blocks: [
      { type: 'paragraph', text: 'Esta fixture pública comprueba generación local, validación y previews. No contiene datos de negocio ni conclusiones reales.', sourceIds: ['fixture'] },
      { type: 'table', table: { columns: ['Formato', 'Propósito'], rows: [['PDF', 'Distribución'], ['DOCX', 'Edición'], ['PPTX', 'Presentación']], sourceId: 'fixture' } },
    ] },
    { title: 'Los datos sintéticos se conservan', blocks: [
      { type: 'chart', chart: { kind: 'bar', title: 'Valores sintéticos', sourceId: 'fixture', unit: 'unidades de prueba', editablePreferred: true,
        series: [{ name: 'Muestra', values: [{ category: 'A', value: 2 }, { category: 'B', value: 4 }] }] } },
    ] },
    { title: 'El flujo conecta especificación y artefacto', blocks: [
      { type: 'diagram', diagram: { title: 'Flujo mínimo de prueba', kind: 'process', direction: 'right', nodes: [{ id: 'spec', label: 'Spec' }, { id: 'output', label: 'Artefacto' }], edges: [{ from: 'spec', to: 'output', label: 'render' }] } },
    ] },
  ],
  sources: [{ id: 'fixture', title: 'Datos sintéticos de integración', note: 'Todos los valores son ficticios y sólo prueban el pipeline.', sample: true }], assets: [],
};

export const serviceFlowSpec = { version: '1.0', title: 'Flujo sintético de integración', subtitle: 'Ejemplo local sin servicios reales', connectors: true,
  lanes: [{ id: 'input', title: 'Entrada', components: [] }, { id: 'render', title: 'Render', components: [] }],
  steps: [{ lane: 'input', text: 'Recibir la especificación sintética.' }, { lane: 'render', text: 'Validar y entregar el artefacto local.' }] };

export const narratedSequenceSpec = { version: '1.0', title: 'Secuencia sintética de integración', subtitle: 'Ejemplo local sin llamadas reales',
  participants: [{ id: 'caller', title: 'Solicitud', kind: 'actor' }, { id: 'renderer', title: 'Renderer', kind: 'service' }],
  steps: [{ from: 'caller', to: 'renderer', kind: 'message', status: 'existing', text: 'Enviar especificación de prueba.' }, { from: 'renderer', to: 'caller', kind: 'message', status: 'existing', text: 'Devolver archivos locales.' }], notes: ['Contenido íntegramente sintético.'] };

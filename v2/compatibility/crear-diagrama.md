---
description: Crea diagramas semánticos nativos o canvas explícito, con fuente editable, receipts y QA; no ejecuta wrappers legacy.
agent: documenter
---
Creá el diagrama pedido en $ARGUMENTS. Confirmá sólo tipo, audiencia, detalle y formatos faltantes; cargá diagram-design y source-integrity cuando aplique. Para diagramas de documento usá DocumentSpec validado y bloques diagram; para flujo numerado por servicios, ServiceFlowSpec con artifact-service-flow; para lifelines y anotaciones extensas, NarratedSequenceSpec con artifact-narrated-sequence. Conservá spec editable, SVG canónico, PNG para Office y PDF alto cuando convenga; no convertirlo en una captura ni inventar relaciones o provenance.

Usá plantillas completas y herramientas nativas. Exigí checks/receipt y artifact-verify-receipt con spec cuando corresponda, validá SVG y pedí QA independiente de cada página/slide/imagen a visual-qa. Recibos y checks no sustituyen revisión perceptual. Si se integra en un documento, renderizá y revisá también el documento final y sus editables.

Canvas sólo si el usuario pide edición visual en vivo: /canvas y excalidraw-canvas, exportando .excalidraw antes de detener su proceso propio. No iniciar/adjuntarse a servicio ajeno. No coordenadas dentro de los specs semánticos.

Esta entrada no ejecuta render_diagram.py/render_infographic.py ni fuentes D2/Typst libres. Un documento QMD estático existente bajo trabajo-practico/informe-profesional puede preservarse mediante document-qmd según publicar-documento: assets locales explícitos y sin código, shell o remoto. Si se solicita conservar un .d2/.typ arbitrario, perfiles poster-dark/neon-blueprint o infografia-neon exactos, declaralo pendiente; no sustituir formato/estética o reescribir su fuente sin decisión explícita. Entregá fuente, artefactos, evidencia y límites reales.

# Documenter local en OpenCode V2

## Criterio vigente: paridad V1, sin reglas añadidas

La comparación posterior restauró edit:allow de Documenter (Bash sigue deny),
las ocho tools locales originales, defaults artifacts/output y artifacts/previews,
destinos dentro del proyecto y exports de canvas dentro del worktree. Se retiró
el guard nuevo de edición exclusiva artifact-studio/. Los límites del workshop se
mantienen sólo en su modo histórico, no se propagan al harness general.

publicar-documento/crear-diagrama vuelven a los comandos V1 sin agent forzado:
scripts originales publish_document.py/render_diagram.py/render_infographic.py y
plantillas completas. Sólo se adaptan ruta config y flags de runtime/HOME original,
necesarios para el HOME separado de V2. No se reescriben fuentes, estilos o helpers.
Los prototipos document-qmd/document-editable no están compuestos por defecto.

Confluence conserva sus dos tools nativas originales sólo Doc con ask; técnicos
readonly. No se inventa un protocolo prepare/commit o un DTO de respuestas. Sólo
se documentan las dependencias de la API real (guía/espacio/draft/snapshotToken).
Native ask/reject/otro actor y payload intacto probados en MCP simulado, no escritura
real. El resto de este documento conserva la historia del piloto y no redefine
el objetivo de paridad. Fuente de estado actual: ESTADO-CORTE.md en la base.

## Estado y alcance

Para el candidato general existe `v2/general.mjs`: aporte nativo de lector y
publicación, sin copiar fixtures al proyecto ni asumir un workshop. El plugin usa
modo `composed`, preservando la delegación de los otros coordinadores; default
legacy sigue documenter-only. Edit documental permanece bajo artifact-studio,
shell denegado y caché de canvas por proyecto. Validación de composición/routing,
no nueva aprobación perceptual. Ver `opencode-stack/v2/general/COMPOSED.md`.

Incremento general posterior: nueve comandos y diez tools, incluidas entradas
publicar-documento/crear-diagrama, document-editable para ODT derivado de DOCX/spec
y document-qmd sólo Documenter para QMD estático canónico con permiso/aislamiento
FS/red obligatorio. Opciones explícitas compatibility/qmd, sin shell/QMD arbitrario
o remoto; workshop
conserva las ocho tools/siete comandos siguientes. D03 sigue parcial; detalle en
[../compatibility/README.md](../compatibility/README.md).

El candidato también recupera lecturas Confluence de Documenter y referencias
acotadas guía-create/guía-update/espacio explícito por el transporte nativo executeRead,
con schema/handler restringidos, permiso ask y gate de firma backend. No executor
genérico, otros actores o writers. Captura de definiciones reales hecha; adapter
de escritura y lectura/token/confirmación seguros todavía pendientes. Sólo pruebas
simuladas de estas operaciones; ver [../confluence/README.md](../confluence/README.md).

Adaptador para el host oficial **2.2.7**, sin Background, forks o core patches.
Validado en perfiles temporales y **probado por el operador en el workshop**:
generación multiformato, QA independiente real, dos ciclos de corrección del spec,
continuación del subagente y paso manual a segundo plano con notificación al padre.
También confirmó diagramas standalone y canvas hasta captura, QA y stop propio,
con los límites de inspección de formatos detallados al final.
El lector de adjuntos anterior permanece integrado y aprobado por separado.

- Primary `documenter` y seis especialistas: `artifact-planner`, `artifact-renderer`,
  `content-editor`, `data-viz`, `diagram-designer`, `visual-qa`.
- Ocho tools nativas: siete `artifact-*` y `excalidraw-canvas`.
- Diez skills de Artifact Studio, dos skills legacy con sus recursos, documentos,
  schemas JSON exportados y siete comandos: report/deck/docx/artifact/preview/check/canvas.
- PDF, PPTX y DOCX mediante el Artifact Studio instalado; gráficos, D2,
  ServiceFlowSpec y NarratedSequenceSpec; checks, receipts y previews.
- Canvas Excalidraw 2.0.0 local editable, export/import, snapshots, PNG/SVG.
- Composición total del piloto: **22 agentes, 33 skills y 18 comandos de addons**;
  cinco MCP previos y Plan/Build ocultos preservados.

No es paridad de todo el addon V1: publicación Confluence/Gamma no está habilitada,
ni tampoco el workflow legacy QMD/Quarto/ODT como ejecutor de Documenter. Se conservan
sus recursos/scripts para el operador, sin abrir un shell indirecto en este rol.
Las plantillas privadas necesitan acceso aprobado separado; no se copian al addon.

## Arquitectura y permisos

Las tres fixtures de proyecto ahora son `workingInputs`: se crean sólo si faltan,
no se sobrescriben ni se fijan como assets confiables. La base aporta el mecanismo
genérico, Documents declara los inputs y la baseline legacy. El fix B00 está
validado y aplicado: el operador ejecutó repair-inputs y chat, con 0 inputs
reemplazados, permisos/tools sin cambios y apertura normal confirmada. Ver
`opencode-stack/migrations/v2/B00-REAPERTURA.md`. No repetir repair/apply ni render/QA.
Se conservan los demás pins, roles y reglas de seguridad; no se acepta drift de
config/scripts como una nueva baseline ni se analiza el documento como código.

`metadata.ts` adapta descriptions/schemas públicos V1 sin invocar sus ejecutores.
El plugin usa `@opencode/plugin` público, tools directas y `permission.assert` por
rol y sesión. `commands.mjs` construye argv sin shell; `runtime.mjs` ejecuta los
entrypoints confiables existentes con Node/tsx/tsconfig explícitos, sin corepack,
npx, instalación ni paquetes del workspace como runtime.

Documenter puede escribir fuentes sólo bajo `artifact-studio/` del proyecto.
Artefactos finales y previews quedan en sus áreas canónicas; rutas sensibles,
escapes y symlinks se rechazan. Puede leer recursos confiables `skills/` y
`documents/` del perfil, no el resto de HOME. No tiene shell. Los especialistas
no tienen edición general ni mutación de memoria durable; artifact-renderer puede
renderizar mediante tools y visual-qa sólo preview/validate.

Sólo Documenter puede usar `subagent` nativo para esos seis targets, sin nested.
Para continuar un hijo se exige mismo padre y agente. No se habilita delegación
general para los roles técnicos. Los prompts preservan planificación/render directo
cuando corresponda; los especialistas de ejecución son opcionales, **QA independiente no**.
No hay enforcement de aprobación editorial: la obligación de revisar cada página
es contractual; el plugin no certifica semántica ni bloquea automáticamente una
respuesta del modelo que declare un archivo listo.

La delegación en segundo plano es del host oficial, no del addon Background V1.
El operador comprobó Ctrl+B sobre un subagente en ejecución, el indicador Background
y, después del cierre provisional del turno padre, `Visual-Qa finished` seguido de
una nueva respuesta del padre con el resultado. La documentación pública describe
un mensaje `<subagent>` al padre cuando el hijo queda idle y tras rondas posteriores:
https://opencode.ai/v2/docs/tools/#subagent. La documentación actual puede avanzar
respecto de 2.2.7; para el atajo y la transición manual manda la evidencia del piloto.
Esto valida desacople y entrega del resultado, no equivalencia completa del lifecycle,
aislamiento de escrituras o demás APIs del addon Background V1.

Canvas sólo en `127.0.0.1:3000`, iniciado explícitamente y propiedad de este runtime.
Si el puerto está ocupado, falla sin adjuntarse/detener el servicio ajeno. Cada
operación verifica health/service/PID; stop/cleanup actúan sobre el child propio.
No share, Mermaid executor, instalación o URL arbitraria. Exportar `.excalidraw`
antes de detener. No superponer workflows de navegador ni cerrar sesiones del operador.

El entorno de procesos se construye desde una allowlist, sin credenciales,
preloads o Gamma. Esto **no es sandbox OS/red**: mismo UID y renderers/conversores
confiables. Excalidraw puede necesitar su frontend conectado para capturas.

SVG geometry utiliza el CLI standalone del Chrome/Chromium del sistema si está
instalado. No se reutiliza el binding Playwright: el Chromium de ese MCP funcionó
por automatización pero se colgó con `--dump-dom`; Chrome del sistema pasó el control
equivalente. Es selección del adaptador, no cambio del renderer o del MCP.

## Validación

Desde Documents:

```bash
node --test v2/documenter/test/*.test.mjs
```

Desde opencode-stack:

```bash
KNOWLEDGE_API_NATIVE=1 node --test migrations/v2/test/*.test.mjs
node migrations/v2/smoke-documenter.mjs --keep-artifacts
node migrations/v2/documents.mjs plan
```

Seis contratos del runtime y 86 tests de migración pasaron. La integración nativa
pasó **48 casos**: renderers/conversores/browser/canvas reales, modelo y backends
de negocio simulados. `debug config --standalone`, catálogos, reglas por actor y
sesión, archivos confinados, native QA routing/followup y rechazo de sesión ajena.
Canvas ajeno conservado, owned start/export/import/capturas/stop y puerto liberado.
Regresiones: lector19, Playwright24 + browser6 reales loopback, CodeGraph23 +
catálogo real sin consulta, Ticketing21 y OAuth5. No OAuth/consultas remotas de
negocio ni publicación; no se instaló ningún runtime. No se ejecutó toda la suite
funcional de Artifact Studio: los renderers no fueron modificados.

`--keep-artifacts` retiene sólo fuentes/outputs/previews **sintéticos públicos** bajo
`/tmp/opencode/documenter-evidence-*`, incluso si falla la prueba. No conserva el
perfil ni documentos del usuario. El modelo simulado dice explícitamente
`MOCK_QA_ROUTING_ONLY; NOT SEMANTIC VISUAL APPROVAL`.

Se abrieron todas las previews de la muestra: seis páginas PDF, seis DOCX, cuatro
slides PPTX y tres imágenes de diagramas/canvas. Un primer spec cortó el segundo
bloque visual del PPTX; separar chart/diagram en secciones eliminó ese corte sin
modificar el renderer. Quedan diferencias editoriales conocidas (ver
[VISUAL-FINDINGS.json](VISUAL-FINDINGS.json)); **no declarar aprobación editorial
multiformato ni QA independiente real** por ese smoke o por esta inspección.

## Aplicación inicial — referencia, ya realizada por el operador

Si quedó abierto el browser visible previo, cerrarlo desde su chat autorizado.
Cerrar el cliente workshop V2; no V1 ni procesos ajenos. Luego:

```bash
node "$HOME/.local/src/opencode-stack/migrations/v2/documents.mjs" apply --client-closed
node "$HOME/.local/src/opencode-stack/migrations/v2/documents.mjs" chat
```

No ejecutar el segundo si el primero falla: compartir sólo el error, sin auth/logs.
El apply valida baseline, crea backups `.pre-documenter.bak` y marker
`.documenter-v2-enabled.json`; atomicidad por archivo, no transacción FS global.
No renderiza automáticamente ni cambia producción. Reiniciar es obligatorio.
Después usar **documents.mjs chat|verify**, no el launcher reader-only anterior.

Seleccionar **documenter** y pedir:

```text
Probemos Documenter V2 sólo con datos sintéticos del piloto.
Cargá artifact-generation y las skills de formato pertinentes.
Validá artifact-studio/fixtures/document-spec.json y generá PDF, DOCX y PPTX.
Ejecutá checks y previews. Pedile al subagente visual-qa que abra cada imagen de
cada formato y reporte severidad/ubicación/problema/fix, no sólo un contact sheet.
No delegues planificación/render por ritual; la QA independiente sí es obligatoria.
Corregí sólo el spec si hay un problema abordable sin cambiar significado ni el
renderer; máximo tres ciclos. Reportá las limitaciones editoriales no resueltas.
Después probá service-flow.json y narrated-sequence.json del mismo directorio,
con outputs locales, verify-receipt (incluyendo spec), check SVG y revisión visual.
No usar negocio, Confluence, servicios externos, corpus, installs o shell.
No abrir canvas en esta primera fase. Terminá con paths, checks y QA real.
```

Luego, en un workflow separado, pedir canvas sintético, screenshot, export editable
y stop. Si necesita frontend, el operador puede abrir el loopback en su navegador
y confirmar en el mismo chat; dejar el workshop y la pestaña abiertos hasta completar
la captura. Alternativamente, usar navegador headless autorizado en una sesión de
rol técnico sin afectar browsers/login/takeover ajenos; Documenter no obtiene
Playwright por este incremento. Confirmar Plan/Build ocultos.

## Resultado real aportado por el operador

Las capturas muestran spec válido, fonts, render de los tres formatos, checks y
previews; Documenter comunica hallazgos de visual-qa tras abrir las 16 imágenes y
modifica sólo el spec para unidades, atribución y etiqueta del diagrama. Se ven
revalidación/rerender/previews, continuación de la QA y dos ciclos de corrección.
El usuario envió la última revisión a background con Ctrl+B. El padre primero
reportó correctamente que la revisión seguía pendiente, sin aprobación final;
tras `Visual-Qa finished`, emitió un cierre actualizado.

El cierre informa inspección de las 16 imágenes actuales, sin MAJOR/CRITICAL y con
dos MINOR pendientes: atribución superpuesta al pie en PPTX slide 2, y blancos/
separación amplia del diagrama en PDF/DOCX. **Flujo real multiformato + QA +
continuación/background nativo confirmado por el operador en ese alcance**.
La cobertura visual es la reportada en las capturas del flujo real; no se volvieron
a inspeccionar aquí los archivos finales ni sus editables. VISUAL-FINDINGS.json
conserva los hallazgos de la fixture inicial, no el estado del spec corregido por
el operador. No atribuir a esta prueba publicación remota, accesibilidad o edición
nativa en Office. No repetir apply o la prueba ya confirmada por ritual.

### Diagramas standalone y canvas — confirmación posterior

El operador aportó el cierre de ambos diagramas semánticos en una pasada, sin
modificar fixtures, renderers o dependencias: SVG/PNG/PDF, receipts verificados con
specs originales y hashes (service flow 7/7; narrated sequence 8/8), checks SVG
de parse/límites/geometría/solapamientos válidos y PNG abiertos por visual-qa sin
hallazgos. **Los PDF standalone no se inspeccionaron visualmente**: generación de
los tres formatos confirmada en el flujo, aprobación perceptual sólo de los PNG.

Canvas: start propio, dos cajas/flecha, cambio de color y export `.excalidraw`
reportados correctos. La primera captura falló por requerir frontend conectado;
el agente pidió abrir el loopback y dejó pendiente QA/cierre, sin instalar ni
adjuntarse a otro servicio. Tras el operador abrir el navegador y confirmar en
el mismo chat, se ve screenshot exitoso sobre el canvas existente (sin restart/
recreación), visual-qa y continuación para confirmar inspección, luego stop. El
cierre reporta PNG abierto con etiquetas/flecha/colores correctos, sin cortes ni
superposiciones; fuente exportada previamente y `stopped: true`. **No se verificó
el editable ni se reexportó**. Es evidencia de capturas del operador, no una nueva
inspección directa de archivos/puerto desde este agente.

Con esto se cierra la prueba funcional local acordada de Documenter: multiformato,
QA/delegación/background, diagramas y canvas. No ampliar el cierre a todos los
formatos/editables ni a paridad total del addon V1; no repetir pruebas por ritual.

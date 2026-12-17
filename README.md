# super-turing-opencode-documents

## V2 vigente — 2026-11-19

Lectura documental, siete roles, ocho tools, canvas y programas legacy completos
integrados en el harness gestionado 2.2.7 instalado/auditado. Los prototipos estáticos
se retiraron del código actual y no limitan fuentes propias. Actualizar no publica Confluence,
Gamma ni documentos reales; mantiene las confirmaciones y el QA independiente.
Los instaladores shell siguientes son V1. Para V2 usar la coordinación de Core;
Artifact Studio se instala desde su lockfile en la nueva generación de fuentes.
La composición V2 para Linux x64 resuelve los enlaces locales `current` y
`d2-current` del runtime gestionado y fija rutas físicas en comandos, skills y
herramientas. Admite Quarto 1.10.18/1.11.9 y D2 0.7.1/0.9.0. Verifica hashes
del launcher, `quarto.js`, Typst y D2 al componer, no del árbol entero ni de
una descarga. Si un pin difiere se detiene sin instalar ni elegir otra versión.
Mantener las versiones de retorno y recomponer para cambiar la selección.
Las secciones de piloto de abajo conservan evidencia histórica, no el estado actual.

Addon portable para OpenCode que convierte contenido bien redactado en
documentos presentables y listos para entregar. La generación profesional
multiformato vive en [Artifact Studio](./artifact-studio/README.md).

Para clientes locales que no usan el host OpenCode, hay un
[piloto MCP de Documenter](./v2/documenter/mcp/README.md) que consume el mismo
runtime publicado. No cambia el flujo nativo ni se instala por defecto.

## Piloto OpenCode V2 oficial

El primer incremento V2 cubre **lectura de adjuntos desde planner**: helper y
registro canónicos, skill y fixtures públicas. Está aplicado al workshop y el
operador confirmó lectura real de texto y las dos páginas renderizadas. No instala conversores
ni activa publicación, diagramas/canvas o escritura remota. Ver
[v2/reader/README.md](v2/reader/README.md) para evidencia, límites y procedimiento.

El segundo incremento incorpora **Documenter local completo de Artifact Studio**:
siete agentes, ocho tools, PDF/PPTX/DOCX, diagramas semánticos y canvas editable.
La integración aislada está validada y el operador confirmó en el workshop el flujo
multiformato con QA independiente, correcciones y subagente nativo en background.
También confirmó diagramas standalone (receipts/checks y QA de PNG) y canvas hasta
captura, QA y stop propio. PDF standalone y edición del `.excalidraw` no inspeccionados.
No activa publicación remota ni el ejecutor legacy
QMD/ODT. Ver [v2/documenter/README.md](v2/documenter/README.md).

El candidato general recupera `/publicar-documento` y `/crear-diagrama` **como V1**:
sin agente forzado, con los tres programas originales QMD/D2/Typst y plantillas
completas. Sólo se adaptan rutas config/HOME/flags existentes de runtime al perfil
aislado. Documenter conserva edit:allow y shell deny; las tools generales mantienen
destinos del proyecto/defaults V1. La migración no exige QMD canónico/estático,
Bubblewrap, nombre nuevo o convertir fuentes a DocumentSpec. El experimento
`document-qmd`/`document-editable` quedó en el historial Git; no es un camino
alternativo de publicación. Prueba local de QMD/estilo propios, PDF/DOCX/ODT y previews, actualización
de entrega, D2/Typst propios OK; no certifica fidelidad universal o QA independiente.

Confluence conserva las dos tools nativas V1 de crear/actualizar sólo Documenter
con ask; técnicos readonly. No writer/protocolo prepare/commit nuevo. Metadata real
estructural/técnica ya capturada/revisada: classic-page requiere draft/full y su
snapshotToken, guías de formato/espacio según backend. Lecturas auxiliares acotadas
y permisos/transporte de writer probados en MCP simulado; sin llamada real nueva
de guía/espacio/página/publicación. No instalado ni aplicado al workshop. Ver
[v2/confluence/README.md](v2/confluence/README.md).

## Qué agrega

- lectura de adjuntos desde `planner` mediante `document-review` y la skill
  `lectura-documental`, sin shell general ni edición del documento original;
- skill global `publicacion-documental`;
- comando `/publicar-documento`;
- plantillas `trabajo-practico` e `informe-profesional`;
- skill `diagramacion-tecnica` y comando `/crear-diagrama`;
- canvas Excalidraw local editable mediante `/canvas`, con skill y tool acotada;
- runtime Quarto fijado e instalado en user-space;
- runtime D2 fijado para flujos, procesos y arquitecturas reproducibles;
- renderer semántico SVG para flujos numerados entre servicios;
- renderer de secuencias narradas con lifelines y anotaciones técnicas;
- publicación PDF mediante Typst;
- salida editable DOCX u ODT mediante Quarto/Pandoc;
- `reference.odt` propio con A4, tipografías y jerarquía visual coherentes;
- saltos de página portables entre Typst, DOCX y ODT;
- páginas de QA visual del PDF y, cuando está LibreOffice, de cada editable.
- framework TypeScript `Artifact Studio` con `DocumentSpec`, themes, Typst,
  PptxGenJS, docx.js, Vega-Lite, D2, CLI, tests y QA estructural/visual;
- overlay OpenCode con agente principal, subagentes delimitados, skills,
  comandos y custom tools.

Las tools `artifact-*` se ocultan globalmente: solo `documenter` y
`artifact-renderer` acceden al conjunto completo, incluido
`artifact-service-flow` y `artifact-narrated-sequence`, mientras `visual-qa`
recibe únicamente preview y validación.
La tool `excalidraw-canvas` también se oculta globalmente y se habilita solo en
`documenter`; opera un runtime Node pineado bajo demanda, limitado a
`127.0.0.1:3000` y a archivos dentro del proyecto activo.

Cuando está instalada la integración opcional Atlassian Rovo MCP v2,
`documenter` puede leer, crear bajo un padre explícito y actualizar páginas
Confluence con los permisos del usuario autenticado. `createConfluenceContent`
también soporta otros tipos de contenido del lado de Atlassian, por lo que la
restricción a páginas es un guardrail del agente, no una capacidad separada del
MCP. Borrado, restricciones, administración de espacios y escritura Jira siguen
fuera de la allowlist; cada creación o actualización remota conserva
confirmación interactiva.

El PDF es el artefacto canónico. DOCX y ODT son acompañantes editables y no se
promete paridad visual exacta entre motores.

El contenido y las correcciones se mantienen en QMD. Los editables no son una
segunda fuente maestra: se regeneran desde el mismo QMD que produce el PDF.

## Activos organizacionales privados

El addon es genérico y no versiona logos, membretes, paletas ni documentos de
una organización concreta. Cuando exista una plantilla oficial sensible, el
archivo debe permanecer en almacenamiento privado machine-local fuera de Git.
La memoria durable puede conservar únicamente el perfil editorial, un
identificador, la ruta local, el checksum y las restricciones de uso.

Documenter prioriza esos activos aprobados cuando el contexto organizacional
coincide, verifica el archivo y su checksum cuando estén registrados, y evita
copiarlo al addon o al repositorio del proyecto. Si no se pide un formato
específico, el default para documentos distribuibles es PDF más DOCX editable.
“Breve” describe economía de información respecto del objetivo; no implica una
cantidad fija de páginas salvo que el contexto la establezca.

Los diagramas siguen el mismo principio: el archivo `.d2` es la fuente y el
SVG/PNG es un asset generado. El addon incluye perfiles claros para documentos
y oscuros para láminas técnicas, además de plantillas de flujo y arquitectura.
Para PDF se prefiere SVG; cuando también se entrega ODT/DOCX se recomienda PNG
de alta resolución para evitar diferencias de interpretación SVG en LibreOffice.
El perfil `neon-blueprint` agrega una plantilla 16:9 compuesta en Typst con
título, diagrama, tarjetas e indicadores para publicaciones o presentaciones.

## Instalación

```bash
bash scripts/install.sh
```

El runtime se instala, por defecto, bajo:

```text
~/.local/share/super-turing-opencode-documents/runtime/
```

Incluye links administrados para Quarto, D2 y Excalidraw Canvas. No requiere
`sudo` y no reemplaza instalaciones globales de esas herramientas.

## Uso

### Leer adjuntos desde planner

```bash
python3 ~/.config/opencode/scripts/planner_shell.py helper document-review \
  --source "tmp/TICKET/adjuntos/documento.odt" --render
```

El helper devuelve rutas de texto paginado, PDF derivado e imágenes PNG. El agente
debe abrirlas con Read: la conversión por sí sola no implica revisión. Soporta
ODT/DOC/DOCX/RTF/PDF, presentaciones y planillas habituales, texto UTF-8 e imágenes.
Usa Python 3 estándar, LibreOffice y Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`);
no instala dependencias del sistema ni hace OCR automáticamente.

Solo admite archivos del proyecto activo y escribe derivados bajo
`tmp/document-review/`, sin mutar el original ni habilitar escrituras de aplicación.
La declaración `planner-helpers/documents.json` se instala/desinstala con el addon;
no requiere ampliar permisos Bash ni habilitar tools de publicación para planner.
El perfil temporal deshabilita macros no confiables y actualización de enlaces
Writer/Calc, pero no es un sandbox OS/red ni garantiza ausencia de tráfico de red;
mantener los conversores actualizados y usar aislamiento aprobado para archivos hostiles.
Límites: 50 MiB de entrada, 200 MiB expandidos para paquetes Office, 1000 páginas,
20 MiB de texto y 20 páginas renderizadas por llamada. La conversión puede omitir
comentarios, cambios controlados y contenido oculto; no garantiza fidelidad total.
Formatos: ODT/DOC/DOCX/RTF, PPT/PPTX/ODP, XLS/XLSX/ODS, PDF,
TXT/MD/CSV/TSV/JSON/XML/HTML UTF-8 y PNG/JPG/JPEG/WebP/GIF.
Ver el flujo operativo en [`lectura-documental`](skills/lectura-documental/SKILL.md).

### Publicar documentos

Desde OpenCode:

```text
/publicar-documento trabajo-practico sobre arquitectura de software
```

Desde terminal:

```bash
python3 ~/.config/opencode/scripts/publish_document.py \
  --source ./entrega/documento.qmd \
  --output-dir ./entrega/final \
  --editable odt
```

Para generar un diagrama:

```bash
python3 ~/.config/opencode/scripts/render_diagram.py \
  --source ./entrega/assets/diagrams/proceso.d2 \
  --output-dir ./entrega/assets/generated \
  --profile document-light \
  --format svg
```

Usar `--profile poster-dark` para una lámina técnica oscura y `--format both`
cuando también se requiera PNG de alta resolución.

Para un diagrama editable e iterativo:

```text
/canvas arquitectura de la aplicación con frontend, API y PostgreSQL
```

El comando inicia bajo demanda un canvas en `http://127.0.0.1:3000`. La escena
de trabajo vive en memoria: antes de cerrar se exporta una fuente
`.excalidraw` dentro del proyecto y, cuando haga falta, un PNG/SVG derivado.
No se expone la operación externa de share.
La integración usa el proyecto MIT
[`yctimlin/mcp_excalidraw`](https://github.com/yctimlin/mcp_excalidraw); el
addon fija la versión y conserva su runtime separado del código propio.

### Frontera de seguridad del canvas

El runtime upstream pineado contiene advisories transitivos de npm en librerías
de Excalidraw/Mermaid sin upgrade compatible disponible en esa release. Por eso
esta integración lo trata como workbench local de confianza: bind exclusivo a
loopback, tool visible solo para `documenter`, paths confinados al worktree y
sin operaciones de Mermaid ni share. No importar escenas no confiables ni
exponer el puerto en red; actualizar el pin cuando upstream publique una línea
compatible que resuelva esos advisories.

Para un flujo numerado entre servicios:

```bash
corepack pnpm --dir artifact-studio artifact service-flow \
  ./entrega/assets/diagrams/flujo/spec.json \
  --output ./entrega/assets/generated \
  --name flujo \
  --format all
```

La plantilla `documents/diagrams/templates/flujo-servicios/spec.json` modela
carriles, componentes y pasos sin coordenadas. El resultado incluye SVG
canónico, PNG de alta resolución y PDF de una página alta. Las flechas se pueden
activar o desactivar mediante `connectors` sin cambiar la secuencia numerada.
La entrega se prepara en staging y reemplaza el conjunto anterior únicamente
cuando todos los formatos y controles deterministas pasan. El archivo
`<nombre>.service-flow-report.json` registra hashes de fuente y artefactos,
checks, diagnósticos y evidencia de la entrega atómica.

Para una secuencia técnica extensa con lifelines:

```bash
corepack pnpm --dir artifact-studio artifact narrated-sequence \
  ./entrega/assets/diagrams/secuencia/spec.json \
  --output ./entrega/assets/generated \
  --name secuencia \
  --format all
```

La plantilla `documents/diagrams/templates/secuencia-narrada/spec.json` modela
participantes, agrupaciones, mensajes, procesamiento interno, persistencia,
estados y notas sin coordenadas manuales.
Su `<nombre>.narrated-sequence-report.json` usa el mismo contrato de receipt y
preserva el último conjunto válido si falla validación, render o commit.

Para verificar posteriormente los artefactos y, opcionalmente, los bytes exactos
del spec fuente:

```bash
corepack pnpm --dir artifact-studio artifact verify-receipt \
  ./entrega/assets/generated/secuencia.narrated-sequence-report.json \
  --spec ./entrega/assets/diagrams/secuencia/spec.json
```

El verificador resuelve los artefactos junto al receipt, no sigue rutas externas
declaradas dentro del JSON y retorna exit code `1` ante archivos faltantes,
symlinks, cambios de tamaño/hash o un contrato de receipt inválido.

Como control geométrico adicional, `artifact check <diagrama.svg>` usa
Chrome/Chromium —si está disponible— para medir bounds reales de texto, canvas y
grupos semánticos. Este control es estructural y no sustituye la inspección
visual del SVG/PNG/PDF.

La plantilla `infografia-neon` se genera en dos pasos: primero su `diagram.png`
con `render_diagram.py --profile neon-blueprint` y luego la lámina completa con
`render_infographic.py`.

Para un salto explícito compatible con los tres formatos, usar un bloque raw
TeX en el QMD:

````markdown
```{=tex}
\newpage
```
````

El reporte registra el QA canónico bajo `qa` y el de editables bajo
`editableQa`. Las imágenes quedan en `qa/` y `qa-editable/` respectivamente.

## Mantenimiento del reference ODT

El binario versionado se deriva del `reference.odt` del Pandoc fijado:

```bash
python3 scripts/build_reference_odt.py \
  --quarto ~/.local/share/super-turing-opencode-documents/runtime/current/bin/quarto \
  --output documents/reference/reference.odt
```

## Lifecycle

```bash
bash scripts/status.sh
bash scripts/uninstall.sh
bash scripts/uninstall.sh --remove-runtime
```

Ver [INSTALLATION.md](./INSTALLATION.md) para opciones y dependencias.

## Licencia

MIT. Quarto, Pandoc, Typst y D2 conservan sus respectivas licencias upstream.

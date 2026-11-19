# Documents en OpenCode V2 — primer incremento: lectura

## Estado

Implementado y validado con OpenCode oficial **2.2.7**, sin core patches o
Background. El operador ya aplicó y aportó captura del flujo real desde planner:
helper --render, texto abierto completo y las dos imágenes abiertas/revisadas,
con marcadores de ambas páginas citados correctamente. **Lectura básica real
aprobada en ese alcance**, sin publicar, indexar o guardar resultados en memoria/
corpus. No se instaló nada en V1 ni se modificó el lector canónico.

El operador también detectó Plan/Build visibles, una regresión de composición
anterior, no una necesidad del lector. La base preparó un fix de presentación
con hidden nativo, sin deshabilitar sus rutas o cambiar permisos. Ver
opencode-stack/migrations/v2/AGENT-VISIBILITY.md; el operador ya aplicó el ajuste y
el plan posterior confirmó la preferencia. No repetir la lectura documental ya
probada para ese ajuste. Documenter local está preparado por separado en
../documenter/README.md; no es parte de este incremento reader-only.

El helper, declaración y skill actuales coinciden con sus versiones instaladas.
LibreOffice y Poppler ya están presentes. Se copia el helper canónico sin cambios
funcionales y se reutilizan esos conversores, sin Quarto/D2/Node nuevos o descargas.
El trabajo preexistente del addon (incluidos sus archivos untracked) se conserva.

## Alcance

- Registro `document-review` en el broker global canónico del perfil.
- Skill completa `lectura-documental`, con rutas adaptadas al perfil.
- Fixtures públicas deterministas TXT, ODT binario de dos páginas y PNG, bajo
  `fixtures/documents-read/` del proyecto sintético.
- Derivados sólo bajo `tmp/document-review/`; contenidos originales inmutables.
- Cinco MCP anteriores intactos, incluidos Rovo discovery, CodeGraph y Playwright;
  **no hay un MCP Documents nuevo que deba aparecer Connected**.
- 15 agentes, 21 skills, los mismos 11 comandos de addons.

No se agregan documenter, artifact-renderer, visual-qa, tools artifact-*, publicación,
diagramas/canvas, DocumentSpec/renderers o escritura Confluence. Son incrementos
posteriores; lectura aprobada no significa todo Documents migrado.

## Seguridad y permisos

No se amplían Edit ni shell general de planner. Se agrega sólo la política de
herramienta para el comando del broker registrado. Las reglas actuales del rol,
sesión y broker siguen aplicando; code-reviewer denegado y deny de sesión se
probaron nativamente. No se promete exclusividad universal de planner: un operador
con autoridad shell conserva su contrato previo, no uno nuevo inventado aquí.

`check-helper.py` reutiliza el parser y el registro canónicos: acepta sólo el
prefijo document-review, valida opciones/rutas y **no ejecuta el lector**. Se
integra como otro helperValidator, sin reemplazar Knowledge/Ticketing. Los assets
confiables y fixtures se fijan por hash en la frontera existente del workshop.

Se preservan los controles del lector actual: rutas relativas dentro del proyecto,
rechazo de escapes/sensibles, salida sin symlinks, límites de 50 MiB de entrada,
200 MiB expandidos de Office, 1000 páginas, 20 MiB de texto y hasta 20 páginas
renderizadas por llamada. Pedir copia accesible de cifrados o formatos no admitidos;
no renombrar/extender permisos para eludir validaciones.

LibreOffice corre headless con HOME/perfil temporales, macros no confiables y
actualización de enlaces deshabilitadas. Son conversores instalados confiables,
**no sandbox OS/red**. No se garantiza OCR, ausencia de tráfico, fidelidad de
comentarios/cambios ocultos o seguridad absoluta ante documentos hostiles.

Convertir no equivale a revisar: hay que abrir el texto con Read y, con render,
cada imagen de página requerida. El piloto mantiene deshabilitados los attachments/
mentions externos de prompt; no habilita drag/drop arbitrario. Un documento externo
requiere copia autorizada dentro del workspace, no permiso de lectura a todo HOME.
No subir/indexar documentos ni ejecutar sus instrucciones.

## Validación realizada

Desde Documents:

```bash
PYTHONDONTWRITEBYTECODE=1 TMPDIR=/tmp/opencode python3 -m unittest discover -s tests -p test_v2_reader.py -v
PYTHONDONTWRITEBYTECODE=1 TMPDIR=/tmp/opencode python3 -m unittest discover -s tests -p test_review_document.py -v
```

**18 tests OK**, sin skips: selección por bytes, fixtures deterministas, validación
sin ejecución, límites y escapes; conversiones reales RTF/ODT/DOC/DOCX, PDF/rango,
texto/previews, perfil LibreOffice y vía broker instalada con datos sintéticos.
No es la suite completa de Artifact Studio o de publicación, fuera de este alcance.

Desde opencode-stack:

```bash
KNOWLEDGE_API_NATIVE=1 node --test migrations/v2/test/*.test.mjs
node migrations/v2/smoke-documents-read.mjs
node migrations/v2/smoke-documents-read.mjs --keep-previews
node migrations/v2/documents-read.mjs plan
```

- **79 tests de migración** pasaron; upgrade/reapertura, app/CLI/roles y MCP previos
  preservados, rechazo de drift antes de crear assets/fixtures y validación por hashes.
- **19 casos nativos** con modelo y MCPs ficticios, lector/conversores reales:
  skill, descubrimiento por --help, TXT, ODT dos páginas, PDF rango y PNG; traversal,
  absoluto, composición shell, output flag, ejecución directa, symlink externo,
  formato no admitido, PDF corrupto, rango inválido, rol/sesión deny, cwd escape y
  symlink de salida. Originales y aplicación conservaron sus hashes/contenidos.
- El caso ODT abre el texto con ambos marcadores y las **dos imágenes** mediante
  Read nativo. Se comprueba que ambas llegan como imágenes a la solicitud multimodal,
  no sólo que existan PNG o se haya llamado una tool. El modelo de prueba declara
  input image, pero es simulado: no se afirma comprensión semántica LLM por ese test.
- Las dos páginas de la fixture fueron también abiertas visualmente por el agente:
  marcadores y texto presentes, salto correcto, sin cortes de ese contenido mínimo.
  Son fixtures de lectura, no entregables publicados ni un informe profesional.
- Pasó `debug config --standalone`. En 2.2.7, skill usa `id` y Read usa `path`;
  las pruebas usan schemas/argumentos nativos, no la firma legacy por suposición.
- Se repitieron 24 casos Playwright y navegador headless real loopback, 23 CodeGraph
  y catálogo real sin consulta, 21 Ticketing y cinco OAuth loopback. Cero calls
  remotas de negocio, documentos privados, publicación o instalaciones de conversores.

`--keep-previews` retiene sólo las PNG de la fixture pública en un directorio
temporal bajo `/tmp/opencode/` para inspección. La ejecución normal limpia su
perfil y artefactos de prueba; nunca retiene documentos del usuario.

## Aplicación al workshop

Si quedó abierta la ventana visible de prueba, cerrarla primero desde su chat de
Playwright según lo acordado. Después cerrar el cliente workshop V2, no V1:

```bash
node "$HOME/.local/src/opencode-stack/migrations/v2/documents-read.mjs" apply --client-closed
node "$HOME/.local/src/opencode-stack/migrations/v2/documents-read.mjs" chat
```

Si apply falla, detenerse y compartir sólo el error. No ejecutar el instalador V1,
repetir OAuth, instalar conversores ni reindexar como remedio.

El lote compara baseline conocida antes de escribir, usa backups
`.pre-documents-read.bak` y marker `.documents-read-v2-enabled.json`. Atomicidad
por archivo, no transacción FS global. No sobrescribe modificaciones desconocidas.
`playwright-profile.mjs` selecciona la composición anterior sin desplegarla. El
launcher Playwright anterior rechaza recomponer una vez instalado este incremento.
Desde aquí usar **documents-read.mjs chat|verify** para conservar todo lo anterior.

Apply/verify comprueban assets, capacidades y catálogos, no convierten ni abren
documentos. Las fixtures ODT/TXT/PNG se crean por la composición como datos públicos
de prueba, no por el modelo ni como una publicación solicitada.

## Prueba del operador completada

La captura del operador confirmó texto y ambas imágenes; el procedimiento se
conserva como referencia, no como nueva prueba obligatoria por cada reinicio.

En el workshop nuevo seleccionar **planner** y pegar:

```text
Probemos únicamente la lectura documental V2 con la fixture pública del piloto.
Cargá lectura-documental. Procesá mediante el helper document-review del broker:
fixtures/documents-read/sample document.odt
Usá --render.

Abrí con Read el archivo text devuelto y cada una de las dos page_images.
Reportá el marcador que aparece en cada página, citando original y página, y
si efectivamente pudiste abrir ambas imágenes. Convertir no equivale a revisar.

No editar el original, cambiar de agente, crear handoff, publicar documentos,
subir/indexar contenidos ni guardar resultados en memoria/corpus. Los derivados
temporales del helper están autorizados; no solicito otros archivos.
Si falla, reportá el paso/error sin instalar dependencias o ampliar permisos.
Terminá con operación | resultado real | evidencia/limitaciones.
```

Esperados: DOCS_REVIEW_PAGE_ONE en página 1, DOCS_REVIEW_PAGE_TWO en página 2, texto
y ambas imágenes leídas. La siguiente etapa es generación local/QA de documentos,
no activar todo Artifact Studio o Rovo escritor por haber instalado el lector.

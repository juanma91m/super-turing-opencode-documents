# Documents V2 — entradas locales y ODT derivado

**Estado vigente tras comparación V1:** este directorio contiene prototipos de la
migración anterior, no el contrato del harness general. document-qmd/document-editable
ya no se componen por defecto (sólo compatibilityPrototype en tests aislados). V1
tenía los tres programas originales de QMD/D2/Typst y comandos sin agente forzado;
ahora se copian sin cambios con sus plantillas y flags de runtime existentes.
No se exige plantilla canónica/header estático, nombre nuevo, no-overwrite,
Bubblewrap o un formato derivado para reemplazar el flujo existente. La política
"migrar completo sin reglas nuevas" rige sobre las propuestas históricas de abajo.
Ver ESTADO-CORTE.md y v2/documenter/test/parity.test.mjs para el incremento vigente.

## Estado y criterio

Incremento del **candidato general**, probado con OpenCode oficial2.2.7; no aplicado
al perfil instalado o workshop. Recupera `/publicar-documento` y `/crear-diagrama`
como entradas a Documenter y agrega `document-editable` para ODT compañero desde
DOCX explícito y DocumentSpec validado. El incremento posterior aprobado agrega
`document-qmd` **sólo para Documenter**, para QMD estático canónico preservado con
aislamiento FS/red y permiso, no master-dev ni shell general. Detalle actual en
[LEGACY-CONTRACT.md](LEGACY-CONTRACT.md). **D03 sigue parcial**: no es QMD arbitrario
ni paridad de D2/Typst/perfiles libres, Confluence escritor o Gamma.
No se retiran esas capacidades ni se consideran exclusiones aprobadas.

El default del owner exige DocumentSpec y no-shell en Documenter. Copiar los
wrappers V1 como tools permitiría ejecutar fuentes/filtros legacy fuera de esa
frontera. Por eso este incremento amplía la ruta nativa sin fingir equivalencia:
si se pide conservar QMD/style.typ/reference.odt/.d2/.typ o estética legacy exacta,
debe usar la ruta estática aprobada si cumple su perfil o declararse pendiente,
no reinterpretar/convertir automáticamente la fuente.
La skill legacy del candidato lleva un aviso específico; los assets V1 no cambian.

## Entrada y ejecución

```json
{
  "source": "artifact-studio/artifacts/output/informe.docx",
  "spec": "artifact-studio/informe.json",
  "name": "informe-revision-01"
}
```

- Tool sólo para documenter/artifact-renderer, con `document-editable-write:ask`.
  Actor externo bloqueado incluso con allow de sesión; no shell/Edit general o
  remoto nuevo. Los siete agentes y ocho tools del workshop legacy no se alteran:
  registro extra sólo si existe opción `compatibility` del builder general.
- Source DOCX existente en el área de finales; spec JSON bajo artifact-studio del
  proyecto. Nombre simple nuevo, sin output-dir/binary/CLI/formato/skip-QA elegidos
  por el modelo. El runtime existente valida realmente el DocumentSpec, no una
  declaración del agente. El DOCX debe haberse generado de ese spec: el vínculo de
  hashes **no prueba correspondencia semántica** y el reporte lo dice.
- Entry points locales `/usr/bin/libreoffice`, pdfinfo y pdftoppm seleccionados por
  metadata/realpath y SHA; sin instalación/update/download o perfil del usuario.
  Pin de esos entry points no es un bundle firmado de todas sus dependencias OS.
- Helper Python aislado -I/-B y SHA antes de cada uso. Subprocess argv fijo, sin
  shell libre ni secretos/proxies/preloads heredados. LibreOffice usa perfil/HOME
  temporales propios, macros en nivel3 y actualización automática de links off.
  No attach a instancia del usuario; no `--accept`/UNO server/URL arbitraria.
- Antes del permiso: valida rutas/package y obtiene hashes, sin convertir/escribir
  artefactos. Tras permiso: valida spec y revalida hashes antes de convertir. Copia
  sólo el DOCX a staging propio; originales inmutables. Cambios durante aprobación,
  runtime drift, symlinks/hardlinks, dotenv/keys y rutas fuera de scope fallan.
- Rechaza Office macros/embeddings, recursos externos salvo enlaces hyperlink
  pasivos, campos DDE/INCLUDE/LINK activos y paquetes ZIP inseguros/duplicados.
  Es screening de DOCX locales generados, **no sandbox OS/red ni lector de Office
  hostil**, garantía de cero tráfico o protección universal contra bugs del conversor.

## Entrega y fallos

LibreOffice convierte DOCX→ODT y ODT→PDF de QA; Poppler genera **todas** sus páginas.
DOCX/artefacto máximo50MiB, ZIP expandido200MiB/4000 entradas, previews200MiB,
1–100 páginas. No hay entrega parcial de QA para superar el límite. Cada comando
local tiene timeout120s; wrapper con cancelación del grupo propio y bound300s.

Finales: `artifact-studio/artifacts/output/<name>-odt/<name>.odt` y conversion.json.
Previews: `artifact-studio/artifacts/previews/<name>-odt/`, PDF e imágenes. Carpetas
publicadas0700, archivos0600. No se modifica el PDF canónico de DocumentSpec; el PDF
de conversión es sólo QA del editable. Corregir spec/regenerar, no editar el ODT
como fuente paralela; una nueva revisión requiere un nombre nuevo.

Lock cooperativo por nombre con owner/inode y creación exclusiva. Destinos existentes
no se adoptan, borran ni reemplazan; staging propio se limpia ante fallos normales.
Se publican los dos directorios y por último el reporte: **no transacción global**.
Un crash/cancelación puede dejar lock/staging o conjunto incompleto sin receipt;
requiere reconciliación explícita, sin auto-cleanup/adopción o éxito supuesto.
No hay sandbox frente a procesos confiables del mismo UID ni rollback de fuentes.

`visualQa:pending-independent-review` siempre. DOCX→ODT puede cambiar geometría,
paginación o semántica Office; PDF/receipt/éxito de conversión no aprueban calidad.
Los comandos exigen visual-qa independiente de cada página/slide de todos los
formatos solicitados y un máximo de tres ciclos. No habilitan Gamma o Rovo escritor.

## Evidencia del primer incremento ODT (previa a QMD)

```text
node --test v2/compatibility/editable.test.mjs v2/documenter/test/*.test.mjs
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test*.py'
```

- **8 Node OK** (1 integración nueva+7 contratos),37 Python OK (6 nuevas pruebas).
- Host oficial, DOCX de DocumentSpec público sintético y conversión LibreOffice real;
  cuatro páginas finales, package ODT válido, inputs sin cambios, modos0700/0600.
  Repetición/deny/rechazo interactivo/actor indebido no publican ni sobrescriben.
  Dos slash commands realmente enrutan a documenter desde master-dev; shell deny.
 12 requests mock explícitos,0 inferencia/proveedor/servicio remoto real.
- Inspección visual directa de las cuatro PNG: legibles, sin cortes/solapamientos
  o página vacía; portada/índice sobrios pero sobredimensionados para esta muestra.
  Un salto redundante de la fixture se corrigió **en el spec**, no en el ODT. No es
  aprobación de un entregable real ni QA independiente: el rol activo no delega.
- Base66 Node+3 Python/41 casos compuestos OK, debug config oficial aislado y
  catálogo legacy Documenter sin renders/canvas/inferencia regresionados. No nueva
  prueba humana del workshop. Plan real34 comandos/223 assets,not-prepared/
  not-distributed,0 writes/host;22 roles/33 skills/7 registros/5 MCP preservados.

## Continuación

La frontera Quarto se contrastó con el pin1.10.18: --no-execute no impide un filtro
Lua seleccionado. El usuario corrigió/aprobó la ruta utilizable por Documenter,
no una herramienta sólo de master-dev. Ya implementada/probada como subconjunto
estático con Bubblewrap obligatorio y componentes fijos, sin comandos del contenido.
Estado actual:10 Node/45 Python owner,34 comandos/225 assets en candidato sin
preparar/distribuir. Contrato/límites/evidencia en [LEGACY-CONTRACT.md](LEGACY-CONTRACT.md).

Resolver el resto QMD/Quarto y diagramas legacy exactos sin shell oculto ni pérdida silenciosa;
después integración remota Documents↔Ticketing manteniendo las lecturas y denegaciones
de roles técnicos. Un grant writer no debe abrir otros tipos/roots/actores ni saltar
lectura fresca/confirmación. No iniciar publicaciones reales para validar contratos.
Notifier/atribución/AUNE/proyectos/historial/backup/corte conservan sus gates.

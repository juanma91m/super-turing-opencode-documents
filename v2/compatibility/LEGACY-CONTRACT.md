# QMD estático V2 — herramienta de Documents utilizable por Documenter

**Histórico, fuera del harness general:** el usuario aclaró que quiere paridad V1,
no este subconjunto/reglas nuevas. El prototipo sólo se conserva opt-in para tests.
Los tres helpers y dos comandos originales QMD/D2/Typst vuelven a la composición,
sin encabezado/estilo/directorio canónico impuesto. No usar este documento como
una exclusión del resto del harness ni como requisito de migración/corte.

## Estado y decisión aprobada

Implementado/probado en el **candidato general**, no instalado ni aplicado al
workshop. El usuario corrigió la propuesta inicial: mover la herramienta sólo a
master-dev dejaba a Documenter sin acceso y no resolvía el riesgo del motor.
Se aprobó la excepción local: **document-qmd sólo para Documenter**, manteniendo
DocumentSpec como default de trabajo nuevo, sin shell, otros agentes o delegación
adicional. AGENTS del owner y prompts del candidato reflejan ese alcance.

La excepción preserva QMD estático de dos perfiles canónicos. **No es soporte de
todo QMD ni cierre completo de D03**: código, filtros/hooks/extensiones del contenido,
plantillas arbitrarias y D2/Typst legacy libres siguen sin habilitar; tampoco remoto.
No quedaron excluidos por omisión ni se convierten a DocumentSpec automáticamente.

## Contrato tipado y fuentes

```json
{
  "source": "artifact-studio/informe/source.qmd",
  "template": "informe-profesional",
  "name": "informe-revision-01",
  "editable": "both",
  "assets": ["assets/diagrama.png"]
}
```

- Actor único documenter; `document-qmd-publish:ask` sobre fuente/perfil/hash de
  conjunto/destinos. Master-dev y especialistas no obtienen acceso con allow de
  sesión. Tampoco se concede shell/Edit general o cambia la cadena de delegación.
- Perfiles `trabajo-practico` e `informe-profesional`, completos. Header coincide
  línea a línea con la plantilla; sólo título/subtítulo/autor/fecha se editan como
  strings JSON entre comillas (date:today también se reconoce). Formato, indentación,
  claves extra/duplicadas, alias YAML, engine, includes y filtros nuevos se rechazan.
  Es contrato de esos perfiles, **no un parser general de YAML**.
- QMD existente y style.typ canónico en su carpeta, bajo artifact-studio/. Estilo
  debe coincidir con SHA del perfil; no se reemplaza/reinterpreta en silencio.
  Se preservan bytes de QMD/estilo/assets, con hashes previos y posteriores al permiso.
- Hasta32 imágenes PNG/JPEG/SVG locales relativas y32MiB por conjunto; lista explícita
  debe coincidir exactamente con referencias observadas. Sin ../, symlinks/hardlinks,
  rutas sensibles, includes remotos, SVG con script/foreignObject/href externo o
  imports CSS. Otros assets/features fallan en vez de desaparecer.
- Pandoc3.10 del runtime parsea Markdown→AST como datos **dentro del aislamiento**;
  nodos/atributos cerrados, imágenes/links pasivos verificados. Figure se maneja por
  el contrato real del pin. Raw Typst/HTML/inline código y atributos activos no se
  admiten; excepción raw TeX sólo newpage/pagebreak para el filtro aprobado. Fences
  ejecutables, inline R/Python y shortcodes también se bloquean lexicalmente antes
  de llegar al motor; no se presenta esa comprobación por sí sola como sandbox.

## Aislamiento y componentes

**Bubblewrap obligatorio**, ya instalado en esta máquina. Si no funciona/falta o
cambian recursos, la operación falla: no instalación, descarga, wrapper V1 o modo
sin aislamiento. Pin Quarto1.10.18/Pandoc3.10/Typst/Deno y hashes de entry points;
también helper, bwrap, conversores, style, plantilla, pagebreak.lua y reference.odt.
No es firma de todo el sistema o pin de cada dependencia transitiva OS.

- Namespaces user/mount/PID/IPC/red, capacidades retiradas y nuevos userns bloqueados;
  entorno reconstruido sin credenciales/proxies/preloads, sin host HOME o proyecto.
- Sólo scratch propio /work writable; /tmp privado y HOME/XDG propios. Runtime y
  /usr de sistema read-only, fuentes/fontconfig públicos. No montar /etc ni el
  árbol de alternativas del host: mínimos passwd/group/hosts/machine-id sintéticos,
  un link público de which y registro **empaquetado** LibreOffice .registry/main.xcd.
  No se reutiliza el override machine-local /etc/libreoffice ni perfil del usuario.
- Staging está fuera del proyecto, sólo copia el conjunto explícito. _quarto.yml
  propio fuerza engine:markdown/eval:false; ancestros, _metadata, _extensions,
  hooks y secretos del proyecto original no están montados.
- Pandoc y Quarto sólo usan comandos fijos; filtro pagebreak del owner pinneado.
  Se mantienen --no-execute y QUARTO_RUN_NO_NETWORK como defensa adicional, **no**
  como reemplazo de la validación/aislamiento. Test de pin confirma que no-execute
  no bloquea un filtro Lua seleccionado: por eso no se admiten filtros del contenido.
- Prueba verifica que un marcador fuera de scratch y el listener loopback propio
  del host son inaccesibles. No se conecta a servicios reales para comprobarlo.
  No es VM, aislamiento del kernel comprometido, garantía universal de DoS o defensa
  contra un proceso confiable del mismo UID que modifique dependencias del host.

## Publicación, QA y fallos

PDF por Quarto→Typst; DOCX por Quarto; ODT directamente por Pandoc con referencia y
filtro pinneados, **no ODT derivado de DOCX**. Esa otra ruta sigue en document-editable.
Previews de cada formato con Poppler/LibreOffice en el mismo aislamiento, perfil
Office nuevo con macros/link updates bloqueados.1–100 páginas por formato, sin
skip-QA o previews parciales. Timeout120s por comando y600s del worker, cancelación
de recursos propios/die-with-parent; no matar procesos de usuario compartidos.

Destinos nuevos: artifacts/output/<name>-qmd y artifacts/previews/<name>-qmd bajo
artifact-studio/. Directorios0700/archivos0600. Bloqueo por nombre/owner/inode,
recheck antes de publicar y renameat2 NOREPLACE incluso ante destino vacío aparecido
durante la espera; sin overwrite, adopción o cleanup ajeno. Fuentes archivadas en
output/source/, Typst derivado si existe y publication.json con hashes/formatos/
conteos. No se escriben intermedios en la carpeta del QMD original.

No hay transacción global entre ambos directorios/receipt. Crash/cancel puede dejar
staging/lock o entrega incompleta; requiere reconciliación explícita, sin auto-cleanup.
El reporte siempre dice **pending-independent-review**: render/aislamiento/receipt
no aprueban calidad. Inspeccionar todos los formatos solicitados con visual-qa
independiente antes de entregar; máximo tres ciclos, conservar QMD como maestro.

**Límites observados:** DOCX puede requerir refrescar campos del índice antes del
QA final. Pandoc ODT conserva date:today literalmente: usar fecha explícita entre
comillas en el fuente si se solicita ODT. Paginación/estilo Office no son idénticos
al PDF. Se reportan, no se modifica metadata o estilo del usuario para ocultarlos.

## Validación

```text
node --test v2/compatibility/*.test.mjs v2/documenter/test/*.test.mjs
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test*.py'
```

10 Node/45 Python OK del owner;8 tests Python QMD nuevos. Oficial2.2.7 verifica
actor documenter y rechazo master-dev, deny/rechazo interactivo, source cambiado
durante permiso, filters no aprobados, overwrite y fuentes inmutables.14 requests
mock explícitos,0 inferencia oculta o proveedor real. Dos perfiles Quarto reales:
PDF en ambos, DOCX/ODT en trabajo-practico; cada formato con2 páginas y fuentes
archivadas byte a byte. Pruebas FS/red/AST/recursos/locks/NO_REPLACE y fallo sin
fallback. Inspección directa de8 PNG: texto legible/sin cortes o páginas vacías,
con los límites de campos Office anteriores; **no QA independiente ni aprobación
de un documento de usuario**. No se delegó desde el rol agent-design.

General66 Node+3 Python/41 casos compuestos y catálogo legacy Documenter OK;
debug config oficial aislado, cinco MCP fixture. Plan real34 comandos/225 assets,
22 roles/33 skills/7 registros/5 MCP,not-prepared/not-distributed,0 writes/host.
Producción/workshop/stores/runtimes sin cambios. No repetir QA humana ni activar
real por este hito. Restan otras brechas D03, D04/D06 y gates AUNE/proyectos/datos.

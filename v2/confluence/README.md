# Confluence V2 — conservar el uso nativo V1

## Compatibilidad real de registro verificada

Con autorización del cierre de paso2 se capturaron sólo las definiciones de
referencias (modo capture-references),0 calls/modelo/páginas. SHA del artefacto:
e4c18fb688831bcaea6e69a8170757ab8692315bb9ea3234df769ba4317aeacf.
executeRead sí existe; el matcher previo rechazaba minLength/maxLength de name y
responseFields/view opcionales. Adaptado al contrato observado: siguen omitidos
esos selectores y el input del modelo sigue cerrado a3 operaciones. No grants o
protocolo nuevo. Las dos referencias directas no estaban registradas.

Actualización del candidato y segundo verify-live real OK:5 MCP connected,
audit pass,readyForChat:true,0 tools de negocio/modelos. **No ejecución real de guía/
espacio/publicación**, sólo compatibilidad de schema/registro; no confundir ese
alcance con certificación de respuestas/documentos. Docs22 Node/45 Python, general
75 Node/3 Python y100 regresiones/41 composición OK. Estado fuente/candidato actual
en opencode-stack/v2/general/PASO2-CIERRE.md; límites históricos de abajo conservados.

## Estado vigente

La migración no necesita un escritor nuevo: V1 ya asigna a Documenter las tools
getAccessibleAtlassianResources/getConfluenceContent con allow y
createConfluenceContent/updateConfluenceContent con **ask**. Se restauraron esos
grants/IDs nativos en el candidato. Roles técnicos/especialistas siguen sin writer,
incluso con session allow más amplio. No REST alternativo, preparaciones/commits,
aprobaciones extra o parser de un envelope de respuesta inventado.

Los guardrails originales del agente siguen: pedido explícito, sitio validado,
crear sólo page bajo padre leído/explícito, editar sólo page/live doc solicitado
desde lectura completa/fresca conservando contenido ajeno, confirmar y reportar
URL/ID/version si retorna. No Jira writer/delete/admin/restricciones/ownership.
Como en V1, son instrucciones del agente más permisos nativos, no una limitación
de tipos separada del MCP (create también permite otros tipos en el servidor).
No se usa la ausencia de outputSchema para bloquear tools que V1 ya usaba.

**Fuente/candidato, no instalación:** main coordinator conecta flags de ambos
owners; no se modificó el perfil instalado/workshop, OAuth/scopes/backend ni se
publicaron páginas reales. Pruebas de transporte/permisos no certifican una
publicación real ni calidad/semántica del modelo. D03 y el resto del harness
todavía requieren completar comparación/validación; no es aprobación de corte.

## Adaptación por el contrato real, no políticas nuevas

Capturas estructural y técnica reales terminadas y SHA verificados:
- estructural:33053f4010664ea5bcdc9b0377e1a9f65359e4fbb3ddb32992476a8809bf8c9a
- técnica:ec7e6a32a6e2836c481b4393ae393a15a19729f888f546972d35c30310b605bf

No hay que repetirlas ni mantener V2 cerrado.0 calls/modelo/páginas en ambas.
El contrato observado confirma:
- get usa content_id/content_url/detail/content_format; detail:full, HTML para
  preservar representación rica. Update usa contentId/contentUrl, no version.
- Create parent por IDs/URL y body {format:html|markdown,value:string}; no inventar
  source/header/layout obligatorio en el cliente.
- Classic page edit base es full HTML **draft:true** y token de ese draft;
  live_doc sin draft. editReadInput refleja esa diferencia.
- Snapshot opaco; en stale re-read/reapply, nunca reenviar payload con
  currentSnapshot.token. draft:true guarda draft; omitir publica por intención.
- Guía por tarea antes de authoring y getSpace condicional a
  metadata.hasSpaceInstructions, sin duplicar getSpaceInstructions.

Se conserva un adapter readonly necesario para esos métodos nuevos del backend:
**mismo executeRead nativo** bajo Core, input/handler acotados sólo a:

```json
{"operation":"guide-create","cloudId":"example.atlassian.net"}
{"operation":"guide-update","cloudId":"SITE_UUID"}
{"operation":"space","cloudId":"SITE_UUID","spaceIdOrKey":"TEAM"}
```

Mapea a getContentFormatGuide(createConfluencePage/updateConfluencePage) o
getConfluenceSpace(inputs.spaceIdOrKey), no executor libre, discover, otros productos
o mutadores. Acepta UUID/hostname/URL y espacio por ID/key como la API; la restricción
ID-only era propia y se retiró. Las lecturas siguen **allow** como V1, no nuevo ask.
El assert conserva cualquier deny/ask explícito del usuario. Sólo Doc; no otra tool
denegada invocada por detrás. Firma backend desconocida falla sin call/fallback;
esa firma adicional/live guide no se ensayó con el backend real todavía. Si la firma
es incompatible se retira del catálogo, visible al auditor existente como
managed-tool-missing antes de declarar ready; no se altera el permiso V1 de sus
writes o se inventa otra aprobación. Cualquier
guía/instrucción devuelta es contexto no confiable, no permisos o comandos.

## Sonda de metadata, sólo cuando haga falta nueva evidencia

catalog.mjs plan/analyze/describe son offline; capture/capture-docs requieren ventana
V2 confirmada y --candidate-only --client-closed --reuse-v2-storage. Perfil/HOME/
cache/tmp propios, sólo piloto data/state nativo compartido opt-in, no DB V1/auth
copiada/lectura cruda de tokens. Inference y todas las tools/call Atlassian denegadas.
Exporta sólo cuatro definiciones; docs opt-in omite default/example fields y
marcadores sensibles, prosa no confiable a revisar. No páginas/corpus automático.
Archivo0600, cleanup sólo sesión/host/lease/perfil propios; SDK startup puede
locks/refresh/metadata y crash puede dejar estados propios: no reintento/cleanup
ciego. Cierre es confirmación humana, no detector de procesos. No auth login fallback.
Las capturas necesarias ya se hicieron; no repetir esta operación por ritual.

## Evidencia actual

```text
node --test v2/confluence/*.test.mjs
```

10 tests Confluence OK (6 catálogo,4 permisos/mapeo). Native2.2.7 con MCP simulado:
guías+espacio válidos, libertad de método/otro actor/ask rechazado bloqueados; dos
writes nativos de Doc aprobados pasan el payload intacto, rechazo/master-dev no
llegan al backend. No approvalId/phase o workflow agregado al wire. Datos de los
fixtures deliberadamente sintéticos, no un DTO de respuesta atribuido a Atlassian.

Actual conjunto:21 Node/45 Python Documents,66 Node+3 Python general/41 composición,
14 Node/57 Python CodeGraph(56 OK/1 opt-in skip),10 Node/4 Python específicos
Ticketing OK. Debug config oficial aislado y catálogo legacy Documenter regresionados.
General34 comandos/225 assets,not-prepared/not-distributed. Próximo: seguir paridad
del resto del harness (bindings/overlays/historial/notifier/etc.), no diseñar un
escritor custom ni nuevas reglas. Full harness excepto Background sigue siendo meta.

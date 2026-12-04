# Documenter para clientes MCP locales

Piloto opt-in para Codex CLI, Claude Code y Antigravity CLI. No instala roles,
MCP globales, notificaciones ni otro workflow. El addon Documents sigue siendo
la fuente del [flujo de publicación](../../../.opencode/skills/artifact-generation/references/workflow.md),
DocumentSpec, plantillas y ejecutor. El puente lee el release gestionado activo
al arrancar y usa sus schemas y su runtime publicado. Si falta el contrato o
cambia el layout de la publicación, se detiene; no busca ejecutores de respaldo.

Preparación local desde este directorio: `npm ci --ignore-scripts`. Sólo instala
las dependencias del transporte fijadas en `package-lock.json`. El servidor no
instala nada al arrancar ni conecta un servicio remoto.

## Contrato del piloto

- Registrar sólo para un workspace físico y autorizado: `node /ruta/absoluta/server.mjs author /ruta/física`. Usar `review` en un contexto aparte para validar y previsualizar, sin shell, edición de fuentes ni acceso al servidor `author`.
- `author`: validate, preview, render; `review`: validate y preview. Las operaciones de preview escriben derivados en `artifacts/previews`; no son lectura pura. `artifacts/output` y `artifacts/previews` son los destinos fijos del piloto.
- El operador selecciona workspace y perfil al arrancar, nunca en argumentos generados por el modelo. Para el piloto, usar material sintético y un workspace dedicado, sin escritores concurrentes. El servidor no es un sandbox OS ni un aislamiento frente a procesos del mismo UID. El CLI todavía tiene que aplicar sus permisos nativos y restringir otras superficies.
- Crear el workspace con `mkdir -m 700` e iniciar el cliente con `umask 077`; el árbol `artifacts/` no admite aliases ni elementos que otros usuarios puedan modificar.
- El `DocumentSpec` se valida, se renderiza y se chequea con las tools del addon. Un revisor separado inspecciona todas las páginas o slides de los formatos solicitados. Preview no equivale a revisión. Si falta revisión o quedan bloqueos, no declarar la entrega aprobada.
- Sin canvas, Confluence, broker de adjuntos privados, publicación remota ni ejecutor de shell en esta integración. No ampliar el catálogo por conveniencia.

## Configuración de referencia, no instalada

Para Claude Code y `agy`, el objeto de referencia para el ámbito del piloto es:

```json
{
  "mcpServers": {
    "documents": {
      "command": "/ruta/absoluta/node",
      "args": ["/ruta/absoluta/server.mjs", "author", "/ruta/física"]
    }
  }
}
```

En Claude, preferir configuración explícita y `--strict-mcp-config` para no
heredar registros legacy. En `agy`, usar el registro MCP del workspace de prueba
y verificar que no colisione con uno global. En Codex, el registro equivalente
es `[mcp_servers.documents]` con las mismas claves `command` y `args` en TOML;
usar el perfil de piloto y no el `config.toml` global.

Primero verificar por cliente descubrimiento, mínimo privilegio y una prueba
sintética con QA independiente. Revertir el piloto retirando sólo este registro;
no tocar OpenCode, credenciales o stores. La prueba de transporte local es
`DOCUMENTS_MCP_LIVE_FIXTURE=1 npm test` con OpenCode gestionado presente. Comprueba
renderizado, validación y previews de PDF/DOCX y denegación de tools/rutas; no
demuestra por sí sola descubrimiento ni revisión independiente dentro de cada CLI.

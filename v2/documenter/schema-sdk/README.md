# SDK fijado para metadata pública

Este paquete existe sólo para adaptar los esquemas públicos de los ocho tools
V1 con la misma implementación `tool.schema` que los definió. Instalar con
`npm ci --ignore-scripts --no-audit --no-fund` en este directorio. Lock versionado;
no depender de `.opencode/node_modules` local ni hacer descargas latest.

`metadata.ts` elimina imports de ejecutores y no invoca sus closures. El SDK no
forma parte del catálogo de plugins V2 ni sustituye el SDK oficial del host.
Artifact Studio conserva su propio lockfile/instalación independiente.

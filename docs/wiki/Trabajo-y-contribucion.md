# Trabajo y contribución

Las tareas y errores se registran en [GitHub Issues](https://github.com/ORG-COMETA/Vialtros-V1/issues). El [tablero de Trello de Vialtros](https://trello.com/b/Uu3eBPav/vialtros) conserva el seguimiento del proyecto cuando la tarea está allí. Esta página no asigna responsables personales; consulta el issue para conocer su estado y alcance.

## Ramas

| Rama o prefijo | Propósito |
| --- | --- |
| `Develop` | Integración del trabajo; recibe PRs desde ramas de trabajo. |
| `master` | Versión de producción. |
| `feature/` | Funcionalidad nueva. |
| `fix/` | Corrección de error. |
| `task/` | Documentación, configuración o mantenimiento. |

Las ramas de trabajo parten de `Develop`. Usa el identificador del issue o
tarjeta cuando exista; sigue [`CONTRIBUTING.md`](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/CONTRIBUTING.md) si no hay una referencia asignada.

## Pull Requests

1. Abre un PR de la rama de trabajo hacia `Develop`.
2. Describe qué cambió, su tarea asociada, las validaciones y las capturas
   relevantes.
3. Espera los checks de GitHub Actions y atiende cualquier fallo.
4. Integra a `master` mediante el flujo de liberación acordado cuando `Develop`
   esté listo.

No hagas push directo a `Develop` ni a `master`. Un PR no autoriza ejecución
de código de forks en Jenkins: el controlador accede al Docker Engine de la
VPS.

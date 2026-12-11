# Vialtros

> **Gestión de rutas y seguimiento GPS para transporte de pasajeros.**

Vialtros reúne herramientas para administrar usuarios, conductores, pasajeros y
rutas, y para consultar actualizaciones de seguimiento según el rol de cada
cuenta. La aplicación web usa React; el backend ofrece una API Django y
conexiones WebSocket; PostgreSQL conserva los datos en los entornos Compose.

## Acceso rápido

| Servicio | Enlace | Propósito |
| --- | --- | --- |
| Aplicación principal | [vialtros.tech](https://vialtros.tech) | Producción, desplegada desde `master`. |
| Integración | [dev.vialtros.tech](https://dev.vialtros.tech) | Staging, desplegado desde `Develop`. |
| Jenkins | [jenkins.vialtros.tech](https://jenkins.vialtros.tech) | CI/CD del proyecto; requiere una cuenta habilitada. |
| Código fuente | [ORG-COMETA/Vialtros-V1](https://github.com/ORG-COMETA/Vialtros-V1) | Repositorio actual del proyecto. |
| Issues | [Tareas y reportes](https://github.com/ORG-COMETA/Vialtros-V1/issues) | Registrar trabajo y problemas. |

Los sitios y las cuentas dependen de la disponibilidad de la VPS. Comprueba el
entorno y la versión desplegada antes de una demostración. No se publican aquí
contraseñas, tokens, claves ni archivos `.env`.

## Explora la Wiki

- [Proyecto y alcance](Proyecto-y-alcance)
- [Casos de uso](Casos-de-uso)
- [Arquitectura](Arquitectura)
- [Modelo de datos](Modelo-de-datos)
- [Desarrollo local](Desarrollo-local)
- [API y WebSockets](API-y-WebSockets)
- [Infraestructura y despliegue](Infraestructura-y-despliegue)
- [CI/CD y calidad](CI-CD-y-calidad)
- [Trabajo y contribución](Trabajo-y-contribucion)
- [Documentación y referencias](Documentacion-y-referencias)

## Documentación técnica

La documentación detallada y versionada está en [`docs/`](https://github.com/ORG-COMETA/Vialtros-V1/tree/Develop/docs). Esta Wiki la resume y sirve como guía de navegación; los archivos del repositorio y el código son la referencia para configurar y operar el sistema.

> Distingue entre capacidades implementadas, servicios configurados y trabajo futuro. La existencia de una pantalla o de un endpoint no sustituye la validación funcional en el entorno que se va a presentar.

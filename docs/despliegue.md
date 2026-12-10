# Ejecución y despliegue

## Entorno local recomendado

La forma recomendada de levantar la aplicación completa para desarrollo es
Docker Compose. El procedimiento, las variables y los comandos están en
[Entorno local con Docker Compose](docker-compose.md) y el resumen inicial está
en el [README principal](../README.md).

Compose es una configuración local: publica HTTP y PostgreSQL en el host, usa
`DJANGO_DEBUG=True` en la plantilla y no incluye TLS, proxy inverso, Redis ni
servicios gestionados. No la expongas directamente a redes no confiables ni la
consideres una configuración de producción.

El [diagrama de despliegue local](arquitectura.md#diagrama-de-despliegue-local)
muestra los nodos, artefactos, puertos y conexiones definidos en
`docker-compose.yml`. La VPS con Compose y Nginx es el único destino de
producción documentado.

## Estado comprobado de la VPS

La auditoría del 10 de diciembre de 2026 confirmó un proyecto Compose activo,
`vialtros`, con frontend y backend saludables en `127.0.0.1:3000` y
`127.0.0.1:8000`. PostgreSQL `vialtros-postgres` conserva el volumen
`vialtros_postgres_data`; Jenkins usa el volumen separado `jenkins_home`.

Nginx enruta `vialtros.tech` a ese frontend, API y WebSocket. El vhost de
`dev.vialtros.tech` también apunta actualmente al mismo frontend en
`127.0.0.1:3000` y no enruta API ni WebSocket a un backend propio. Por tanto,
`dev.vialtros.tech` todavía no es staging. Para aislarlo, `Develop` usará el
proyecto Compose `vialtros-staging`, puertos locales `3001`, `8001` y `5433`, y
el volumen independiente `vialtros-staging_postgres_data`.

PostgreSQL de producción aparece publicado en `0.0.0.0:5432` y `[::]:5432`;
Hostinger bloquea actualmente tráfico entrante a ese puerto. Limita el bind a
`127.0.0.1` en una intervención controlada. No borres ni recrees el volumen
`vialtros_postgres_data` al preparar staging.

## Desarrollo manual

También se pueden ejecutar Django y React por separado:

- Backend: instala `backend/requirements.txt`, configura
  `backend/.env`, ejecuta migraciones y arranca Daphne o Django.
- Frontend: instala dependencias con `npm ci`, configura `frontend/.env` y
  ejecuta `npm start`.

Las variables y valores predeterminados están descritos en
[Variables de entorno](variables-entorno.md). SQLite se usa en el backend
manual cuando no se configura PostgreSQL.

## Workflows de despliegue presentes

Los siguientes workflows existen en el repositorio; no equivalen a una receta
genérica para desplegar toda la plataforma en producción:

| Workflow | Disparador | Alcance |
| --- | --- | --- |
| `.github/workflows/deploy-apache.yml` | Manual (`workflow_dispatch`) | Workflow heredado para Apache/systemd; no corresponde al runtime Compose/Nginx auditado y no debe usarse para esta VPS. |
| `.github/workflows/backend.yml` | Workflow reutilizable (`workflow_call`) | Validación de build, checks, pruebas y arranque del contenedor backend; no es un workflow de publicación. |

El workflow de GitHub Pages se retiró porque el sitio Pages no está habilitado
en el repositorio y la producción se sirve desde la VPS. No se crea una segunda
publicación del frontend.

El pipeline Jenkins ejecutará Build, Test y Docker Build antes de entregar cada
rama. `Develop` actualiza automáticamente el proyecto aislado
`vialtros-staging`; `master` actualiza `vialtros` y conserva su PostgreSQL sin
reiniciarlo mediante `--no-deps`. Jenkins requiere los Secret files
`vialtros-staging-env` y `vialtros-production-env`. Para habilitar staging,
primero configura la credencial de staging y actualiza el vhost Nginx de
`dev.vialtros.tech` con sus puertos propios; no integres el despliegue de
`Develop` antes de completar ambos pasos.
`deploy-apache.yml` queda como documentación de un flujo heredado, no como
mecanismo de publicación vigente.

### Recorrido del despliegue manual actual

Este es el flujo implementado por `deploy-apache.yml`. La referencia elegida
al ejecutar `workflow_dispatch` determina qué versión del workflow corre; el
código de aplicación que se actualiza en la VPS se obtiene de `master`.

```mermaid
flowchart TD
    A["GitHub Actions<br/>ejecución manual workflow_dispatch"] --> B["Runner de GitHub<br/>checkout + Node/Python"]
    B --> C["Build de frontend<br/>npm ci + npm run build"]
    C --> D["Instala dependencias backend<br/>y confirma que existe origin/master"]
    D --> E["SSH a la VPS"]
    E --> F{"¿Checkout de la VPS está limpio?"}
    F -->|"No"| G["Abortar sin sobrescribir cambios locales"]
    F -->|"Sí"| H["Fetch y reset a origin/master"]
    H --> I["En la VPS: npm ci + build frontend<br/>instalar backend en venv"]
    I --> J["Django migrate<br/>y collectstatic"]
    J --> K["Actualizar configuración Apache<br/>y servicio systemd"]
    K --> L["Reiniciar y comprobar<br/>vialtros-django + apache2"]
```

Este despliegue no ejecuta Docker Compose, no construye ni publica imágenes
Docker y no administra un volumen PostgreSQL de Compose. El Compose raíz se
usa para desarrollo local y para la integración de CI; no demuestra la
persistencia de la base que use la VPS. El workflow requiere configuración de
producción en `backend/.env` y secretos de GitHub para el proceso de despliegue.
El frontend se construye en el runner y vuelve a construirse en la VPS; el
workflow no transfiere el primer resultado como artefacto de despliegue. La
base real y su respaldo deben verificarse en el servidor antes de afirmar que
los datos o un volumen están preservados.

`etc/apache2/` y `etc/systemd/` contienen archivos de configuración de servidor,
pero requieren adaptación a las rutas, usuario, dominio, TLS, base de datos y
secretos del ambiente de destino. Verifica esos requisitos y el workflow de
despliegue antes de usarlo; no presupongas que se aprovisiona una plataforma
completa automáticamente.

### Flujo Apache heredado (no usar en la VPS actual)

> La siguiente descripción corresponde a `deploy-apache.yml`, pero la VPS
> actual no usa Apache/systemd ni el checkout `/var/www/ds1/Vialtros`. El
> servidor usa Nginx, Compose y `/opt/Vialtros`. No ejecutes este workflow como
> migración del entorno activo.

`.github/workflows/deploy-apache.yml` actualiza el checkout existente en
`/var/www/ds1/Vialtros` para usar
`https://github.com/ORG-COMETA/Vialtros-V1.git` y despliega la rama `master`.
El nombre del directorio del servidor se conserva porque Apache y systemd usan
esa ruta. La selección de rama al ejecutar `workflow_dispatch` elige la versión
del workflow; no cambia la rama del código que se despliega.

La referencia `origin/master` del repositorio nuevo todavía debe contener la
versión aprobada para producción. Para la primera migración, ejecuta
`.github/workflows/deploy-apache.yml` con `Develop` como referencia del workflow
mientras `master` aún no tenga esta corrección. GitHub puede mostrar el nombre
del workflow de la rama predeterminada, que seguirá siendo el nombre antiguo
hasta que se promueva el cambio a `master`. Así se ejecuta la lógica nueva, que
cambia `origin` en la VPS y descarga el release de `master`. No ejecutes la
versión antigua del workflow desde `master`: esa referencia conserva el URL del
repositorio anterior.

El workflow ahora solo despliega producción. La opción `staging` se retiró
porque no tenía directorio, secretos ni configuración separados. Si el checkout
de la VPS tiene cambios locales, el despliegue se detiene para evitar
sobrescribirlos; inspecciónalos antes de volver a ejecutar.

Antes de ejecutar, confirma en GitHub Secrets los valores usados por SSH, la
compilación frontend y las migraciones: `SERVER_HOST`, `SERVER_USER`,
`SERVER_SSH_KEY`, `SERVER_SSH_PORT`, `REACT_APP_API_URL`,
`REACT_APP_GOOGLE_MAPS_API_KEY`, `REACT_APP_GOOGLE_MAPS_MAP_ID`, `DB_ENGINE`,
`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`, `DJANGO_SECRET_KEY` y
`DJANGO_ALLOWED_HOSTS`. En la VPS debe existir `backend/.env`, porque
`etc/systemd/vialtros-django.service` lo usa para el entorno de ejecución del
servicio. Los secretos de GitHub se exportan durante el despliegue y no
actualizan ese archivo; conserva allí las variables de producción y mantenlas
sincronizadas con las usadas por el workflow. El job aborta antes de reiniciar
servicios si el archivo falta. No es posible validar desde el repositorio que
los secretos sigan vigentes, que `backend/.env` esté correcto ni que la VPS haya
completado la migración.

Después de una ejecución exitosa, comprueba directamente en la VPS:

```bash
cd /var/www/ds1/Vialtros
git remote get-url origin
git branch --show-current
git rev-parse --short HEAD
sudo systemctl is-active vialtros-django
sudo systemctl is-active apache2
```

El remoto debe ser `ORG-COMETA/Vialtros-V1`, la rama desplegada debe ser
`master` y ambos servicios deben responder `active`. No se ha ejecutado un
despliegue en la VPS como parte de esta revisión.

## Lista de verificación para un ambiente real

Antes de exponer la aplicación, define y valida al menos:

- `DJANGO_DEBUG=False`, una `DJANGO_SECRET_KEY` privada y
  `DJANGO_ALLOWED_HOSTS` con los dominios reales.
- PostgreSQL administrado o respaldado, credenciales seguras y conexión
  cifrada acorde al proveedor.
- HTTPS para la aplicación y `wss://` para WebSocket, con proxy ASGI que
  preserve el upgrade de WebSocket.
- `CORS_ALLOWED_ORIGINS` restringido a los orígenes frontend esperados.
- Redis si se ejecutarán varias instancias de Django Channels.
- Claves de mapas restringidas, cuotas y monitoreo de costos.
- Backups, logs, monitoreo, rotación de secretos y una estrategia de rollback.

Esta lista identifica decisiones de operación; no afirma que la infraestructura
esté aprovisionada por el repositorio. Para cambios y validaciones del código,
consulta [Checks de CI](ci-checks.md).

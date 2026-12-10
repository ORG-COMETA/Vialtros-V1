# Entrega II: Integración y entrega continua

Este documento lleva el control de cumplimiento para Vialtros. No copia los
dominios, recursos, usuarios ni rutas del manual de VINTRA; describe solo la
configuración versionada de Vialtros y marca lo que aún requiere comprobar en
Jenkins o en la VPS.

## Criterios y estado

| Criterio | Evidencia en Vialtros | Estado |
| --- | --- | --- |
| Servidor Jenkins instalado y accesible | [Guía del servidor](jenkins-servidor-cloud.md); la sesión de Jenkins se verificó previamente. | Verificar nuevamente al preparar la demostración. |
| Conexión al repositorio nuevo | Multibranch Jenkins conectado a `ORG-COMETA/Vialtros-V1`; CI de GitHub está versionado en `.github/workflows/`. | Jenkins clonó y ejecutó `master` manualmente; falta confirmar que el webhook dispare builds al recibir cambios. |
| Pipeline reproducible | [`Jenkinsfile`](../Jenkinsfile) versionado con Checkout, Build, Test, Docker Build y Delivery automático por rama: `Develop` a staging y `master` a producción. | El build de `master` pasó hasta Docker Build; falta validar la nueva ruta de staging y una entrega automática completa. |
| Pruebas automatizadas | Jenkins ejecuta Django y React; GitHub Actions ejecuta backend, frontend y Compose con PostgreSQL. | En el build de `master` se aprobaron 30 pruebas Django y 159 pruebas Jest. |
| Construcción de imágenes | Jenkins etiqueta backend y frontend con el SHA del commit. | En el build de `master` se construyeron ambas imágenes con la etiqueta `sha-8ebb64a88d91`. |
| Entrega con Docker Compose en la VPS | Compose debe ejecutar staging y producción con bases aisladas detrás de Nginx. | Producción está saludable en `vialtros`; se agregó su credencial Jenkins. Falta crear el stack/volumen staging, enrutar `dev.vialtros.tech` a puertos propios y validar ambas entregas. |
| Manual técnico y demostración | Guías Jenkins, Compose y despliegue; este control de criterios. | Manual actualizado; faltan captura y demostración del pipeline y entrega final. |

### Auditoría de la VPS (10 de diciembre de 2026)

La auditoría de solo lectura confirmó Ubuntu 24.04.5 en `srv2243002`, con 7.8
GiB de RAM y 83 GiB disponibles en disco. `docker compose ls` muestra un solo
proyecto, `vialtros`, con configuración asociada al checkout de Jenkins y a
`/opt/Vialtros/docker-compose.yml`. Frontend y backend estaban saludables en
`127.0.0.1:3000` y `127.0.0.1:8000`; PostgreSQL estaba saludable con el volumen
persistente `vialtros_postgres_data`. Jenkins usa el volumen independiente
`jenkins_home`.

Nginx enruta `vialtros.tech` a frontend `127.0.0.1:3000` y API/WebSocket
`127.0.0.1:8000`. `dev.vialtros.tech` solo tiene proxy `/` a
`127.0.0.1:3000`, por lo que actualmente sirve la misma aplicación de
producción y no tiene rutas propias de API/WebSocket. No existe todavía un
proyecto Compose ni volumen de staging.

La auditoría detectó PostgreSQL escuchando en `0.0.0.0:5432` y `[::]:5432`,
aunque Hostinger filtra puertos entrantes distintos de 22, 80 y 443. Debe
restringirse a loopback en una intervención controlada; no cambies el volumen
`vialtros_postgres_data`, no ejecutes `docker compose down -v` y no reinicies la
base de producción para crear staging.

El enunciado separa explícitamente Docker Build y Delivery. Una ejecución de
GitHub Actions que pruebe Compose en un runner efímero no sustituye la evidencia
de que la VPS actualizó la aplicación mediante Compose.

## Pipeline de Jenkins

La secuencia prevista en esta rama es:

1. Checkout de la revisión que Jenkins recibió.
2. Build del backend con `python manage.py check` y build del frontend.
3. Pruebas Django y React; el reporte JUnit del backend se publica en Jenkins.
4. Construcción de las imágenes `vialtros-backend:sha-<commit>` y
   `vialtros-frontend:sha-<commit>`.
5. Delivery automático después de las validaciones: `Develop` actualiza el
   proyecto aislado `vialtros-staging`, mientras `master` actualiza producción
   `vialtros`. GitHub debe proteger ambas ramas con PR y checks verdes.

GitHub Actions sigue validando Pull Requests y pushes. Jenkins no debe construir
código de Pull Requests de forks porque su Docker Engine está conectado al
servidor.

## Auditoría previa de la VPS

Desde una sesión SSH existente, usa el bloque de comandos de solo lectura que
se entrega en la conversación. Debe confirmar:

- Ubuntu, arquitectura, CPU, memoria y espacio libre.
- Qué proceso escucha en 80/443 y qué dominios atienden Nginx y Apache.
- Qué servicios Docker y Compose están activos.
- El contenedor PostgreSQL actual, la red a la que pertenece y el volumen
  montado en `/var/lib/postgresql/data`.
- Si la aplicación obtiene PostgreSQL de un contenedor, del host o de otro
  proveedor; revisa solo los nombres `DB_ENGINE`, `DB_HOST`, `DB_PORT` y
  `DB_NAME`, nunca los valores de `DB_PASSWORD`.

No hagas `docker compose down -v`, no cambies el nombre de proyecto Compose y no
arranques una segunda instancia de PostgreSQL con el volumen actual. El primer
despliegue debe fallar cerrado si no encuentra el volumen externo confirmado.

## Configuración externa pendiente

Después de revisar la salida de la VPS, esta guía se completará con los valores
reales no secretos de dominio, puertos, red, volumen y ruta Compose. Las
contraseñas y claves permanecen en archivos privados de Jenkins Credentials;
no se pegan en la documentación ni en el chat.

En Jenkins se deberá:

1. Instalar los plugins declarados en `infra/jenkins/plugins.txt` en la
   instancia existente y reiniciarla si Jenkins lo solicita.
2. Crear un Multibranch Pipeline para `https://github.com/ORG-COMETA/Vialtros-V1.git`,
   incluir `Develop` y `master`, y desactivar descubrimiento de PRs de forks.
3. Añadir un webhook de GitHub con secreto compartido y verificar que genere
   builds de las ramas configuradas.
4. Crear `vialtros-production-env` como credencial **Secret file** con el `.env`
   de producción. No pegarlo en el repositorio ni en el chat.
5. Crear `vialtros-staging-env` como credencial **Secret file** a partir de
   [`vialtros-staging.env.example`](vialtros-staging.env.example), generando
   secretos distintos a producción.
6. Proteger `Develop` y `master` con PR y checks exitosos. Jenkins entrega
   automáticamente `Develop` a staging y `master` a producción; confirmar las
   rutas Nginx y la salud antes de considerar completa la primera entrega.

En GitHub se deberá proteger `Develop` y `master`, exigir los checks de GitHub
Actions y aprobar cambios a `master` antes de que Jenkins pueda solicitar el
despliegue.

## Evidencias para la entrega

- Jenkins con el Multibranch Pipeline conectado al repositorio nuevo.
- Build de `Develop` mostrando Checkout, Build, Test, Docker Build y Delivery a
  `vialtros-staging` en verde.
- JUnit de Django y resumen de pruebas de React en Jenkins.
- Etiquetas de las dos imágenes que incluyen el SHA del commit.
- Ejecuciones exitosas de Delivery en ambos proyectos y `docker compose ps`
  saludable en la VPS; el volumen de producción debe permanecer intacto.
- Aplicación HTTPS abierta, con respuesta de API y una comprobación de
  WebSocket si se usa tracking en tiempo real.
- Captura sin secretos ni datos personales para el informe.

Para el estado detallado de los flujos actuales, consulta [CI](ci-checks.md),
[Jenkins](jenkins-pipeline.md) y [despliegue](despliegue.md).

# Ejecución y despliegue

## Desarrollo local

Para levantar la aplicación localmente, usa [Docker Compose](docker-compose.md)
y configura las variables descritas en [Variables de entorno](variables-entorno.md).
El Compose raíz permite desarrollo; no lo expongas directamente a redes no
confiables como configuración de producción.

## Entornos de la VPS

La VPS usa Docker Compose y Nginx para mantener producción y staging separados.
Jenkins construye y entrega las ramas aprobadas mediante el [`Jenkinsfile`](../Jenkinsfile).

| Entorno | Rama | Dominio | Proyecto Compose | Puertos locales | Volumen PostgreSQL |
| --- | --- | --- | --- | --- | --- |
| Producción | `master` | `https://vialtros.tech` | `vialtros` | frontend `3000`, backend `8000` | `vialtros_postgres_data` |
| Staging | `Develop` | `https://dev.vialtros.tech` | `vialtros-staging` | frontend `3001`, backend `8001`, PostgreSQL `5433` | `vialtros-staging_postgres_data` |

Los puertos de frontend/backend de ambos entornos y PostgreSQL de staging están
en `127.0.0.1`. La base de staging, su red y su volumen son independientes de
producción. Jenkins conserva sus datos en el volumen separado `jenkins_home`.

Nginx dirige `/` al frontend y `/api/` y `/ws/` al backend de cada entorno:

| Dominio | Frontend | API/WebSocket |
| --- | --- | --- |
| `vialtros.tech` | `127.0.0.1:3000` | `127.0.0.1:8000` |
| `dev.vialtros.tech` | `127.0.0.1:3001` | `127.0.0.1:8001` |

## Entrega desde Jenkins

Después de Build, pruebas y Docker Build, Jenkins actualiza el entorno según la
rama:

- `Develop` entrega a `vialtros-staging`, incluyendo PostgreSQL de staging.
- `master` entrega backend/frontend a `vialtros` y conserva el volumen
  PostgreSQL productivo; no reinicia la base mediante `--no-deps`.
- Las Pull Requests se validan con GitHub Actions y no deben desplegar.

Cada despliegue usa el Secret file Jenkins correspondiente:
`vialtros-staging-env` o `vialtros-production-env`. No guardes esos archivos ni
sus valores en el repositorio, en las capturas o en los logs.

La prueba de staging del 10 de diciembre de 2026 confirmó tres contenedores
`healthy`, el volumen `vialtros-staging_postgres_data`, frontend HTTPS 200 y
handshakes WebSocket 101. La API devolvió 401 sin autenticación, que es una
respuesta esperada. El webhook de GitHub está activo y su evento `ping` obtuvo
200; falta probar un evento `push` que inicie un build de Jenkins. También
falta confirmar un `Delivery - Production: SUCCESS` reciente en `master`.

## Workflows heredados

`.github/workflows/deploy-apache.yml` es un flujo heredado de Apache/systemd y
no corresponde a la VPS actual, que usa Nginx, Docker Compose y Jenkins. No lo
ejecutes para publicar en esta infraestructura. El workflow reutilizable
`backend.yml` valida el backend; no publica una versión en la VPS. GitHub Pages
no está habilitado y no es el destino de producción.

## Seguridad y comprobaciones

La inspección inicial observó PostgreSQL de producción publicado en
`0.0.0.0:5432` y `[::]:5432`; el firewall de Hostinger solo permite entrada por
22, 80 y 443. Restringe la publicación de PostgreSQL a loopback y valida la
conexión de la aplicación en una intervención controlada. No elimines ni
recrees `vialtros_postgres_data`.

Después de un build, confirma en Jenkins el estado de la etapa de entrega y en
la VPS revisa `docker compose ls -a` y `docker ps` para comprobar ambos entornos
y sus estados de salud. No compartas credenciales, tokens, IP pública ni el
contenido de los Secret files.

El mapa de staging aún reportó errores de autorización de Google Maps. Esa
clave se incorpora al frontend al compilar; configura una clave restringida y
genera una nueva imagen frontend antes de considerar resuelto ese problema.

Consulta [Pipeline de Jenkins](jenkins-pipeline.md),
[Servidor cloud](jenkins-servidor-cloud.md) y [Checks de CI](ci-checks.md)
para detalles de configuración y validación.

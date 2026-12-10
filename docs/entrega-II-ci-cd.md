# Entrega II: Integración y entrega continua

Este control describe el estado comprobado de Vialtros en la VPS y en Jenkins.
La revisión se actualizó el 10 de diciembre de 2026 a partir de ejecuciones de
Jenkins, consultas de Docker en el servidor, respuestas HTTPS/WebSocket y la
configuración del webhook de GitHub. Los pendientes se marcan explícitamente;
un build exitoso no sustituye la evidencia de un evento automático.

## Criterios de la entrega

| Entregable | Estado comprobado | Pendiente |
| --- | --- | --- |
| E8 · Servidor CI/CD | Jenkins está instalado en Hostinger, accesible por HTTPS y ejecuta Docker/Compose en la VPS. | Adjuntar capturas de proveedor, recursos y Jenkins sin datos personales. |
| E9 · Pipeline funcional | El `Jenkinsfile` versionado completó Build, Test, Docker Build y Delivery en `Develop`. | Verificar el Delivery de producción en `master`. |
| E10 · Configuración reproducible | `Jenkinsfile` y configuración del controlador están versionados. | Ninguno para la configuración del pipeline; conservar evidencias de la instancia. |
| E11 · Integración con repositorio | Multibranch Jenkins clona `ORG-COMETA/Vialtros-V1`. El webhook de GitHub está activo y su evento `ping` recibió HTTP 200. | Confirmar que un evento `push` inicia el build de `Develop`. |
| E12 · Construcción automatizada | Jenkins compiló backend y frontend para el commit `bbfa0f920fe532cd71f45a8d493d0947c73fcd3e`. | La activación por push todavía no se ha demostrado. |
| E13 · Pruebas automatizadas | Build de `Develop`: 30 pruebas Django y 159 pruebas Jest aprobadas. GitHub Actions valida además la CI de PR. | Adjuntar la salida o captura del build. |
| E14 · Construcción Docker | Jenkins generó las imágenes de backend y frontend etiquetadas con `sha-bbfa0f920fe5`. | Ninguno para `Develop`; conservar la evidencia. |
| E15 · Entrega con Compose | `Develop` desplegó staging con tres servicios saludables y recursos de Compose aislados. Nginx sirve staging y producción por sus dominios. | Confirmar que el stage `Delivery - Production` haya terminado en `SUCCESS` en `master`. |
| E16 · Documentación final | Este documento y las guías de Jenkins/despliegue describen el estado vigente. | Adjuntar las evidencias finales del servidor y de los pipelines. |
| E17 · Sustentación | El flujo está disponible para demostración. | Realizar y registrar la demostración práctica. |

## Infraestructura comprobada

La VPS Hostinger `srv2243002` ejecuta Ubuntu 24.04.5 LTS. La auditoría reportó
2 vCPU, 7.8 GiB de RAM y 83 GiB libres en disco. Nginx termina HTTPS para
`vialtros.tech`, `dev.vialtros.tech` y Jenkins. Los puertos públicos previstos
son 22, 80 y 443; Jenkins y los servicios de la aplicación se publican solo en
loopback.

| Entorno | Compose | Frontend | API/WebSocket | PostgreSQL | Volumen de datos |
| --- | --- | --- | --- | --- | --- |
| Producción (`master`) | `vialtros` | `127.0.0.1:3000` | `127.0.0.1:8000` | `vialtros-postgres`, observado publicado en `0.0.0.0:5432` y `[::]:5432` | `vialtros_postgres_data` |
| Staging (`Develop`) | `vialtros-staging` | `127.0.0.1:3001` | `127.0.0.1:8001` | `vialtros-staging-postgres`, publicado en `127.0.0.1:5433` | `vialtros-staging_postgres_data` |
| Jenkins | Contenedor `jenkins` | — | `127.0.0.1:8080` | — | `jenkins_home` |

Staging tiene además su propia red `vialtros-staging_vialtros-network`. Los
contenedores de staging reportaron estado `healthy`; su volumen PostgreSQL no
se comparte con producción. Producción conserva `vialtros_postgres_data`.

Nginx enruta `https://vialtros.tech/` al frontend de producción, y `/api/` y
`/ws/` a `127.0.0.1:8000`. `https://dev.vialtros.tech/` va al frontend de
staging, y `/api/` y `/ws/` a `127.0.0.1:8001`. Las comprobaciones realizadas
devolvieron HTTP 200 para ambos frontends; las rutas API sin autenticación
devolvieron 401. Nginx registró handshakes HTTP 101 para WebSocket de
monitorización y tracking en staging.

### Pendiente de endurecimiento

La inspección del contenedor PostgreSQL de producción encontró el puerto
publicado en `0.0.0.0:5432` y `[::]:5432`, aunque el firewall de Hostinger solo
permitía 22, 80 y 443. El Compose versionado usa loopback por defecto, pero el
stage de producción omite la recreación de la base con `--no-deps`, así que el
contenedor existente puede conservar la publicación anterior. Restringe el
bind en una intervención controlada y comprueba que la aplicación siga
conectando. No elimines ni recrees `vialtros_postgres_data`.

## Pipeline y webhook

En Jenkins, el Multibranch Pipeline consulta `Develop` y `master`. Los pasos
son Checkout, Build de backend/frontend, Test de Django/Jest, Docker Build y
Delivery por rama. El build exitoso de `Develop` usó el commit
`bbfa0f920fe532cd71f45a8d493d0947c73fcd3e`, publicó las imágenes con etiqueta
SHA y ejecutó `Delivery - Staging`; `Delivery - Production` se omitió como
corresponde a esa rama.

El webhook del repositorio apunta a
`https://jenkins.vialtros.tech/github-webhook/`, usa `application/json` y
notifica eventos `push`. El secreto está vacío porque no se configuró un
secreto correspondiente en Jenkins. GitHub recibió HTTP 200 al enviar el
evento `ping`; aún falta observar un `push` real y confirmar que origine un
build en Jenkins. Un escaneo manual del Multibranch o **Build Now** no demuestra
ese disparador automático.

La descripción visible de la carpeta Jenkins quedó desactualizada: dice
`develop`, `main` y que no despliega. Actualízala a los nombres reales
`Develop` y `master` y a su comportamiento antes de la sustentación. El panel
mostró dos ramas y ningún Pull Request.

## Credenciales y configuración del frontend

Las credenciales `vialtros-production-env` y `vialtros-staging-env` son Jenkins
Secret files. Los archivos reales y sus valores no se versionan ni se incluyen
en este documento. `Develop` usa base de datos y clave Django separadas de
producción.

Las claves de Google Maps/Mapbox se incorporan al frontend durante la etapa
Build desde las variables globales del job Jenkins; reemplazar el Secret file
de despliegue no cambia una imagen ya construida. En la consola del navegador
de staging se observó `NoApiKeys`/`ApiProjectMapError`, por lo que la
autorización de Google Maps aún debe corregirse. Restringe cualquier clave de
navegador por dominio y API, y recompila el frontend para aplicarla.

En ejecuciones anteriores el publicador de estado de commit de Jenkins recibió
HTTP 403 de GitHub, aunque los builds terminaron correctamente. El estado
publicado por Jenkins en GitHub debe revisarse por separado; no se cuenta ese
mensaje como aprobación de una ejecución.

## Evidencias para entregar

- Jenkins con el Multibranch y los jobs `Develop`/`master`, ocultando usuario y
  cualquier dato de cuenta.
- Console Output de `Develop` con Checkout, Build, Test, Docker Build,
  `Delivery - Staging` y `SUCCESS`; incluir el resumen JUnit/conteos y las
  etiquetas SHA.
- `docker ps`/`docker compose ls` de la VPS con ambos entornos saludables,
  dominios HTTPS respondiendo y volúmenes visibles; no mostrar variables ni
  secretos.
- Webhook de GitHub con un evento `push` entregado y el build asociado en
  Jenkins. El `ping` HTTP 200 ya prueba conectividad, pero no reemplaza esta
  evidencia.
- Build de `master` que muestre `Delivery - Production: SUCCESS` antes de
  afirmar que la automatización de producción quedó validada.
- Capturas del proveedor, las versiones de Docker/Compose, la UI segura de
  Jenkins y la demostración práctica del ciclo completo.

Para la operación diaria, consulta [Pipeline de Jenkins](jenkins-pipeline.md),
[Servidor cloud](jenkins-servidor-cloud.md), [Ejecución y despliegue](despliegue.md)
y [Checks de CI](ci-checks.md).

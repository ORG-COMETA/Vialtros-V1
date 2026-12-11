# Pipeline de Jenkins

El pipeline está versionado en [`Jenkinsfile`](../Jenkinsfile). Jenkins valida
el backend y el frontend, ejecuta sus pruebas y construye imágenes identificadas
por el SHA del commit. La configuración del controlador está en la guía del
[servidor cloud](jenkins-servidor-cloud.md).

## Etapas del pipeline

```mermaid
flowchart TD
    A["1. Checkout<br/>revisión asociada al build"] --> B["2. Build<br/>Django check + build React"]
    B --> C["3. Test<br/>backend Django + frontend Jest"]
    C --> D["4. Docker Build<br/>imágenes backend y frontend con tag SHA"]
    D --> S{"Rama validada"}
    S -->|"Develop"| E["5. Delivery staging<br/>proyecto vialtros-staging"]
    S -->|"master"| P["5. Delivery producción<br/>proyecto vialtros"]
```

| Fase | Qué ejecuta | Evidencia |
| --- | --- | --- |
| Checkout | Clona la revisión del job, registra el SHA y comprueba Docker Engine. | SHA en la consola de Jenkins. |
| Build · Backend | Instala las dependencias de `backend/requirements.lock` con hash y ejecuta `python manage.py check`. | Salida de `pip` y resultado del system check. |
| Build · Frontend | Ejecuta `npm ci --ignore-scripts` y `npm run build` con Node.js 22; usa URLs HTTPS de staging en `Develop` y de producción en `master`. | Resultado de compilación de React para el entorno de la rama. |
| Test · Backend | Ejecuta `python manage.py test` sobre la base de pruebas de Django y publica JUnit cuando se genera el reporte. | Conteo en consola y **Test Result** en Jenkins. |
| Test · Frontend | Ejecuta `npm test -- --watchAll=false --passWithNoTests`. | Conteo de pruebas Jest en la consola. |
| Docker Build | Construye `vialtros-backend:sha-<12 caracteres>` y `vialtros-frontend:sha-<12 caracteres>`, con etiquetas OCI de revisión. | Tags y etiquetas que identifican el SHA completo. |
| Delivery · Staging | Solo en `Develop`, inicia o actualiza el proyecto Compose `vialtros-staging`, incluida su base de datos aislada; después comprueba las URL públicas. | Servicios saludables, volumen y red propios del proyecto; frontend HTTP 200 y API HTTP 200/401/403. |
| Delivery · Production | Solo en `master`, después de que build, pruebas e imágenes hayan pasado, actualiza backend/frontend automáticamente; después comprueba las URL públicas. No reinicia PostgreSQL. | Imágenes SHA, estado saludable de Compose y frontend/API accesibles. |

En Vialtros no existe un Dockerfile propio para PostgreSQL: Compose usa la
imagen oficial `postgres:16-alpine`. Jenkins construye las dos imágenes de la
aplicación, no una tercera imagen de base de datos. Producción conserva el
proyecto `vialtros` y el volumen `vialtros_postgres_data`; solo actualiza
backend/frontend con `up --no-deps`. Staging usa `vialtros-staging`, por lo que
Compose crea la red `vialtros-staging_vialtros-network` y el volumen
`vialtros-staging_postgres_data`. La base de staging se inicializa y migra por
separado; no lee ni modifica datos de producción.

El frontend de `master` compila con `https://vialtros.tech/api` y
`wss://vialtros.tech/ws`; `Develop` compila con `https://dev.vialtros.tech/api`
y `wss://dev.vialtros.tech/ws`. Otras ramas usan las URL locales de prueba.
Las claves de Maps/Mapbox se pueden configurar como variables del job; se
compilan en el frontend y son visibles desde el navegador.

## Cómo ejecutan herramientas las etapas

Jenkins comparte su espacio de trabajo dentro de `/var/jenkins_home` y usa el
Docker Engine del servidor mediante el socket. Para ejecutar Python y Node en
contenedores temporales, el Jenkinsfile localiza ese montaje y comparte solo el
volumen o ruta de `JENKINS_HOME`; los contenedores de pruebas no reciben el
socket Docker. Así sus reportes quedan dentro del workspace y Jenkins puede
publicarlos. Esto evita depender de que las rutas del workspace sean idénticas
dentro del controlador y del daemon Docker.

El publicador JUnit conserva el error original cuando una prueba falla antes de
crear el XML. Si las pruebas terminan correctamente pero no generan el reporte,
el pipeline falla con un mensaje explícito. Los reportes existentes se publican
en **Test Result** y se archivan con el build.

El stage **Docker Build** corre después de las pruebas. Las imágenes se etiquetan
con el commit y se construyen en el mismo Docker Engine disponible para el
controlador. No se publican a Docker Hub ni GHCR. Las imágenes de ramas distintas
de `master` se eliminan al terminar; las de `master` se conservan para el paso
de entrega y recuperación.

## Comprobación y recuperación después del despliegue

Después de que Compose marque los servicios como saludables, Jenkins ejecuta una
comprobación HTTP por el dominio público del entorno, con hasta tres intentos
para absorber fallos transitorios de red y errores `5xx`. El frontend debe
responder `200`; la raíz de la API acepta `200`, `401` o `403`, porque una
respuesta de autenticación también confirma que Nginx y Django están atendiendo
la solicitud. Si Compose no logra iniciar los servicios o alguna URL devuelve
otro estado, el pipeline falla.

Antes de actualizar backend y frontend, Jenkins registra las imágenes que están
ejecutándose. Ante un fallo de actualización o de la comprobación HTTP, intenta
restaurar esas dos imágenes con Compose y deja el build como fallido. En la
primera entrega de un entorno puede no existir una versión anterior; en ese caso
Jenkins informa que se requiere revisión manual. La base de datos no se revierte
ni se restaura automáticamente.

El backend ejecuta `migrate` al arrancar. Por eso, cualquier migración que
acompañe a un cambio debe mantener compatibilidad con la versión anterior si se
quiere que el rollback de imágenes recupere el servicio. Antes de migraciones
destructivas se debe contar con un respaldo de base de datos y un procedimiento
de restauración probado; Jenkins no debe restaurar datos automáticamente tras
un error de aplicación.

### Prueba controlada del rollback en staging

El parámetro `SIMULATE_STAGING_SMOKE_FAILURE` está desactivado por defecto y
solo afecta la entrega de la rama `Develop`. Al activarlo, el despliegue a
staging ocurre normalmente, pero el smoke check exige intencionalmente el
código HTTP reservado `599` para el frontend. Como el sitio responde `200`, la
validación falla y Jenkins ejecuta el mismo bloque de restauración que se usa
ante un fallo real. El pipeline aborta antes del despliegue si no encuentra las
dos imágenes anteriores de staging. La etapa de producción no consulta ni usa
este parámetro.

Para ejecutar la prueba, usa **Build with Parameters** en el job `Develop`,
marca `SIMULATE_STAGING_SMOKE_FAILURE` y ejecuta el build. El resultado esperado
es un build fallido después del mensaje de smoke check, seguido de
`Restauración de las imágenes anteriores de staging completada`; Compose debe
mostrar backend y frontend saludables. La URL de staging debe responder
frontend `200` y API `200`, `401` o `403`.

Después, ejecuta el job `Develop` con el parámetro desmarcado. Ese build debe
terminar correctamente y dejar staging desplegado con la revisión vigente. No
actives el parámetro durante un build de `master`.

`disableConcurrentBuilds()` evita dos ejecuciones simultáneas del mismo job de
rama. Como `Develop` y `master` despliegan en proyectos Compose, puertos y
volúmenes distintos, pueden operar en paralelo sin modificar el mismo entorno.

## Configurar Jenkins

El Multibranch Pipeline existente está en `VIALTROS/VIALTROS` y descubre las
ramas `Develop` y `master` del repositorio nuevo. La vista de Jenkins mostró dos
jobs de rama y ningún Pull Request. La descripción visible de la carpeta aún
menciona `develop`, `main` y dice que no despliega; corrígela en Jenkins antes
de usar una captura en la sustentación.

| Campo | Valor |
| --- | --- |
| Branch source | GitHub |
| Repositorio | `ORG-COMETA/Vialtros-V1` |
| Credentials | `github-creds` para consultar el repositorio/API de GitHub y publicar el estado del commit. |
| Discover branches | Activado; incluye las ramas `Develop` y `master`. |
| Script Path | `Jenkinsfile` |
| Pull Requests | GitHub Actions valida las PR; no ejecutes código de forks en el controlador Jenkins, que tiene acceso al Docker Engine de la VPS. |

Si la consola de Jenkins muestra `Could not update commit status` con HTTP 403,
el build puede terminar correctamente, pero GitHub no recibe el estado de
Jenkins. Revisa el token guardado en `github-creds`: para un fine-grained token,
el repositorio necesita `Commit statuses: Read and write`, `Contents: Read` y
`Metadata: Read`. Para un token clásico, `repo:status` permite escribir estados;
mantén además el permiso requerido para leer el código del repositorio. Después
de actualizar la credencial, ejecuta un build y confirma que el estado del
commit aparece en GitHub. [Permiso requerido por GitHub para crear estados](https://docs.github.com/en/rest/commits/statuses)

Jenkins monta el socket Docker del servidor, así que no ejecutes código de PR
en ese controlador. Las pruebas de PR continúan en GitHub Actions. Protege
`Develop` y `master` para que Jenkins solo construya código revisado.

En **Manage Jenkins → System → Global properties → Environment variables**
configura las URL públicas de producción:

| Nombre | Valor requerido para producción |
| --- | --- |
| `REACT_APP_API_URL` | `https://vialtros.tech/api` |
| `REACT_APP_WS_URL` | `wss://vialtros.tech/ws` |
| `REACT_APP_GOOGLE_MAPS_API_KEY` | Opcional; clave restringida por dominio y API. |
| `REACT_APP_GOOGLE_MAPS_MAP_ID` | Opcional. |
| `REACT_APP_GOOGLE_ROUTES_API_KEY` | Opcional; restringe la clave por dominio y API. |
| `REACT_APP_MAPBOX_TOKEN` | Opcional; usa restricciones de navegador. |

No copies credenciales de base de datos ni secretos de servidor a estas
propiedades. Jenkins rechazará la construcción de `master` si las URL de API o
WebSocket siguen apuntando a `localhost` o no usan HTTPS. Las claves de Maps y
Mapbox se insertan en el JavaScript durante `Build - Frontend`; restringe las
claves de navegador por dominio y API. Los Secret files de Delivery no cambian
una imagen frontend que ya fue construida.

El stage de producción requiere la credencial Jenkins **Secret file** con el ID
`vialtros-production-env`, cuyo contenido es el `.env` productivo. El stage de
staging requiere `vialtros-staging-env`, creado con una copia privada de
[`vialtros-staging.env.example`](vialtros-staging.env.example) que tenga valores
aleatorios propios para PostgreSQL y `DJANGO_SECRET_KEY`. No reutilices secretos
ni bases de datos entre entornos, no subas los archivos reales a Git ni los
pegues en los logs. Protege `master` para aceptar solo PR revisadas y checks
exitosos; una actualización validada en `Develop` entrega a staging y una en
`master` entrega a producción.

El manifiesto de plugins está en [`infra/jenkins/plugins.txt`](../infra/jenkins/plugins.txt).
Un volumen `JENKINS_HOME` ya inicializado no instala automáticamente los plugins
agregados al manifiesto. Verifica e instala los plugins requeridos desde
**Manage Jenkins → Plugins**, reinicia cuando Jenkins lo solicite y confirma
que el job Multibranch aparece antes de desactivar el job anterior.

## Disparador desde GitHub

El webhook está configurado en **Settings → Webhooks** del repositorio nuevo:

- Payload URL: `https://jenkins.vialtros.tech/github-webhook/`
- Content type: `application/json`
- Secret: vacío; no se configuró un secreto compartido en Jenkins para esta integración.
- Eventos: **Pushes**.

El evento inicial `ping` recibió HTTP 200, por lo que GitHub llega al endpoint
de Jenkins. Falta confirmar una entrega `push` real y que origine un build de
`Develop`; un `ping`, un escaneo manual o **Build Now** no demuestran ese
disparador. El sondeo periódico puede mantenerse como respaldo.

Nginx enruta producción a `127.0.0.1:3000` (frontend) y
`127.0.0.1:8000` (API/WebSocket). Staging usa `127.0.0.1:3001` y
`127.0.0.1:8001`; `/api/` y `/ws/` de `dev.vialtros.tech` van al backend de
staging. La VPS registró handshakes HTTP 101 para las conexiones WebSocket de
monitorización y tracking.

## Comprobar las etapas actuales

El build satisfactorio de `Develop` para `bbfa0f920fe532cd71f45a8d493d0947c73fcd3e`
pasó `python manage.py check`, 30 pruebas Django, 159 pruebas Jest, construyó
las dos imágenes con etiqueta `sha-bbfa0f920fe5` y completó
`Delivery - Staging`. Compose confirmó frontend, backend y PostgreSQL
saludables en sus puertos de staging. En la rama `master` la vista mostró un
último build satisfactorio, pero falta confirmar en su consola que
`Delivery - Production` terminó en `SUCCESS`.

## Referencias

- [Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/)
- [Multibranch Pipeline](https://www.jenkins.io/doc/book/pipeline/multibranch/)
- [Webhook del plugin GitHub](https://plugins.jenkins.io/github/)
- [GitHub Branch Source](https://plugins.jenkins.io/github-branch-source/)

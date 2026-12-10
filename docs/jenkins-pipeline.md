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
    D --> E["5. Delivery<br/>automático solo en master"]
    E --> F["Compose actualiza backend y frontend"]
```

| Fase | Qué ejecuta | Evidencia |
| --- | --- | --- |
| Checkout | Clona la revisión del job, registra el SHA y comprueba Docker Engine. | SHA en la consola de Jenkins. |
| Build · Backend | Instala las dependencias de `backend/requirements.lock` con hash y ejecuta `python manage.py check`. | Salida de `pip` y resultado del system check. |
| Build · Frontend | Ejecuta `npm ci --ignore-scripts` y `npm run build` con Node.js 22. | Resultado de compilación de React. |
| Test · Backend | Ejecuta `python manage.py test` sobre la base de pruebas de Django y publica JUnit cuando se genera el reporte. | Conteo en consola y **Test Result** en Jenkins. |
| Test · Frontend | Ejecuta `npm test -- --watchAll=false --passWithNoTests`. | Conteo de pruebas Jest en la consola. |
| Docker Build | Construye `vialtros-backend:sha-<12 caracteres>` y `vialtros-frontend:sha-<12 caracteres>`, con etiquetas OCI de revisión. | Tags y etiquetas que identifican el SHA completo. |
| Delivery · Production | Solo en `master`, después de que build, pruebas e imágenes hayan pasado, actualiza backend/frontend automáticamente. No reinicia PostgreSQL. | Imágenes SHA y estado saludable de Compose. |

En Vialtros no existe un Dockerfile propio para PostgreSQL: Compose usa la
imagen oficial `postgres:16-alpine`. Por eso Jenkins construye dos imágenes de
la aplicación, no una tercera imagen de base de datos. La entrega usa el proyecto
Compose `vialtros`, la red `vialtros_vialtros-network` y verifica que existe el
volumen `vialtros_postgres_data`. `up --no-deps` actualiza únicamente backend y
frontend; el servicio de base de datos y su volumen quedan fuera de la operación.

El frontend de producción requiere `REACT_APP_API_URL` con `https://` y
`REACT_APP_WS_URL` con `wss://`. Para pruebas de ramas se permiten los valores
locales predeterminados. Las claves de Maps/Mapbox se pueden configurar como
variables del job; se compilan en el frontend y son visibles desde el navegador.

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

## Configurar Jenkins

El job actual `Vialtros-CI` es un Pipeline de rama única. Conserva ese job hasta
que el nuevo pase una ejecución completa. Crea un job **Multibranch Pipeline**
llamado `Vialtros-CI-CD` para que Jenkins defina `BRANCH_NAME` correctamente y
construya `Develop` y `master` al recibir cambios:

| Campo | Valor |
| --- | --- |
| Branch source | GitHub |
| Repositorio | `ORG-COMETA/Vialtros-V1` |
| Credentials | Ninguna mientras el repositorio sea público. |
| Discover branches | Activado; incluye las ramas `Develop` y `master`. |
| Script Path | `Jenkinsfile` |
| Discover pull requests | Desactivado, incluidas las PR de forks. GitHub Actions valida las PR. |

Jenkins monta el socket Docker del servidor, así que no ejecutes código de PR
en ese controlador. Las pruebas de PR continúan en GitHub Actions. Protege
`Develop` y `master` para que Jenkins solo construya código revisado.

En **Manage Jenkins → System → Global properties → Environment variables**
configura las URL públicas que Nginx enruta en la VPS auditada:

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
WebSocket siguen apuntando a `localhost` o no usan HTTPS.

El stage Delivery requiere la credencial Jenkins **Secret file** con el ID
`vialtros-production-env`, cuyo contenido es el `.env` de producción. No guardes
esa copia en Git ni la pegues en la consola del build. El archivo solo se
inyecta durante Delivery. Al proteger `master` para aceptar solo PR revisadas y
checks exitosos, Jenkins puede desplegar automáticamente al terminar las
validaciones de esa rama.

El manifiesto de plugins está en [`infra/jenkins/plugins.txt`](../infra/jenkins/plugins.txt).
Un volumen `JENKINS_HOME` ya inicializado no instala automáticamente los plugins
agregados al manifiesto. Verifica e instala los plugins requeridos desde
**Manage Jenkins → Plugins**, reinicia cuando Jenkins lo solicite y confirma
que el job Multibranch aparece antes de desactivar el job anterior.

## Disparador desde GitHub

La configuración del webhook se hace en GitHub, no en el Jenkinsfile. Añade un
webhook en **Settings → Webhooks** del repositorio nuevo con:

- Payload URL: `https://jenkins.vialtros.tech/github-webhook/`
- Content type: `application/json`
- Secret: el mismo secreto aleatorio creado como credencial Jenkins.
- Eventos: **Pushes**.

El job Multibranch debe descubrir `Develop` y `master`. Mantén activado el
sondeo periódico como respaldo mientras confirmas que el webhook llega a
Jenkins. Nunca pegues el secreto en el repositorio, en logs o en este documento.

## Comprobar las etapas actuales

Desde Jenkins, ejecuta **Scan Multibranch Pipeline Now** y luego el build de
`Develop`. La vista debe mostrar Checkout, los dos Build, los dos Test y Docker
Build. Confirma JUnit cuando se genere, el conteo React y los tags en consola.
El build de `master` ejecuta Delivery automáticamente después de pasar las
validaciones. La primera ejecución de producción debe hacerse con una ventana
breve de mantenimiento: Compose reemplaza backend/frontend y espera sus
healthchecks antes de concluir. Si Compose falla, Jenkins marca el build como
fallido.

## Referencias

- [Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/)
- [Multibranch Pipeline](https://www.jenkins.io/doc/book/pipeline/multibranch/)
- [Webhook del plugin GitHub](https://plugins.jenkins.io/github/)
- [GitHub Branch Source](https://plugins.jenkins.io/github-branch-source/)

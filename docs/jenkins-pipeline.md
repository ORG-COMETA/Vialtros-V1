# Pipeline de Jenkins

El archivo [`Jenkinsfile`](../Jenkinsfile) define el pipeline de Vialtros como
código. El pipeline realiza el checkout del repositorio y construye las
imágenes Docker del backend y del frontend.
El aprovisionamiento y acceso seguro del controlador están en la guía del
[servidor cloud para Jenkins](jenkins-servidor-cloud.md).

## Etapas actuales

El siguiente diagrama muestra el orden que ejecuta hoy `Jenkinsfile`. Las
imágenes se construyen antes de las pruebas de backend, permanecen locales en
el Docker Engine del agente y se eliminan al terminar. No hay una etapa de
publicación ni de despliegue en Jenkins.

```mermaid
flowchart TD
    A["1. Checkout<br/>checkout scm"] --> B["2. Build<br/>imagen backend + imagen frontend"]
    B --> C["3. Test - Backend<br/>python manage.py test"]
    C --> D["JUnit<br/>publica y archiva el reporte"]
    D --> E["Post always: cleanup<br/>elimina las imágenes del build"]
```

| Etapa | Acción actual | Resultado |
| --- | --- | --- |
| Checkout | Obtiene del SCM la revisión elegida por el job. | Código del commit que se va a validar. |
| Build | Construye las imágenes Docker de backend y frontend. | Imágenes locales etiquetadas con revisión y ejecución. |
| Test - Backend | Ejecuta la suite Django dentro de la imagen del backend. | Estado de pruebas y reporte JUnit. |
| Post | Publica el reporte JUnit si se ejecutó la etapa de pruebas y elimina las imágenes al finalizar. | Evidencia del build sin conservar imágenes para despliegue. |

Si las pruebas fallan, Jenkins marca el build como fallido; la limpieza corre
igualmente. El orden real no coincide con un pipeline que prueba primero y
construye las imágenes al final. El diagrama documenta el `Jenkinsfile`
presente; no implica que Jenkins ya despliegue a la VPS.

El CI de [GitHub Actions](ci-checks.md) es independiente: se ejecuta en pushes
y Pull Requests, y añade pruebas de frontend, Compose/PostgreSQL y controles de
documentación. En la configuración de Jenkins revisada para este trabajo, el
job `Vialtros-CI` apunta a `Develop` y tiene desactivados los disparadores
automáticos; se inicia con **Build Now**. El disparador se configura en Jenkins,
no en este archivo.

El pipeline usa sintaxis Declarative, solicita cualquier agente disponible con
`agent any` y ejecuta `checkout scm` dentro de `stage('Checkout')`. La opción
`skipDefaultCheckout()` evita que Jenkins haga también el checkout automático
antes de esa etapa. `checkout scm` toma el repositorio y la revisión asociados
al job, en lugar de incluir una URL o credenciales en el archivo. `Build`
construye las imágenes `vialtros-backend:<tag>` y
`vialtros-frontend:<tag>` con sus Dockerfiles. El tag combina los primeros 12
caracteres de `GIT_COMMIT` (o `BUILD_NUMBER` si no hay revisión) con el
identificador de esa ejecución de Jenkins.

El registro y el namespace se leen de `DOCKER_REGISTRY` y
`DOCKER_IMAGE_NAMESPACE`, variables configuradas en el job de Jenkins. Si
también se define `DOCKER_CREDENTIALS_ID`, el pipeline obtiene la credencial
Username/Password desde Jenkins, inicia sesión solo durante el build y cierra
la sesión en un bloque `finally`. Los valores sensibles nunca están escritos
en el Jenkinsfile. Si no se configuran esas variables, las imágenes se crean
con nombres locales (`vialtros-backend:<tag>` y `vialtros-frontend:<tag>`).

Si solo se configura una de las variables de autenticación, el pipeline falla
con un mensaje de configuración antes de construir. Si un `docker build`
falla, Jenkins conserva el código de salida y marca el pipeline como fallido.

Después del checkout, la etapa **Test - Backend** reutiliza la imagen de backend
construida en `Build`:

1. Instala `unittest-xml-reporting` dentro del contenedor de pruebas.
2. Ejecuta toda la suite con `python manage.py test`.
3. Genera `backend/test-reports/junit.xml`.
4. Publica el XML con el plugin JUnit y lo conserva como artefacto del build.

El comando de pruebas conserva el código de salida de Django. Si una prueba
falla, la etapa falla y Jenkins detiene el pipeline. La validación sigue el
mismo comando de backend que usa el [workflow de CI de GitHub Actions](ci-checks.md).
El agente necesita Git, Docker CLI y acceso a un daemon Docker. Python, Node y
las dependencias se instalan dentro de las imágenes durante el build.
Al terminar, el pipeline elimina las imágenes construidas para no acumularlas
en el daemon Docker del agente.

## Configurar el job

Se recomienda **Multibranch Pipeline** para que Jenkins detecte ramas y use el
Jenkinsfile de cada una. Para probar solo una rama también se puede crear un
job **Pipeline** con definición **Pipeline script from SCM**.

Configura estos valores en Jenkins:

| Campo | Valor |
| --- | --- |
| SCM | Git |
| Repository URL | `https://github.com/ORG-COMETA/Vialtros-V1.git` |
| Credentials | Ninguna si el repositorio es público; para uno privado, selecciona una credencial creada en Jenkins. |
| Branch (job Pipeline) | `*/Develop` para la rama de integración; sustituye `Develop` por otra rama publicada si quieres validarla. En Multibranch, configura el descubrimiento de ramas y Pull Requests. |
| Script Path | `Jenkinsfile` |
| Agent | Un agente Linux/Unix conectado con un executor disponible, Git, Docker CLI y acceso al Docker Engine. |

Para que Jenkins encuentre una rama, debe estar publicada en el remoto antes de
escanearla. El job usa la revisión seleccionada por Jenkins y no requiere
editar `Develop`. El pipeline construye ambas imágenes, pero no las publica en
un registro.

Para autenticación contra un registro, define en la configuración del job:

| Variable | Valor |
| --- | --- |
| `DOCKER_REGISTRY` | Host del registro, por ejemplo `docker.io`; se configura junto con `DOCKER_CREDENTIALS_ID` para iniciar sesión. |
| `DOCKER_IMAGE_NAMESPACE` | Namespace o usuario que prefija las imágenes; puede quedar vacío para builds locales |
| `DOCKER_CREDENTIALS_ID` | ID de una credencial Jenkins de tipo Username with password |

`DOCKER_REGISTRY` y `DOCKER_CREDENTIALS_ID` deben configurarse juntos o dejarse
ambos vacíos. `DOCKER_IMAGE_NAMESPACE` puede usarse por separado para prefijar
las etiquetas locales. La contraseña nunca se incluye en el repositorio ni en
los argumentos del comando `docker build`.

El checkout requiere conectividad al repositorio y permisos de lectura si es
privado.

## Comprobar checkout y build

1. Guarda la configuración del job y ejecuta **Build Now** (o **Scan Multibranch Pipeline Now** y luego la rama).
2. Confirma que el stage view muestra `Checkout`, `Build` y `Test - Backend`.
3. En la consola, confirma que ambos builds terminan y que las pruebas backend generan el reporte JUnit.
4. Si configuraste el registro, confirma que el login aparece enmascarado y que el logout se ejecuta al terminar.
5. Confirma que las imágenes construidas se eliminan al finalizar el pipeline.
6. Para revisar el manejo de errores, provoca un fallo de build en una rama de prueba y confirma que Jenkins marca el pipeline como fallido.

La ejecución se considera correcta cuando el checkout, ambos builds y las
pruebas backend terminan con éxito, y el reporte aparece en **Test Result**. El
agente necesita acceso de red al repositorio y a los registros de imágenes y
dependencias usados por los Dockerfiles.

## Referencias oficiales

- [Using a Jenkinsfile](https://www.jenkins.io/doc/book/pipeline/jenkinsfile/): sintaxis Declarative y uso de `checkout scm`.
- [Pipeline as Code](https://www.jenkins.io/doc/book/pipeline/pipeline-as-code/): Multibranch Pipeline y checkout de la revisión origen.
- [Pipeline Syntax](https://www.jenkins.io/doc/book/pipeline/syntax/): opción `skipDefaultCheckout`.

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
| Pipeline reproducible | [`Jenkinsfile`](../Jenkinsfile) versionado con Checkout, Build, Test, Docker Build y Delivery automático en `master` después de las validaciones. | El build de Jenkins en `master` pasó hasta Docker Build; el Delivery automático se comprobará después de integrar esta actualización. |
| Pruebas automatizadas | Jenkins ejecuta Django y React; GitHub Actions ejecuta backend, frontend y Compose con PostgreSQL. | En el build de `master` se aprobaron 30 pruebas Django y 159 pruebas Jest. |
| Construcción de imágenes | Jenkins etiqueta backend y frontend con el SHA del commit. | En el build de `master` se construyeron ambas imágenes con la etiqueta `sha-8ebb64a88d91`. |
| Entrega con Docker Compose en la VPS | Compose ejecuta la aplicación y PostgreSQL detrás de Nginx; se identificó el volumen persistente. | El Jenkinsfile usa `--no-deps` para no reiniciar PostgreSQL; se agregó la credencial requerida y falta confirmar una ejecución automática exitosa. La VPS sigue en el repositorio anterior hasta completar esa validación. |
| Manual técnico y demostración | Guías Jenkins, Compose y despliegue; este control de criterios. | Manual actualizado; faltan captura y demostración del pipeline y entrega final. |

### Auditoría de la VPS (10 de diciembre de 2026)

La revisión de solo lectura confirmó Ubuntu 24.04.5 en `srv2243002`, con 7.8
GiB de RAM y 86 GiB disponibles en disco. Docker Compose mantiene el proyecto
`vialtros` desde `/opt/Vialtros/docker-compose.yml`; Nginx atiende
`vialtros.tech`, `dev.vialtros.tech` y `jenkins.vialtros.tech`. Apache está
inactivo.

PostgreSQL corre como `vialtros-postgres` y monta el volumen persistente
`vialtros_postgres_data` en `/var/lib/postgresql/data`. Jenkins mantiene su
volumen independiente `jenkins_home`. El checkout real está en `/opt/Vialtros`,
pero todavía apunta al repositorio anterior `Vialtros-ORG/Vialtros`, rama
`master`, revisión `e58eba3`; el nuevo repositorio aún no se ha desplegado allí.
Git reportó además un archivo sin seguimiento cuyo nombre termina en un espacio
ASCII, representado como `<.env␠>` para que el espacio sea visible. No se
inspeccionó su contenido ni se debe borrar o renombrar hasta confirmar su
función. La inspección encontró `.env` con modo `600`, y `.env.save` y
`<.env␠>` con modo `644`. Se corrigieron los tres modos a `600`; no se leyó ni
registró el contenido.

La salida de `docker ps` mostró los puertos 3000, 5432 y 8000 publicados en
todas las interfaces. El firewall de Hostinger fue revisado: acepta TCP 22, 80
y 443, y termina con una regla `drop any`; por tanto, no autoriza esos tres
puertos de Docker desde Internet. UFW también permite solo 22, 80 y 443, pero
Docker puede desviar el tráfico publicado antes de las reglas normales de
UFW. Se limitarán los puertos de aplicación a loopback como defensa en
profundidad. Antes de recrear contenedores, conserva el proyecto Compose
`vialtros` y el volumen `vialtros_postgres_data`; no uses `down -v` ni elimines
el volumen.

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
5. Delivery automático en `master` una vez pasen las pruebas y se construyan las
   imágenes. GitHub debe proteger `master` y exigir PR revisada y checks verdes;
   Compose actualiza backend/frontend sin reiniciar PostgreSQL.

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
5. Proteger `master` para que solo reciba cambios aprobados por PR y con checks
   exitosos. Jenkins ejecutará Compose automáticamente al validar esa rama;
   observar la primera actualización y confirmar la salud de los servicios.

En GitHub se deberá proteger `Develop` y `master`, exigir los checks de GitHub
Actions y aprobar cambios a `master` antes de que Jenkins pueda solicitar el
despliegue.

## Evidencias para la entrega

- Jenkins con el Multibranch Pipeline conectado al repositorio nuevo.
- Build de `Develop` mostrando Checkout, Build, Test y Docker Build en verde.
- JUnit de Django y resumen de pruebas de React en Jenkins.
- Etiquetas de las dos imágenes que incluyen el SHA del commit.
- Ejecución exitosa automática del stage Delivery y `docker compose ps`
  saludable en la VPS, sin modificar ni borrar el volumen PostgreSQL existente.
- Aplicación HTTPS abierta, con respuesta de API y una comprobación de
  WebSocket si se usa tracking en tiempo real.
- Captura sin secretos ni datos personales para el informe.

Para el estado detallado de los flujos actuales, consulta [CI](ci-checks.md),
[Jenkins](jenkins-pipeline.md) y [despliegue](despliegue.md).

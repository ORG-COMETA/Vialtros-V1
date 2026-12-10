# Servidor cloud para Jenkins

Documentación de aprovisionamiento y operación de Jenkins para
`ORG-COMETA/Vialtros-V1`.
El servidor se aprovisionó en Hostinger después de que OCI Always Free no ofreciera capacidad
para la forma Ampere A1 en la región de la cuenta. La VM A1 de OCI que se
configuró durante el intento no se creó.

## Proveedor y recursos aprovisionados

| Campo | Configuración reportada |
| --- | --- |
| Proveedor | Hostinger |
| Plan | VPS KVM 2, un mes |
| Costo reportado | COP 38.900 por el primer mes; confirmar renovación e impuestos en el panel de facturación |
| Región | Estados Unidos, Asheville |
| Recursos | 2 vCPU, 8 GB RAM, 100 GB NVMe |
| Sistema | Ubuntu 24.04.5 LTS |
| Acceso administrativo | SSH con clave pública; acceso inicial como `root` |

El precio y los recursos de la tabla provienen de los datos compartidos durante
el aprovisionamiento y deben respaldarse con captura del panel del VPS y del
recibo, ocultando IP, datos de pago e identificadores de cuenta. Desactivar la
renovación automática desde la cuenta si el equipo solo necesita el servidor
durante un mes; comprobar la fecha de vencimiento para evitar cargos posteriores.

Se comparó OCI Always Free como alternativa sin costo fijo, pero la creación de
`VM.Standard.A1.Flex` falló por falta de capacidad (`Out of host capacity`). No
se eligió Render porque el despliegue administrado de servicios no proporciona
el control de una VM con daemon Docker de host requerido por este Jenkins. AWS
Lightsail/EC2 no se aprovisionaron.

## Red y acceso SSH

La VM tiene una dirección IPv4 pública. Compose enlaza Jenkins a
`127.0.0.1:8080`; la URL `https://jenkins.vialtros.tech/` responde a través de
Nginx con TLS. No se publica el puerto 8080 ni el 50000 de agentes en Internet.
El 6 de diciembre de 2026, una solicitud HTTPS a `/login` respondió `200`, con
verificación TLS correcta y los encabezados
`Server: nginx/1.24.0` y `X-Jenkins: 2.580.3`. Esto confirma que la página de
acceso responde; no vuelve a validar un inicio de sesión administrativo.

Desde PowerShell, con la clave privada guardada fuera del repositorio:

```powershell
$key = "$HOME\.ssh\hostinger"
ssh -i $key -L 8080:127.0.0.1:8080 root@<IP_PUBLICA>
```

Mantén abierta esa terminal y visita `http://localhost:8080` como acceso de
respaldo. La URL principal es `https://jenkins.vialtros.tech/`. Nunca pegues la
clave privada, su passphrase, contraseñas, tokens ni la IP pública en el repo o
en capturas compartidas. La conexión SSH se verificó según el registro de
configuración, pero las capturas de evidencia deben agregarse al ticket.

El acceso SSH inicial fue con `root` y autenticación por clave. Como siguiente
mejora de seguridad, crea un usuario administrador con `sudo`, verifica que
puede entrar con su propia clave y solo después deshabilita el inicio SSH de
`root`. En el firewall del proveedor y del sistema operativo limita TCP 22 a las
IP del equipo que administra el servidor. No abras 8080, 50000 ni el puerto 5432
de PostgreSQL al público.

## Docker, Compose y Jenkins

En Ubuntu se instalaron Docker Engine y Docker Compose plugin desde el
repositorio oficial de Docker. Se reportó como evidencia la salida de
`hello-world`, `docker compose version` (v5.8.1) y la creación de 4 GB de swap.
El servidor Jenkins se construyó desde `jenkins/jenkins:lts-jdk21`, añadiendo
Docker CLI y Compose plugin, y se inició como contenedor con reinicio automático
y volumen persistente `jenkins_home`. El proxy Nginx existente termina HTTPS y
envía las solicitudes a Jenkins; Compose no administra esa configuración.

La instalación manual registrada usó el patrón siguiente: publicación local en
`127.0.0.1` y acceso al socket Docker. Es referencia del contenedor que se está
migrando; los despliegues nuevos deben usar el Compose de `infra/jenkins`.

```bash
docker run -d --name jenkins --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -v jenkins_home:/var/jenkins_home \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --group-add "$(stat -c %g /var/run/docker.sock)" \
  vialtros-jenkins
```

Jenkins quedó en ejecución y se confirmó que el contenedor está `Up`; también
se reportó la configuración inicial y la activación de Docker Pipeline. El
job `vialtros-checkou` confirma el funcionamiento de Pipeline y Git, aunque
la evidencia no incluye la lista nominal de plugins. La imagen de esta rama
instala los cuatro plugins de `infra/jenkins/plugins.txt` en una instalación
nueva. En un volumen Jenkins ya inicializado, instálalos desde
**Manage Jenkins → Plugins → Available plugins** y reinicia el controlador.
La contraseña inicial de Jenkins y la contraseña del administrador son
credenciales privadas: no deben incluirse en evidencias.

> **Riesgo de seguridad:** montar `/var/run/docker.sock` dentro del contenedor
> permite controlar Docker en el host y equivale prácticamente a privilegios de
> administrador. Limita el acceso a Jenkins y ejecuta solo pipelines de ramas y
> colaboradores de confianza.

Los archivos de [`infra/jenkins`](../infra/jenkins/) contienen la instalación
del controlador para Ubuntu 24.04 mediante Docker Compose. El Compose reutiliza el
volumen Docker llamado `jenkins_home`, que coincide con el usado por el comando
manual registrado anteriormente. Antes de migrar, confirma el nombre y el
destino del volumen con `docker inspect`, genera un respaldo y detén/elimina
solo el contenedor anterior; no elimines el volumen.

Para aprovisionar una VM Ubuntu 24.04, configura primero un proxy HTTPS en el
host hacia `127.0.0.1:8080`. En el VPS actual, Nginx ya sirve el dominio
`jenkins.vialtros.tech`; conserva ese bloque y su certificado TLS. Restringe SSH
a las IP administrativas y no habilites el puerto 8080 en el firewall público.
Clona el repositorio, entra a su raíz y ejecuta:

```bash
sudo ./infra/jenkins/bootstrap-ubuntu.sh
```

El script instala Docker Engine y Compose en el host, construye la imagen de
Jenkins, instala los plugins declarados y levanta el controlador. Nginx continúa
siendo responsable del certificado y de la ruta HTTPS. Conserva el túnel SSH
como vía de respaldo. No abras 8080 ni el puerto 50000 de agentes al público.

### Migrar la instalación Jenkins existente

El VPS ya tiene un contenedor creado manualmente. Antes de usar el Compose, no
levantes un segundo contenedor en el puerto 8080. Comprueba el contenedor y el
volumen reales:

```bash
docker ps --format 'table {{.Names}} {{.Ports}}'
docker inspect jenkins --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{println}}{{end}}'
```

Si el volumen se llama `jenkins_home`, Compose lo reutiliza. Antes de detener el
contenedor, crea un respaldo fuera del repositorio:

```bash
sudo mkdir -p /root/jenkins-backups
sudo chmod 0700 /root/jenkins-backups
docker run --rm -v jenkins_home:/source:ro -v /root/jenkins-backups:/backup alpine sh -c 'tar -czf /backup/jenkins_home-$(date +%F-%H%M%S).tgz -C /source .'
```

Verifica que el archivo de respaldo existe y tiene contenido. Luego detén y
elimina el contenedor anterior **sin `docker rm -v`**, conservando el volumen:

```bash
docker stop jenkins
docker rm jenkins
sudo ./infra/jenkins/bootstrap-ubuntu.sh
```

Si el contenedor o volumen tienen otro nombre, adapta los comandos y el nombre
`jenkins_home` en `compose.yaml` antes de migrar. Si no se puede confirmar el
volumen correcto, detén la migración y conserva el contenedor actual.

### Asistente inicial y plugins

En una instalación nueva, abre `https://jenkins.vialtros.tech`. Obtén la clave
de desbloqueo desde el servidor y úsala una sola vez en el asistente:

```bash
cd /opt/vialtros-jenkins
sudo docker compose exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Instala los plugins sugeridos y crea una cuenta administradora personal. Luego,
en **Manage Jenkins → System**, configura **Jenkins URL** como
`https://jenkins.vialtros.tech/`. No dejes el acceso anónimo habilitado. Confirma
en **Manage Jenkins → Plugins → Installed** que aparecen:

| Plugin | ID | Uso |
| --- | --- | --- |
| Git | `git` | Checkout desde GitHub |
| Pipeline | `workflow-aggregator` | Jobs definidos con `Jenkinsfile` |
| Docker | `docker-plugin` | Aprovisionar agentes Docker bajo demanda |
| Docker Pipeline | `docker-workflow` | Pasos Docker dentro de pipelines |

El Pipeline actual ejecuta Docker CLI contra el socket del host; el plugin
Docker se incluye para cumplir el requisito y habilitar Docker Cloud cuando se
configure un agente dinámico. Docker Pipeline ofrece pasos como `docker.build`.
Para un volumen ya inicializado, instala los plugins desde el administrador de
plugins en la interfaz, reinicia Jenkins y verifica la lista de plugins
instalados. La lista de la imagen no fuerza la instalación en un
`JENKINS_HOME` preexistente.

Después del primer inicio, comprueba la ruta externa y el estado de los
servicios:

```bash
curl -I http://jenkins.vialtros.tech/login
curl -I https://jenkins.vialtros.tech/login
cd /opt/vialtros-jenkins
sudo docker compose ps
sudo docker compose logs --tail=100 jenkins
```

`/login` debe responder desde Jenkins por HTTPS. Confirma en el navegador que el
certificado es válido y que el panel permite iniciar sesión con la cuenta
administradora creada. Oculta dominio/IP, nombres de usuario y
salidas que revelen credenciales antes de adjuntar capturas.

## Conexión con GitHub y pipeline

El repositorio `ORG-COMETA/Vialtros-V1` es público, de modo que clonar por HTTPS
no requiere un token de escritura. La conexión de red puede comprobarse desde el
host o el contenedor con:

```bash
git ls-remote https://github.com/ORG-COMETA/Vialtros-V1.git HEAD
```

### Antecedente: job conectado al repositorio anterior

La verificación `vialtros-checkou` que aparece en el historial se ejecutó
contra `Vialtros-ORG/Vialtros`. Sus resultados de checkout, versiones de Docker
y credenciales describen el repositorio anterior y no cuentan como validación
de `ORG-COMETA/Vialtros-V1`. No reutilices ese job como evidencia de la
integración actual. El job `Vialtros-CI` se conectó después al repositorio
nuevo, pero todavía debe ejecutar con éxito el Jenkinsfile actualizado de esta
rama.

El Pipeline usa `BRANCH_NAME` para distinguir ramas. Crea un **Multibranch
Pipeline** nuevo, según la guía [Pipeline de Jenkins](jenkins-pipeline.md), en
lugar de cambiar el job manual actual:

| Campo | Valor |
| --- | --- |
| Tipo de job | Multibranch Pipeline |
| Branch source | GitHub |
| Repositorio | `ORG-COMETA/Vialtros-V1` |
| Credentials | Ninguna mientras el repositorio sea público. |
| Filtro de ramas | Incluir `Develop` y `master`. |
| Script Path | `Jenkinsfile` |
| Descubrimiento de PR | Desactivado; GitHub Actions valida los Pull Requests. |

Jenkins requiere que `Develop` y `master` existan en el remoto. Mantén el job
`Vialtros-CI` hasta que el Multibranch termine correctamente una ejecución de
`Develop`; después puedes deshabilitar el job viejo. No almacenes tokens,
contraseñas ni claves en el repositorio.

## Evidencias y estado de aceptación

La siguiente evidencia corresponde a una verificación anterior y no garantiza
el estado actual del servidor. Repite estas comprobaciones antes de considerar
la instancia lista. Según el registro y la salida de consola compartidos, se verificaron acceso SSH,
Docker, Docker Compose, Jenkins en ejecución, acceso a la UI por túnel SSH,
activación del plugin Docker Pipeline y un checkout exitoso de `Develop` desde
GitHub. En Jenkins también se configuraron las credenciales `github-creds` y
`dockerhub-creds`; no se incluyen sus valores. La salida `SUCCESS` corresponde
al job de verificación manual, que comprobó el checkout y que Jenkins puede
ejecutar Docker/Compose. No ejecutó el `Jenkinsfile` completo; ese pipeline se
valida en las tareas de CI/CD relacionadas. Adjunta al ticket las capturas
originales sin secretos.

El build #7 de `fix/20-jenkins-test-image-env` es evidencia histórica del
pipeline anterior: construyó las imágenes, pasó las 30 pruebas del backend y
publicó `junit.xml`. No valida el Jenkinsfile actual, el stage Delivery ni el
despliegue en la VPS; esos pasos requieren una nueva ejecución después de
configurar el Multibranch.

| Criterio | Estado con la información disponible |
| --- | --- |
| Servidor cloud aprovisionado y accesible | Verificado por SSH; adjuntar captura de conexión y recursos |
| Docker y Docker Compose | Reportados como instalados y comprobados; volver a capturar la salida en el servidor actual |
| Jenkins operativo y UI segura | Históricamente `/login` respondió 200 por HTTPS mediante Nginx; volver a comprobar TLS y acceso administrativo |
| Plugins del manifiesto | Pendiente de confirmar e instalar en el volumen persistente existente |
| Panel de administración | Dashboard visible en la sesión de configuración; adjuntar captura sin datos personales |
| Conexión al repositorio nuevo | `Vialtros-CI` apunta a `ORG-COMETA/Vialtros-V1`; falta un build exitoso del Jenkinsfile actualizado |
| Credenciales | La clonación HTTPS del repositorio público no necesita secreto; las credenciales privadas solo se agregan cuando una etapa las requiera |
| Entorno preparado para el pipeline CI/CD | El Docker socket está montado según la configuración registrada; volver a ejecutar `docker version` desde el nuevo Multibranch |
| Proveedor, recursos, instalación y configuración documentados | Documentados en este runbook; adjuntar capturas del proveedor y de la operación |

Capturas recomendadas para el issue: resumen de instancia y recursos del VPS,
`cat /etc/os-release`, `docker version`, `docker compose version`, salida de
`docker ps` con nombres/IP ocultos, dashboard de Jenkins sin mostrar datos de
usuario o contraseñas, URL HTTPS con certificado válido, plugins instalados y
el Console Output del job `Vialtros-CI-CD/Develop` con checkout del repositorio
nuevo, versiones de Docker/Compose, etapas verdes y `SUCCESS`. También adjunta
la evidencia SSH/recursos y el panel del VPS. Guarda las capturas fuera del
repositorio y oculta direcciones IP y datos personales.

## Referencias

- [Documentación de Docker Engine para Ubuntu](https://docs.docker.com/engine/install/ubuntu/)
- [Instalación y requisitos de Jenkins en Linux](https://www.jenkins.io/doc/book/installing/linux/)
- [Git plugin](https://plugins.jenkins.io/git/)
- [Docker plugin](https://plugins.jenkins.io/docker-plugin/)
- [Docker Pipeline plugin](https://plugins.jenkins.io/docker-workflow/)
- [Pipeline plugin](https://plugins.jenkins.io/workflow-aggregator/)
- [Jenkins: Pipeline desde SCM](https://www.jenkins.io/doc/book/pipeline/getting-started/)

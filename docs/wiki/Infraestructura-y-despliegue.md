# Infraestructura y despliegue

La VPS mantiene dos entornos aislados con Docker Compose. Nginx termina HTTPS
y enruta las solicitudes a los puertos locales de cada entorno. Jenkins
construye y entrega la versión correspondiente a la rama después de las
validaciones.

## Entornos

| Entorno | Rama | Dominio | Proyecto Compose | Puertos locales | Volumen PostgreSQL |
| --- | --- | --- | --- | --- | --- |
| Producción | `master` | [vialtros.tech](https://vialtros.tech) | `vialtros` | frontend `3000`, backend `8000`, DB `5432` | `vialtros_postgres_data` |
| Staging | `Develop` | [dev.vialtros.tech](https://dev.vialtros.tech) | `vialtros-staging` | frontend `3001`, backend `8001`, DB `5433` | `vialtros-staging_postgres_data` |

Jenkins está en [jenkins.vialtros.tech](https://jenkins.vialtros.tech) y conserva
su configuración en un volumen independiente. Nginx envía `/` al frontend y
`/api/` y `/ws/` al backend del dominio correspondiente. Los contenedores de
la aplicación se publican en loopback; PostgreSQL no debe exponerse
directamente a Internet.

## Flujo de entrega

```mermaid
flowchart LR
    Dev[Pull Request] --> GHA[GitHub Actions valida]
    GHA --> Merge[Merge aprobado a Develop o master]
    Merge --> Jenkins[Jenkins: build, pruebas e imágenes]
    Jenkins --> Branch{Rama}
    Branch -->|Develop| Staging[Staging]
    Branch -->|master| Prod[Producción]
```

- `Develop` actualiza staging, incluida su base aislada.
- `master` actualiza backend y frontend de producción; el pipeline conserva y no
  reinicia el volumen PostgreSQL productivo.
- Los Pull Requests se validan en GitHub Actions; no despliegan.

No ejecutes el workflow heredado `deploy-apache.yml` para esta VPS: la
infraestructura actual documentada usa Nginx, Compose y Jenkins. No cambies ni
elimines volúmenes como parte de una prueba de despliegue.

Los detalles operativos están en [docs/despliegue.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/despliegue.md), [docs/jenkins-pipeline.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/jenkins-pipeline.md) y [docs/jenkins-servidor-cloud.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/jenkins-servidor-cloud.md).

# CI/CD y calidad

GitHub Actions valida los cambios y Jenkins publica los entornos ligados a las
ramas de integración y producción. Una ejecución exitosa de CI no prueba por
sí sola que una pantalla, mapa o integración externa funcione en producción.

## GitHub Actions

El workflow `CI` se ejecuta en Pull Requests, pushes a las ramas y manualmente.
Sus trabajos revisan:

- Backend: imagen Docker, `manage.py check`, pruebas Django y smoke test HTTP.
- Frontend: dependencias con Node 22, pruebas Jest y build React.
- Compose: servicios PostgreSQL/backend/frontend, pruebas sobre PostgreSQL y
  respuestas HTTP.
- Calidad del cambio: errores de whitespace, enlaces locales del README y
  lint de Markdown modificado.

El análisis SonarCloud se ejecuta en un workflow separado y requiere
`SONAR_TOKEN` como secreto de GitHub Actions. Los tokens nunca van en el
repositorio.

## Jenkins

El `Jenkinsfile` registra rama y SHA, valida backend/frontend, corre pruebas,
construye imágenes identificadas por commit y despliega solo en las ramas de
entorno:

| Rama | Entorno | Despliegue |
| --- | --- | --- |
| `Develop` | Staging | `vialtros-staging`. |
| `master` | Producción | `vialtros`; actualiza backend/frontend y conserva PostgreSQL. |
| Pull Request | Ninguno | CI en GitHub Actions; no debe tocar la VPS. |

Las credenciales de despliegue y archivos de entorno se guardan en Jenkins,
fuera del código fuente.

## Investigar un check fallido

1. Abre el job fallido en **Actions** o la etapa fallida de Jenkins.
2. Identifica el primer paso que terminó con error y lee su log.
3. Reproduce el comando localmente cuando sea posible.
4. Corrige en la rama del cambio y publica un commit nuevo.
5. Espera el nuevo resultado antes de solicitar el merge.

Consulta [docs/ci-checks.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/ci-checks.md) y [docs/entrega-II-ci-cd.md](https://github.com/ORG-COMETA/Vialtros-V1/blob/Develop/docs/entrega-II-ci-cd.md) para las definiciones y evidencias de la entrega.

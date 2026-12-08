# SonarCloud

El workflow `.github/workflows/sonarqube.yml` analiza el backend Django, el frontend React y los workflows de GitHub Actions. `sonar-project.properties` contiene el nombre del proyecto; las claves de organización y proyecto se proporcionan mediante variables de GitHub Actions para que Vialtros-V1 no dependa de la configuración de otro repositorio.

## Configuración de Vialtros-V1

1. En SonarQube Cloud, importa `ORG-COMETA/Vialtros-V1` dentro de una organización vinculada a la organización de GitHub `ORG-COMETA`. Configura `Develop` como rama principal del análisis.
2. Copia la clave exacta de organización y la clave del proyecto desde la página de información del proyecto en SonarQube Cloud.
3. En GitHub, abre **Settings > Secrets and variables > Actions > Variables** y agrega:
   - `SONAR_ORGANIZATION`: la clave de la organización SonarQube Cloud.
   - `SONAR_PROJECT_KEY`: la clave del proyecto SonarQube Cloud.
4. En **Settings > Secrets and variables > Actions > Secrets**, agrega `SONAR_TOKEN` con un token que tenga permiso para ejecutar análisis en ese proyecto.
5. Ejecuta el workflow **SonarQube** desde **Actions** o actualiza la rama del Pull Request.

Las claves son valores específicos de SonarQube Cloud; no deben deducirse del nombre visible de GitHub. El workflow valida que las dos variables y el secreto estén presentes antes de iniciar el escáner. Si falta alguno, informa el nombre de la configuración pendiente sin mostrar el token.

GitHub no entrega secretos a los workflows de Pull Requests externos que vienen de forks. En esos PR el workflow conserva las validaciones de cobertura, pero omite el análisis SonarCloud con una notificación. No uses `pull_request_target` para exponer el token al código de un fork.

## Eventos y ramas

El workflow analiza Pull Requests de ramas del mismo repositorio, pushes a `Develop` y `master` que modifiquen `backend/**`, `frontend/src/**`, `.github/workflows/**` o `sonar-project.properties`, y permite ejecución manual. Espera el resultado del Quality Gate. La integración de SonarCloud con GitHub debe estar enlazada a `ORG-COMETA/Vialtros-V1` para que publique la decoración del análisis en el Pull Request.

## Alcance

El job construye una imagen del backend, ejecuta las pruebas Django con cobertura, instala las dependencias del frontend y ejecuta Jest con cobertura. Después normaliza los reportes y ejecuta el escáner SonarCloud. Se excluyen migraciones de Django, dependencias instaladas, builds, cobertura generada, archivos estáticos recolectados, bytecode, bundles minificados y lockfiles. La cobertura depende de que los reportes se generen y sus rutas coincidan con `sonar-project.properties`.

Consulta la documentación oficial de [configuración inicial del proyecto](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/administering-your-projects/setting-up-project), [solución de problemas de análisis](https://docs.sonarsource.com/sonarqube-cloud/appendices/troubleshooting) y [variables de GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#vars-context).

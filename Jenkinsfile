def workspaceMountSpec() {
    def mountSpec = sh(
        label: 'Locate Jenkins workspace volume',
        returnStdout: true,
        script: '''
            set -eu
            docker inspect "$HOSTNAME" --format '{{range .Mounts}}{{if eq .Destination "/var/jenkins_home"}}type={{.Type}},source={{if eq .Type "volume"}}{{.Name}}{{else}}{{.Source}}{{end}},target=/var/jenkins_home{{end}}{{end}}'
        '''.stripIndent()
    ).trim()

    if (!mountSpec.startsWith('type=')) {
        error('No se encontró el montaje de /var/jenkins_home del contenedor Jenkins.')
    }

    return mountSpec
}

def runWorkspaceContainer(String image, String directory, String command, List<String> envNames = []) {
    def mountSpec = workspaceMountSpec()
    def envArgs = envNames.collect { "-e ${it}" }.join(' ')
    def workspaceDirectory = "${env.WORKSPACE}/${directory}"

    withEnv([
        "RUNNER_IMAGE=${image}",
        "RUNNER_MOUNT=${mountSpec}",
        "RUNNER_WORKDIR=${workspaceDirectory}",
        "RUNNER_ENV_ARGS=${envArgs}",
        "RUNNER_COMMAND=${command}"
    ]) {
        sh(
            label: "Run ${image} in the Jenkins workspace",
            script: '''
                set -eu
                docker run --rm \
                    --user "$(id -u):$(id -g)" \
                    --mount "$RUNNER_MOUNT" \
                    --workdir "$RUNNER_WORKDIR" \
                    -e HOME=/tmp \
                    -e PIP_CACHE_DIR=/var/jenkins_home/.cache/pip \
                    -e npm_config_cache=/var/jenkins_home/.cache/npm \
                    $RUNNER_ENV_ARGS \
                    "$RUNNER_IMAGE" sh -ec "$RUNNER_COMMAND"
            '''.stripIndent()
        )
    }
}

pipeline {
    agent any

    parameters {
        booleanParam(
            name: 'SIMULATE_STAGING_SMOKE_FAILURE',
            defaultValue: false,
            description: 'Solo para validar rollback: fuerza un fallo de smoke check en Develop. No afecta master ni producción.'
        )
    }

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timestamps()
        timeout(time: 60, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    def sourceRevision = sh(
                        label: 'Identify source revision',
                        returnStdout: true,
                        script: 'git rev-parse HEAD'
                    ).trim()
                    if (!(sourceRevision ==~ /^[0-9a-f]{40}$/)) {
                        error("Checkout no devolvió un SHA Git válido: '${sourceRevision}'")
                    }
                    writeFile(file: '.jenkins-source-sha', text: "${sourceRevision}\n")
                    echo "Revisión: ${sourceRevision}"
                }
                sh 'docker version'
            }
        }

        stage('Build - Backend') {
            steps {
                withEnv(["DJANGO_SECRET_KEY=jenkins-${env.BUILD_TAG ?: env.BUILD_NUMBER}"]) {
                    runWorkspaceContainer(
                        'python:3.14-slim',
                        'backend',
                        '''
                            python -m pip install --require-hashes -r requirements.lock
                            python manage.py check
                        '''.stripIndent(),
                        ['DJANGO_SECRET_KEY']
                    )
                }
            }
        }

        stage('Build - Frontend') {
            steps {
                script {
                    def isStaging = env.BRANCH_NAME == 'Develop'
                    def isProduction = env.BRANCH_NAME == 'master'
                    def apiUrl = isStaging
                        ? 'https://dev.vialtros.tech/api'
                        : isProduction
                            ? (env.REACT_APP_API_URL ?: 'http://localhost:8000/api')
                            : 'http://localhost:8000/api'
                    def wsUrl = isStaging
                        ? 'wss://dev.vialtros.tech/ws'
                        : isProduction
                            ? (env.REACT_APP_WS_URL ?: 'ws://localhost:8000/ws')
                            : 'ws://localhost:8000/ws'

                    if (isProduction && (!apiUrl.startsWith('https://') || !wsUrl.startsWith('wss://'))) {
                        error('Configura REACT_APP_API_URL=https://... y REACT_APP_WS_URL=wss://... en Jenkins antes de construir master.')
                    }

                    withEnv([
                        'CI=false',
                        "REACT_APP_API_URL=${apiUrl}",
                        "REACT_APP_WS_URL=${wsUrl}",
                        "REACT_APP_GOOGLE_MAPS_API_KEY=${env.REACT_APP_GOOGLE_MAPS_API_KEY ?: ''}",
                        "REACT_APP_GOOGLE_MAPS_MAP_ID=${env.REACT_APP_GOOGLE_MAPS_MAP_ID ?: ''}",
                        "REACT_APP_GOOGLE_ROUTES_API_KEY=${env.REACT_APP_GOOGLE_ROUTES_API_KEY ?: ''}",
                        "REACT_APP_MAPBOX_TOKEN=${env.REACT_APP_MAPBOX_TOKEN ?: ''}"
                    ]) {
                        runWorkspaceContainer(
                            'node:22-bookworm',
                            'frontend',
                            '''
                                npm ci --ignore-scripts
                                npm run build
                            '''.stripIndent(),
                            [
                                'CI',
                                'REACT_APP_API_URL',
                                'REACT_APP_WS_URL',
                                'REACT_APP_GOOGLE_MAPS_API_KEY',
                                'REACT_APP_GOOGLE_MAPS_MAP_ID',
                                'REACT_APP_GOOGLE_ROUTES_API_KEY',
                                'REACT_APP_MAPBOX_TOKEN'
                            ]
                        )
                    }
                }
            }
        }

        stage('Test - Backend') {
            steps {
                script {
                    sh 'rm -rf backend/test-reports && mkdir -p backend/test-reports && chmod 0775 backend/test-reports'
                    withEnv([
                        "DJANGO_SECRET_KEY=jenkins-${env.BUILD_TAG ?: env.BUILD_NUMBER}",
                        "JENKINS_JUNIT_DIR=${env.WORKSPACE}/backend/test-reports",
                        'PYTHONUSERBASE=/tmp/python-user'
                    ]) {
                        runWorkspaceContainer(
                            'python:3.14-slim',
                            'backend',
                            '''
                                set -eu
                                python -m pip install --require-hashes -r requirements.lock
                                python -m pip install --user unittest-xml-reporting==4.0.0

                                cat > /tmp/ci_settings.py <<"PY"
from core.settings import *
import os

TEST_RUNNER = "xmlrunner.extra.djangotestrunner.XMLTestRunner"
TEST_OUTPUT_DIR = os.environ["JENKINS_JUNIT_DIR"]
TEST_OUTPUT_FILE_NAME = "junit.xml"
PY

                                PYTHONPATH="/tmp:${PYTHONPATH:-}" \
                                    python manage.py test \
                                    --settings=ci_settings \
                                    --noinput \
                                    --verbosity=2
                            '''.stripIndent(),
                            ['DJANGO_SECRET_KEY', 'JENKINS_JUNIT_DIR', 'PYTHONUSERBASE']
                        )
                    }
                }
            }

            post {
                always {
                    script {
                        def report = 'backend/test-reports/junit.xml'
                        if (fileExists(report)) {
                            junit testResults: report, allowEmptyResults: false
                            archiveArtifacts artifacts: report, fingerprint: true
                        } else if (currentBuild.currentResult == 'SUCCESS') {
                            error('Las pruebas finalizaron sin generar el reporte JUnit esperado.')
                        } else {
                            echo 'No se publicó JUnit porque las pruebas fallaron antes de generar el reporte.'
                        }
                    }
                }
            }
        }

        stage('Test - Frontend') {
            steps {
                withEnv(['CI=true']) {
                    runWorkspaceContainer(
                        'node:22-bookworm',
                        'frontend',
                        'npm test -- --watchAll=false --passWithNoTests',
                        ['CI']
                    )
                }
            }
        }

        stage('Docker Build') {
            steps {
                script {
                    def sourceRevision = readFile('.jenkins-source-sha').trim()
                    if (!(sourceRevision ==~ /^[0-9a-f]{40}$/)) {
                        error("Checkout no proporcionó un SHA Git válido para etiquetar las imágenes: '${sourceRevision}'")
                    }

                    def imageTag = "sha-${sourceRevision.take(12)}"
                    def backendImage = "vialtros-backend:${imageTag}"
                    def frontendImage = "vialtros-frontend:${imageTag}"
                    writeFile(file: '.jenkins-backend-image', text: "${backendImage}\n")
                    writeFile(file: '.jenkins-frontend-image', text: "${frontendImage}\n")

                    withEnv([
                        "BACKEND_IMAGE=${backendImage}",
                        "FRONTEND_IMAGE=${frontendImage}",
                        "IMAGE_REVISION=${sourceRevision}"
                    ]) {
                        sh(
                            label: 'Build immutable application images',
                            script: '''
                                set -eu
                                docker build \
                                    --label "org.opencontainers.image.revision=$IMAGE_REVISION" \
                                    --label "org.opencontainers.image.source=https://github.com/ORG-COMETA/Vialtros-V1" \
                                    --tag "$BACKEND_IMAGE" ./backend
                                docker build \
                                    --file frontend/Dockerfile.runtime \
                                    --label "org.opencontainers.image.revision=$IMAGE_REVISION" \
                                    --label "org.opencontainers.image.source=https://github.com/ORG-COMETA/Vialtros-V1" \
                                    --tag "$FRONTEND_IMAGE" ./frontend
                            '''.stripIndent()
                        )
                    }

                    echo "Imágenes listas: ${backendImage} y ${frontendImage}"
                }
            }
        }

        stage('Delivery - Staging') {
            when {
                beforeAgent true
                branch 'Develop'
            }
            steps {
                script {
                    def sourceRevision = readFile('.jenkins-source-sha').trim()
                    def backendImage = readFile('.jenkins-backend-image').trim()
                    def frontendImage = readFile('.jenkins-frontend-image').trim()

                    withCredentials([
                        file(credentialsId: 'vialtros-staging-env', variable: 'STAGING_ENV_FILE')
                    ]) {
                        withEnv([
                            "BACKEND_IMAGE=${backendImage}",
                            "FRONTEND_IMAGE=${frontendImage}",
                            "SIMULATE_STAGING_SMOKE_FAILURE=${params.SIMULATE_STAGING_SMOKE_FAILURE ? 'true' : 'false'}"
                        ]) {
                            sh(
                                label: 'Deploy tested images to staging with Compose',
                                script: '''
                                    set -eu

                                    previous_backend_image="$(docker inspect --format '{{.Config.Image}}' vialtros-staging-backend 2>/dev/null || true)"
                                    previous_frontend_image="$(docker inspect --format '{{.Config.Image}}' vialtros-staging-frontend 2>/dev/null || true)"

                                    if [ "${SIMULATE_STAGING_SMOKE_FAILURE:-false}" = true ]; then
                                        if [ -z "$previous_backend_image" ] || [ -z "$previous_frontend_image" ] \
                                            || ! docker image inspect "$previous_backend_image" >/dev/null 2>&1 \
                                            || ! docker image inspect "$previous_frontend_image" >/dev/null 2>&1; then
                                            echo 'Prueba de rollback abortada antes del despliegue: no hay imágenes anteriores de staging disponibles.' >&2
                                            exit 1
                                        fi
                                        echo 'Simulación de fallo de smoke check activada solo para staging.'
                                    fi

                                    restore_previous_images() {
                                        if [ -n "$previous_backend_image" ] && [ -n "$previous_frontend_image" ] \
                                            && docker image inspect "$previous_backend_image" >/dev/null 2>&1 \
                                            && docker image inspect "$previous_frontend_image" >/dev/null 2>&1; then
                                            echo 'Restaurando las imágenes anteriores de staging.'
                                            BACKEND_IMAGE="$previous_backend_image" FRONTEND_IMAGE="$previous_frontend_image" \
                                                docker compose \
                                                    --project-name vialtros-staging \
                                                    --file docker-compose.yml \
                                                    --env-file "$STAGING_ENV_FILE" \
                                                    up --detach --no-deps --wait --wait-timeout 300 backend frontend
                                            echo 'Restauración de las imágenes anteriores de staging completada; Compose las marcó saludables.'
                                            docker compose \
                                                --project-name vialtros-staging \
                                                --file docker-compose.yml \
                                                --env-file "$STAGING_ENV_FILE" \
                                                ps backend frontend
                                        else
                                            echo 'No hay dos imágenes anteriores disponibles; se requiere revisar staging manualmente.'
                                        fi
                                    }

                                    docker compose \
                                        --project-name vialtros-staging \
                                        --file docker-compose.yml \
                                        --env-file "$STAGING_ENV_FILE" \
                                        config --quiet

                                    if ! docker compose \
                                        --project-name vialtros-staging \
                                        --file docker-compose.yml \
                                        --env-file "$STAGING_ENV_FILE" \
                                        up --detach --remove-orphans --wait --wait-timeout 300 \
                                        db backend frontend; then
                                        restore_previous_images || true
                                        exit 1
                                    fi

                                    docker volume inspect vialtros-staging_postgres_data >/dev/null
                                    docker network inspect vialtros-staging_vialtros-network >/dev/null
                                    test "$(docker inspect --format '{{.State.Health.Status}}' vialtros-staging-postgres)" = healthy

                                    docker compose \
                                        --project-name vialtros-staging \
                                        --file docker-compose.yml \
                                        --env-file "$STAGING_ENV_FILE" \
                                        ps db backend frontend

                                    if ! docker run --rm -i --network host \
                                        -e SMOKE_FRONTEND_URL=https://dev.vialtros.tech/ \
                                        -e SMOKE_API_URL=https://dev.vialtros.tech/api/ \
                                        -e SIMULATE_STAGING_SMOKE_FAILURE="$SIMULATE_STAGING_SMOKE_FAILURE" \
                                        python:3.14-slim python - <<'PY'
import os
import time
import urllib.error
import urllib.request

checks = [
    (
        "frontend staging",
        os.environ["SMOKE_FRONTEND_URL"],
        {599} if os.environ.get("SIMULATE_STAGING_SMOKE_FAILURE") == "true" else {200},
    ),
    ("API staging", os.environ["SMOKE_API_URL"], {200, 401, 403}),
]
for name, url, expected in checks:
    for attempt in range(1, 4):
        try:
            with urllib.request.urlopen(url, timeout=15) as response:
                status = response.status
        except urllib.error.HTTPError as response:
            status = response.code
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            if attempt == 3:
                raise SystemExit(f"{name} no respondió tras 3 intentos: {error}") from error
            print(f"{name}: intento {attempt}/3 sin respuesta; se reintentará")
            time.sleep(5)
            continue

        print(f"{name}: HTTP {status}")
        if status in expected:
            break
        if status >= 500 and attempt < 3:
            print(f"{name}: intento {attempt}/3 devolvió HTTP {status}; se reintentará")
            time.sleep(5)
            continue
        raise SystemExit(f"{name} devolvió HTTP {status}; se esperaba {sorted(expected)}")
PY
                                    then
                                        restore_previous_images || true
                                        exit 1
                                    fi
                                '''.stripIndent()
                            )
                        }
                    }

                    echo "Desplegado ${sourceRevision} en staging."
                }
            }
        }

        stage('Delivery - Production') {
            when {
                beforeAgent true
                branch 'master'
            }
            steps {
                script {
                    def sourceRevision = readFile('.jenkins-source-sha').trim()
                    def backendImage = readFile('.jenkins-backend-image').trim()
                    def frontendImage = readFile('.jenkins-frontend-image').trim()

                    withCredentials([
                        file(credentialsId: 'vialtros-production-env', variable: 'PROD_ENV_FILE')
                    ]) {
                        withEnv([
                            "BACKEND_IMAGE=${backendImage}",
                            "FRONTEND_IMAGE=${frontendImage}"
                        ]) {
                            sh(
                                label: 'Deploy tested images with Compose',
                                script: '''
                                    set -eu

                                    previous_backend_image="$(docker inspect --format '{{.Config.Image}}' vialtros-backend 2>/dev/null || true)"
                                    previous_frontend_image="$(docker inspect --format '{{.Config.Image}}' vialtros-frontend 2>/dev/null || true)"

                                    restore_previous_images() {
                                        if [ -n "$previous_backend_image" ] && [ -n "$previous_frontend_image" ] \
                                            && docker image inspect "$previous_backend_image" >/dev/null 2>&1 \
                                            && docker image inspect "$previous_frontend_image" >/dev/null 2>&1; then
                                            echo 'Restaurando las imágenes anteriores de producción.'
                                            BACKEND_IMAGE="$previous_backend_image" FRONTEND_IMAGE="$previous_frontend_image" \
                                                docker compose \
                                                    --project-name vialtros \
                                                    --file docker-compose.yml \
                                                    --env-file "$PROD_ENV_FILE" \
                                                    up --detach --no-deps --wait --wait-timeout 300 backend frontend
                                        else
                                            echo 'No hay dos imágenes anteriores disponibles; se requiere revisar producción manualmente.'
                                        fi
                                    }

                                    docker volume inspect vialtros_postgres_data >/dev/null
                                    docker network inspect vialtros_vialtros-network >/dev/null
                                    test "$(docker inspect --format '{{.State.Health.Status}}' vialtros-postgres)" = healthy

                                    docker compose \
                                        --project-name vialtros \
                                        --file docker-compose.yml \
                                        --env-file "$PROD_ENV_FILE" \
                                        config --quiet

                                    if ! docker compose \
                                        --project-name vialtros \
                                        --file docker-compose.yml \
                                        --env-file "$PROD_ENV_FILE" \
                                        up --detach --no-deps --wait --wait-timeout 300 backend frontend; then
                                        restore_previous_images || true
                                        exit 1
                                    fi

                                    docker compose \
                                        --project-name vialtros \
                                        --file docker-compose.yml \
                                        --env-file "$PROD_ENV_FILE" \
                                        ps backend frontend

                                    if ! docker run --rm -i --network host \
                                        -e SMOKE_FRONTEND_URL=https://vialtros.tech/ \
                                        -e SMOKE_API_URL=https://vialtros.tech/api/ \
                                        python:3.14-slim python - <<'PY'
import os
import time
import urllib.error
import urllib.request

checks = [
    ("frontend producción", os.environ["SMOKE_FRONTEND_URL"], {200}),
    ("API producción", os.environ["SMOKE_API_URL"], {200, 401, 403}),
]
for name, url, expected in checks:
    for attempt in range(1, 4):
        try:
            with urllib.request.urlopen(url, timeout=15) as response:
                status = response.status
        except urllib.error.HTTPError as response:
            status = response.code
        except (urllib.error.URLError, TimeoutError, OSError) as error:
            if attempt == 3:
                raise SystemExit(f"{name} no respondió tras 3 intentos: {error}") from error
            print(f"{name}: intento {attempt}/3 sin respuesta; se reintentará")
            time.sleep(5)
            continue

        print(f"{name}: HTTP {status}")
        if status in expected:
            break
        if status >= 500 and attempt < 3:
            print(f"{name}: intento {attempt}/3 devolvió HTTP {status}; se reintentará")
            time.sleep(5)
            continue
        raise SystemExit(f"{name} devolvió HTTP {status}; se esperaba {sorted(expected)}")
PY
                                    then
                                        restore_previous_images || true
                                        exit 1
                                    fi
                                '''.stripIndent()
                            )
                        }
                    }

                    echo "Desplegado ${sourceRevision} en producción."
                }
            }
        }
    }

    post {
        always {
            script {
                if (env.BRANCH_NAME != 'master' && env.BRANCH_NAME != 'Develop') {
                    ['.jenkins-backend-image', '.jenkins-frontend-image'].each { imageFile ->
                        if (fileExists(imageFile)) {
                            def image = readFile(imageFile).trim()
                            if (image) {
                                withEnv(["IMAGE_TO_REMOVE=${image}"]) {
                                    sh 'docker image rm "$IMAGE_TO_REMOVE" >/dev/null 2>&1 || true'
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

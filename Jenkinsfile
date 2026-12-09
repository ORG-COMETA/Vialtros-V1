def imageNamesForBuild(sourceRevisionValue, buildNumber, buildTagValue, registryValue, namespaceValue) {
    def sourceRevision = sourceRevisionValue ?: buildNumber ?: 'local'
    def revisionTag = sourceRevision
        .replaceAll('[^A-Za-z0-9_.-]', '-')
        .take(12)
    def buildTag = (buildTagValue ?: buildNumber ?: 'local')
        .replaceAll('[^A-Za-z0-9_.-]', '-')
        .take(32)
    def imageTag = "${revisionTag}-${buildTag}"
    def registry = (registryValue ?: '').trim().replaceAll('/+$', '')
    def namespace = (namespaceValue ?: '').trim().replaceAll('/+$', '')
    def imagePrefix = [registry, namespace].findAll { it }.join('/')
    def qualifiedPrefix = imagePrefix ? "${imagePrefix}/" : ''

    return [
        backend: "${qualifiedPrefix}vialtros-backend:${imageTag}",
        frontend: "${qualifiedPrefix}vialtros-frontend:${imageTag}"
    ]
}

pipeline {
    agent any

    options {
        // El checkout se declara como una etapa explícita más abajo.
        skipDefaultCheckout()
    }

    stages {
        stage('Checkout') {
            steps {
                // Usa el repositorio y la revisión configurados en el job.
                checkout scm
            }
        }

        stage('Build') {
            steps {
                script {
                    def images = imageNamesForBuild(
                        env.GIT_COMMIT,
                        env.BUILD_NUMBER,
                        env.BUILD_TAG,
                        env.DOCKER_REGISTRY,
                        env.DOCKER_IMAGE_NAMESPACE
                    )
                    def backendImage = images.backend
                    def frontendImage = images.frontend

                    def buildImages = {
                        withEnv([
                            "BACKEND_IMAGE=${backendImage}",
                            "FRONTEND_IMAGE=${frontendImage}"
                        ]) {
                            sh(
                                label: 'Build backend',
                                script: 'docker build --tag "$BACKEND_IMAGE" ./backend'
                            )
                            sh(
                                label: 'Build frontend',
                                script: 'docker build --tag "$FRONTEND_IMAGE" ./frontend'
                            )
                        }
                    }

                    def credentialsId = (env.DOCKER_CREDENTIALS_ID ?: '').trim()
                    def registry = (env.DOCKER_REGISTRY ?: '').trim()
                    if (credentialsId && registry) {
                        withCredentials([
                            usernamePassword(
                                credentialsId: credentialsId,
                                usernameVariable: 'DOCKER_USERNAME',
                                passwordVariable: 'DOCKER_PASSWORD'
                            )
                        ]) {
                            try {
                                sh(
                                    label: 'Authenticate Docker registry',
                                    script: '''
                                        set +x
                                        printf '%s' "$DOCKER_PASSWORD" | \
                                            docker login "$DOCKER_REGISTRY" \
                                            --username "$DOCKER_USERNAME" \
                                            --password-stdin
                                    '''.stripIndent()
                                )
                                buildImages()
                            } finally {
                                sh(
                                    label: 'Logout from Docker registry',
                                    script: 'docker logout "$DOCKER_REGISTRY" >/dev/null 2>&1 || true'
                                )
                            }
                        }
                    } else if (credentialsId || registry) {
                        error(
                            'Configura DOCKER_CREDENTIALS_ID y DOCKER_REGISTRY juntos ' +
                            'para autenticar el registro Docker.'
                        )
                    } else {
                        buildImages()
                    }
                }
            }
        }

        stage('Test - Backend') {
            steps {
                script {
                    def backendImage = imageNamesForBuild(
                        env.GIT_COMMIT,
                        env.BUILD_NUMBER,
                        env.BUILD_TAG,
                        env.DOCKER_REGISTRY,
                        env.DOCKER_IMAGE_NAMESPACE
                    ).backend

                    withEnv([
                        "BACKEND_IMAGE=${backendImage}",
                        "TEST_CONTAINER=vialtros-backend-test-${env.BUILD_NUMBER}"
                    ]) {
                        sh '''
                            set -eu

                            rm -rf backend/test-reports
                            mkdir -p backend/test-reports
                            docker rm --force "$TEST_CONTAINER" >/dev/null 2>&1 || true

                            docker create --name "$TEST_CONTAINER" \
                                -e DJANGO_SECRET_KEY="jenkins-${BUILD_TAG:-build-${BUILD_NUMBER}}" \
                                -e HOME=/tmp \
                                --entrypoint sh "$BACKEND_IMAGE" \
                                -c '
                                    set -eu
                                    umask 022
                                    mkdir -p /tmp/test-reports
                                    test -w /tmp/test-reports
                                    python -m pip install --no-cache-dir --user unittest-xml-reporting==4.0.0

                                    cat > /tmp/ci_settings.py <<"PY"
from core.settings import *

TEST_RUNNER = "xmlrunner.extra.djangotestrunner.XMLTestRunner"
TEST_OUTPUT_DIR = "/tmp/test-reports"
TEST_OUTPUT_FILE_NAME = "junit.xml"
PY

                                    PYTHONPATH="/tmp:${PYTHONPATH:-}" \
                                        python manage.py test \
                                        --settings=ci_settings \
                                        --noinput \
                                        --verbosity=2
                                '

                            test_status=0
                            docker start --attach "$TEST_CONTAINER" || test_status=$?
                            docker cp "$TEST_CONTAINER:/tmp/test-reports/junit.xml" \
                                backend/test-reports/junit.xml >/dev/null 2>&1 || true
                            docker rm "$TEST_CONTAINER" >/dev/null 2>&1 || true
                            exit "$test_status"
                        '''
                    }
                }
            }

            post {
                always {
                    sh 'chmod 0755 backend/test-reports >/dev/null 2>&1 || true'
                    script {
                        def report = 'backend/test-reports/junit.xml'
                        if (fileExists(report)) {
                            junit testResults: report, allowEmptyResults: false
                            archiveArtifacts artifacts: report, fingerprint: true
                        } else if (currentBuild.currentResult == 'SUCCESS') {
                            error('Las pruebas terminaron sin generar el reporte JUnit esperado.')
                        } else {
                            echo 'No se publicó el reporte JUnit porque el comando de pruebas falló antes de generarlo.'
                        }
                    }
                }
            }
        }
    }

    post {
        always {
            script {
                def images = imageNamesForBuild(
                    env.GIT_COMMIT,
                    env.BUILD_NUMBER,
                    env.BUILD_TAG,
                    env.DOCKER_REGISTRY,
                    env.DOCKER_IMAGE_NAMESPACE
                )
                withEnv([
                    "BACKEND_IMAGE=${images.backend}",
                    "FRONTEND_IMAGE=${images.frontend}"
                ]) {
                    sh '''
                        for image in "$BACKEND_IMAGE" "$FRONTEND_IMAGE"; do
                            docker image rm "$image" >/dev/null 2>&1 || true
                        done
                    '''
                }
            }
        }
    }
}

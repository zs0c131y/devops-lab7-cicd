// DevOps Lab 7: Jenkins declarative pipeline
// Checkout -> Install -> Lint -> Unit Test -> Build -> Docker Image ->
// Deploy to Staging -> Smoke Test Staging -> Approval -> Deploy to Production
// (with automatic rollback) -> Smoke Test Production

pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 20, unit: 'MINUTES')
    }

    parameters {
        booleanParam(
            name: 'REQUIRE_APPROVAL',
            defaultValue: false,
            description: 'Pause for a manual approval before deploying to production'
        )
    }

    triggers {
        // GitHub cannot reach a Jenkins on localhost with a webhook, so poll
        // the repository every two minutes instead.
        pollSCM('H/2 * * * *')
    }

    environment {
        APP_NAME     = 'lab7-cicd'
        IMAGE        = 'lab7-cicd'
        DOCKER_NET   = 'lab7-net'
        STAGING_PORT = '3001'
        PROD_PORT    = '3000'
        PIPELINE     = 'jenkins'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    env.GIT_SHORT  = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.APP_VERSION = sh(script: "node -p \"require('./package.json').version\"", returnStdout: true).trim()
                    env.BUILD_TIME = sh(script: 'date -u +%Y-%m-%dT%H:%M:%SZ', returnStdout: true).trim()
                    env.IMAGE_TAG  = "${env.APP_VERSION}-${env.BUILD_NUMBER}-${env.GIT_SHORT}"
                }
                echo "Building ${APP_NAME} ${APP_VERSION} at commit ${GIT_SHORT} as image tag ${IMAGE_TAG}"
                sh 'node --version && npm --version && docker --version'
            }
        }

        stage('Install') {
            steps {
                sh 'npm ci --no-audit --no-fund'
            }
        }

        stage('Lint') {
            steps {
                sh 'npm run lint'
            }
        }

        stage('Unit Test') {
            steps {
                sh 'npm run test:ci'
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'reports/junit.xml'
                }
            }
        }

        stage('Build') {
            steps {
                sh 'GIT_COMMIT=$GIT_SHORT DEPLOY_ENV=static npm run build'
                archiveArtifacts artifacts: 'dist/**', fingerprint: true
            }
        }

        stage('Docker Image') {
            steps {
                sh '''
                    docker build \
                      --build-arg APP_VERSION=$APP_VERSION \
                      --build-arg GIT_COMMIT=$GIT_SHORT \
                      --build-arg BUILD_NUMBER=$BUILD_NUMBER \
                      --build-arg PIPELINE=$PIPELINE \
                      --build-arg BUILD_TIME=$BUILD_TIME \
                      -t $IMAGE:$IMAGE_TAG \
                      -t $IMAGE:latest \
                      .
                    docker image ls $IMAGE --format "table {{.Repository}}\\t{{.Tag}}\\t{{.ID}}\\t{{.Size}}" | head -n 5
                '''
            }
        }

        stage('Deploy to Staging') {
            steps {
                sh '''
                    docker network inspect $DOCKER_NET >/dev/null 2>&1 || docker network create $DOCKER_NET
                    docker rm -f lab7-staging >/dev/null 2>&1 || true
                    docker run -d --name lab7-staging \
                      --network $DOCKER_NET \
                      -p $STAGING_PORT:3000 \
                      -e DEPLOY_ENV=staging \
                      --restart unless-stopped \
                      $IMAGE:$IMAGE_TAG
                    echo "Staging is running image $IMAGE:$IMAGE_TAG on http://localhost:$STAGING_PORT"
                '''
            }
        }

        stage('Smoke Test Staging') {
            steps {
                sh 'node scripts/smoke-test.js http://lab7-staging:3000 $GIT_SHORT'
            }
        }

        stage('Approval') {
            when {
                expression { return params.REQUIRE_APPROVAL }
            }
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    input message: "Deploy ${IMAGE}:${IMAGE_TAG} to production?", ok: 'Deploy'
                }
            }
        }

        stage('Deploy to Production') {
            when {
                // Only commits on main reach production.
                expression { return (env.GIT_BRANCH ?: 'main').endsWith('main') }
            }
            steps {
                sh '''
                    # Remember what production runs now so a failed release can roll back.
                    PREVIOUS=$(docker inspect --format '{{.Config.Image}}' lab7-production 2>/dev/null || true)
                    echo "$PREVIOUS" > previous-image.txt
                    echo "Previous production image: ${PREVIOUS:-none}"

                    docker rm -f lab7-production >/dev/null 2>&1 || true
                    docker run -d --name lab7-production \
                      --network $DOCKER_NET \
                      -p $PROD_PORT:3000 \
                      -e DEPLOY_ENV=production \
                      --restart unless-stopped \
                      $IMAGE:$IMAGE_TAG
                    docker tag $IMAGE:$IMAGE_TAG $IMAGE:production
                    echo "Production is running image $IMAGE:$IMAGE_TAG on http://localhost:$PROD_PORT"
                '''
            }
        }

        stage('Smoke Test Production') {
            when {
                expression { return (env.GIT_BRANCH ?: 'main').endsWith('main') }
            }
            steps {
                script {
                    try {
                        sh 'node scripts/smoke-test.js http://lab7-production:3000 $GIT_SHORT'
                    } catch (err) {
                        def previous = readFile('previous-image.txt').trim()
                        if (previous) {
                            echo "Smoke test failed, rolling production back to ${previous}"
                            sh """
                                docker rm -f lab7-production || true
                                docker run -d --name lab7-production --network ${DOCKER_NET} \
                                  -p ${PROD_PORT}:3000 -e DEPLOY_ENV=production \
                                  --restart unless-stopped ${previous}
                            """
                        }
                        throw err
                    }
                }
            }
        }
    }

    post {
        success {
            echo "Pipeline succeeded: ${IMAGE}:${IMAGE_TAG} is live in staging (port ${STAGING_PORT}) and production (port ${PROD_PORT})"
        }
        failure {
            echo 'Pipeline failed. Check the stage logs above.'
        }
        always {
            // Keep the five most recent image tags and remove older ones.
            sh '''
                docker image ls $IMAGE --format "{{.Tag}}" \
                  | grep -E '^[0-9]+\\.[0-9]+\\.[0-9]+-[0-9]+-' \
                  | sort -t- -k2 -n -r | tail -n +6 \
                  | xargs -r -I{} docker rmi $IMAGE:{} || true
            '''
        }
    }
}

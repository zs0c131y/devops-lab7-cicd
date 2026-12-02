# Jenkins controller for Lab 7, configured entirely as code.
# Adds Node.js 24 (for npm build/test stages) and the Docker CLI (for the
# image build and deploy stages, using the host Docker engine via its socket).

FROM node:24-bookworm-slim AS node
FROM docker:cli AS dockercli

FROM jenkins/jenkins:lts-jdk21

USER root

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -s /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker

USER jenkins

# Skip the interactive setup wizard; Configuration as Code sets up security.
ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false" \
    CASC_JENKINS_CONFIG=/var/jenkins_home/casc/jenkins.yaml

COPY --chown=jenkins:jenkins plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

COPY --chown=jenkins:jenkins casc/ /var/jenkins_home/casc/

# DevOps Lab 7: CI/CD pipelines with Jenkins and GitHub Actions

A small Node.js task service (`lab7-cicd`) is built, tested, packaged as a Docker image and deployed automatically by two pipelines that implement the same stages:

| Stage | Jenkins (`Jenkinsfile`) | GitHub Actions (`.github/workflows/cicd.yml`) |
| --- | --- | --- |
| Source | Polls GitHub every 2 minutes | Runs on push, pull request or manual dispatch |
| Install | `npm ci` | `npm ci` with npm cache |
| Lint | ESLint | ESLint |
| Test | `node:test` with a JUnit report published in Jenkins | `node:test` with the JUnit report uploaded as an artifact |
| Build | Static bundle in `dist/`, archived with fingerprint | Static bundle in `dist/`, uploaded as an artifact |
| Package | Docker image `lab7-cicd:<version>-<build>-<commit>` | Docker image pushed to GitHub Container Registry |
| Deploy staging | Container `lab7-staging` on port 3001, then smoke test | Container from the GHCR image, then smoke test |
| Deploy production | Container `lab7-production` on port 3000 (optional approval, automatic rollback) | GitHub Pages, verified by commit |

`.gitlab-ci.yml` is the same pipeline written for GitLab CI/CD, for use when the repository is pushed to GitLab.

## Application

| Endpoint | Purpose |
| --- | --- |
| `GET /` | Task board web page that shows the deployed build |
| `GET /health` | Health check used by Docker and the smoke tests |
| `GET /api/version` | Version, commit, build number, pipeline and environment |
| `GET/POST /api/tasks`, `GET/PATCH/DELETE /api/tasks/:id` | In-memory task API |

Run it locally:

```powershell
npm ci
npm run lint
npm test
npm run build
npm start
```

## GitHub Actions

Every push to `main` runs four jobs: **Build and test**, then **Docker image**, then **Deploy to staging**, then **Deploy to production (GitHub Pages)**. Pull requests stop after the image build and push nothing. The workflow uses only the built-in `GITHUB_TOKEN`, so no secrets need to be configured. GitHub Pages must be set to deploy from GitHub Actions (Settings > Pages > Source).

## Jenkins

Jenkins runs in Docker and is configured as code, so no setup wizard is needed. `jenkins/casc/jenkins.yaml` creates the admin user and the `lab7-cicd` pipeline job that reads the `Jenkinsfile` from GitHub.

```powershell
cd jenkins
Copy-Item .env.example .env   # then set a password and your repository URL
docker compose up -d --build
```

Open http://localhost:8080, sign in as `admin`, and run **Lab 7 CI/CD Pipeline** (or push a commit and wait for the poll). After a successful run:

- Staging: http://localhost:3001
- Production: http://localhost:3000

Use **Build with Parameters** and tick `REQUIRE_APPROVAL` to pause for a manual approval before production. When the production smoke test fails, the pipeline restores the previous production image.

Stop everything with:

```powershell
docker compose down
docker rm -f lab7-staging lab7-production
```

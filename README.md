# Heatmap Simulator

Browser-based heatmap simulator built with TypeScript and a lightweight Node toolchain.  
The app uses a backend simulation API with an SSE live stream, plus static frontend delivery through NGINX.

## Stack

- TypeScript (`tsc`)
- TSX runtime for build/dev scripts
- pnpm for dependency management
- NGINX for static serving
- Kubernetes manifests for cluster deployment

## Quick start

```bash
pnpm install
pnpm build
pnpm api:dev
pnpm dev
```

Frontend dev server: `http://localhost:5173`  
Backend API server: `http://localhost:8787`

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm build` | Compile TypeScript and prepare `dist/` |
| `pnpm dev` | Build and serve `dist/` locally |
| `pnpm api:dev` | Run backend simulation API with SSE |
| `pnpm start` | Serve existing `dist/` |
| `pnpm typecheck` | Run TypeScript checks without emitting files |

## Backend API

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Health status |
| `/api/config` | GET | Current simulation config |
| `/api/config` | POST | Update simulation config |
| `/api/reset` | POST | Reset heatmap state |
| `/api/stream` | GET (SSE) | Live heatmap frame stream |

## Deploying with NGINX (host-level)

1. Run `pnpm build`.
2. Copy `dist/` to your web root (example: `/var/www/heatmap`).
3. Use `nginx/host-heatmap.conf` as a server block.
4. Reload NGINX.

## Deploying to Kubernetes

1. Build and push container images from `Dockerfile` and `Dockerfile.api`.
2. Update image values in `k8s/deployment.yaml` and `k8s/api-deployment.yaml`.
3. Apply manifests:

```bash
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/api-deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/api-service.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/poddisruptionbudget.yaml
kubectl apply -f k8s/hpa.yaml
kubectl apply -f k8s/networkpolicy.yaml
kubectl apply -f k8s/api-networkpolicy.yaml
```

### Production hardening defaults included

- Non-root NGINX container on port `8080`
- Non-root API container on port `8787`
- Read-only root filesystem and dropped Linux capabilities
- Runtime seccomp profile (`RuntimeDefault`)
- CPU/memory requests and limits
- Readiness/liveness probes tuned for static serving
- PodDisruptionBudget and HorizontalPodAutoscaler
- Default network policy with controlled ingress/egress
- Security headers in NGINX configs

## CI/CD and versioning

Workflows:

- `CI` (`.github/workflows/ci.yml`): install, typecheck, build
- `Release Please` (`.github/workflows/release-please.yml`): semantic version release PRs/tags
- `CD (Release)` (`.github/workflows/cd-release.yml`): release image publish (web + API) and optional cluster deploy

Conventional Commit rules used for semantic versioning:

- `feat:` -> minor
- `fix:` -> patch
- `feat!:` or `BREAKING CHANGE:` -> major

Optional secret for release deployment:

- `KUBE_CONFIG_DATA` (base64-encoded kubeconfig)

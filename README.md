# Heatmap Simulator

Browser-based heatmap simulator built with TypeScript and a lightweight Node toolchain.  
The app is packaged as static assets for NGINX and includes Kubernetes deployment manifests.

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
pnpm dev
```

Development server default: `http://localhost:5173`

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm build` | Compile TypeScript and prepare `dist/` |
| `pnpm dev` | Build and serve `dist/` locally |
| `pnpm start` | Serve existing `dist/` |
| `pnpm typecheck` | Run TypeScript checks without emitting files |

## Deploying with NGINX (host-level)

1. Run `pnpm build`.
2. Copy `dist/` to your web root (example: `/var/www/heatmap`).
3. Use `nginx/host-heatmap.conf` as a server block.
4. Reload NGINX.

## Deploying to Kubernetes

1. Build and push the container image from `Dockerfile`.
2. Update image value in `k8s/deployment.yaml`.
3. Apply manifests:

```bash
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
kubectl apply -f k8s/poddisruptionbudget.yaml
kubectl apply -f k8s/hpa.yaml
kubectl apply -f k8s/networkpolicy.yaml
```

### Production hardening defaults included

- Non-root NGINX container on port `8080`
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
- `CD (Release)` (`.github/workflows/cd-release.yml`): release image publish and optional cluster deploy

Conventional Commit rules used for semantic versioning:

- `feat:` -> minor
- `fix:` -> patch
- `feat!:` or `BREAKING CHANGE:` -> major

Optional secret for release deployment:

- `KUBE_CONFIG_DATA` (base64-encoded kubeconfig)

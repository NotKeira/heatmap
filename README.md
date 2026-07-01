# Heatmap Simulator

TypeScript heatmap web app built with `pnpm`, `tsc`, `tsx`, and Node tooling.  
Production is static content for NGINX and Kubernetes.

## Requirements

- Node.js 20+
- pnpm

## Local usage

```bash
pnpm install
pnpm build
pnpm dev
```

`pnpm dev` serves `dist/` on `http://localhost:5173`.

## Build output

- `dist/main.js` (compiled from TypeScript)
- `dist/index.html`, `dist/styles.css` (copied from `public/`)

## Host-level NGINX

1. Build and place `dist/` on your host (example: `/var/www/heatmap`).
2. Use `nginx/host-heatmap.conf` as a server block.
3. Reload NGINX.

## Kubernetes deployment

1. Build and push the container image from `Dockerfile`.
2. Update `image:` in `k8s/deployment.yaml`.
3. Apply:

```bash
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
```

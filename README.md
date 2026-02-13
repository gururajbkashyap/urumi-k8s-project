# Urumi Store Provisioning Platform

Store provisioning platform: dashboard + backend + Kubernetes (Helm) for WooCommerce stores.

## Features

**Core**
- React dashboard: list stores, create (WooCommerce / Medusa), delete; status (Provisioning / Ready / Failed), store URL, created timestamp.
- Backend API: list/create/delete stores; triggers Helm install/uninstall per store (WooCommerce).
- One namespace per store; persistent storage (MariaDB); Ingress per store; clean teardown on delete.
- **readinessProbe** and **livenessProbe**: platform backend uses HTTP GET on `/health`; store workloads use Bitnami WordPress chart defaults (HTTP on wp-login.php).
- Helm-only: store chart + platform chart; values-local vs values-prod for local vs VPS.
- WooCommerce fully working (place order e2e); Medusa stubbed.

**Stand-out / extra**
- **ResourceQuota + LimitRange** per store namespace (store chart).
- **Idempotency / recovery**: store list synced from K8s on GET and on backend startup (existing stores reappear after restart).
- **Rate limiting**: 10 store creations per minute per IP; **max stores** via `MAX_STORES` env (default 20).
- **Audit log**: create/delete logged; **GET /api/activity**; shown in dashboard sidebar.
- **Observability**: **GET /api/stats** (total, ready, failed, provisioning); dashboard sidebar shows stats + recent activity.
- **NetworkPolicy** per store namespace (deny-by-default; allow only from ingress-nginx).
- **RBAC**: platform chart includes ServiceAccount, ClusterRole, ClusterRoleBinding for backend (least privilege when run in-cluster).
- **Platform on K8s**: Dockerfiles for backend and dashboard; platform chart deploys both; see “Deploy platform to Kubernetes” below.
- **TLS / production**: [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md) for cert-manager and prod Ingress.

## Prerequisites

- Node 18+
- Docker Desktop (WSL2)
- k3d, kubectl, Helm
- k3d cluster running (see [kubernetes-commands.md](kubernetes-commands.md))
- Ingress controller (e.g. ingress-nginx) in the cluster

## Quick start (local)

### 1. Start Kubernetes

```powershell
k3d cluster start urumi
kubectl config set-cluster k3d-urumi --server=https://127.0.0.1:6443
```

### 2. Install Ingress controller (once per cluster)

```powershell
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update
helm install ingress-nginx ingress-nginx/ingress-nginx --set controller.service.type=NodePort -n ingress-nginx --create-namespace
```

### 3. Store chart dependencies (once)

```powershell
helm repo add bitnami https://charts.bitnami.com/bitnami
cd charts/store
helm dependency update
cd ../..
```

### 4. Backend (with KUBECONFIG)

```powershell
$env:KUBECONFIG = "$env:USERPROFILE\.kube\config"
# Optional: known WordPress admin password for local (e.g. admin)
$env:STORE_DEMO_PASSWORD = "admin"
# Optional: max stores allowed (default 20)
# $env:MAX_STORES = "10"
cd backend
npm install
npm start
```

### 5. Dashboard

```powershell
cd dashboard
npm install
npm run dev
```

Open http://localhost:3000. Create a store (WooCommerce). Store URL will be like `http://store-xxx.127.0.0.1.nip.io` (ensure ingress-nginx is running and NodePort is reachable; see [kubernetes-commands.md](kubernetes-commands.md) for port-forward if needed).

## Project layout

- **dashboard/** – React app (list/create/delete stores, stats, activity sidebar)
- **backend/** – Node API + orchestrator (Helm/kubectl), K8s sync, audit log, rate limit, max stores
- **charts/store/** – Helm chart for one WooCommerce store (Bitnami WordPress + ResourceQuota, LimitRange, NetworkPolicy)
- **charts/platform/** – Helm chart for backend + dashboard (Deployments, Services, RBAC)
- **docs/** – SYSTEM-DESIGN.md, CODE-WALKTHROUGH.md, TLS-PRODUCTION.md
- **kubernetes-commands.md** – k3d / kubectl / Helm / port-forward cheat sheet

## Failure scenarios tested

- **If `helm install` fails** (e.g. cluster unreachable, chart error): the backend catches the exception in the background provisioning job, sets the store status to **Failed**, and logs the error. The store remains in the dashboard so the user can see it failed and delete it or retry (delete then create again). No orphaned namespace is left if Helm never succeeded; if the namespace was created but the release failed partway, deleting the store runs `helm uninstall` and `kubectl delete namespace` to clean up.
- **If the DB (MariaDB) pod crashes**: the pod is in the store namespace with a PVC; Kubernetes restarts the pod. Data persists on the PVC. WordPress may see temporary DB connection errors until MariaDB is back. The Bitnami WordPress chart sets **livenessProbe** and **readinessProbe** on the WordPress pod; if the app is unhealthy, K8s restarts it. Once MariaDB is running again, WordPress can reconnect and the store recovers without manual intervention.

## Create a store and place an order

1. Open dashboard → **Create New Store** → name (optional), type **WooCommerce** → **Create Store**.
2. Wait until status is **Ready** (or open the store URL once it appears).
3. Open the store URL (e.g. `http://store-xxx.127.0.0.1.nip.io`). Complete WordPress setup if first time (admin user is `admin`, password was generated; for demo you can set a simple one in backend or check logs).
4. In WordPress admin: add a product, then on storefront add to cart → checkout (e.g. COD) → place order. Confirm order in WooCommerce admin.

## Deploy platform to Kubernetes (optional)

To run dashboard and backend inside the cluster (e.g. for production-like testing):

1. Build and load images into k3d (from repo root):
   ```powershell
   docker build -t urumi-backend:latest ./backend
   docker build -t urumi-dashboard:latest ./dashboard
   k3d image import urumi-backend:latest urumi-dashboard:latest -c urumi
   ```
2. Install platform chart (backend + dashboard):
   ```powershell
   helm install platform ./charts/platform -n urumi-platform --create-namespace -f charts/platform/values.yaml -f charts/platform/values-local.yaml
   ```
3. Port-forward to access dashboard and API, or add an Ingress for the platform (see [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md) for TLS).

Note: Backend in-cluster needs `helm` and `kubectl` in the image (included in backend Dockerfile) and uses the cluster’s ServiceAccount (RBAC in platform chart).

## VPS / production

Use the same Helm charts with prod values: `values-prod.yaml`, set `wordpress.ingress.hostname` to your domain, configure TLS and storage class. See `charts/store/README.md` and [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md) for cert-manager/TLS.

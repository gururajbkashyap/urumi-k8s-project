# Run the project (4 terminals)

## Terminal 1 – Port-forward (Ingress)

So store URLs work at `http://<store-id>.127-0-0-1.nip.io`.

```powershell
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 80:80
```

---

## Terminal 2 – Backend

Set `KUBECONFIG` then start the API (required for create/delete store).  
For **Create from description** (Gen AI) to extract store name and products, set `OPENAI_API_KEY`.

```powershell
$env:KUBECONFIG = "$env:USERPROFILE\.kube\config"
$env:STORE_DEMO_PASSWORD = "admin"
# Gen AI (Create from description): read in backend/src/gen-ai.js lines 6–7
$env:OPENAI_API_KEY = "sk-your-openai-api-key"
# Optional: model (default gpt-4o-mini)
# $env:OPENAI_MODEL = "gpt-4o-mini"
cd c:\Users\Gururaj\Desktop\urumi\backend
npm install
npm start
```

**Where OPENAI_API_KEY is used:** it is **not** stored in any file in the repo (for security). Set it as an **environment variable** when starting the backend. The backend reads it in `backend/src/gen-ai.js` at **lines 6–7** (`OPENAI_API_KEY`, `OPENAI_MODEL`). If unset, “Create from description” still works using a regex fallback for the store name (no product extraction).

**Optional – async:** `POST /api/create-store-from-prompt?async=1` returns `202` with `jobId`; poll `GET /api/jobs/:jobId` for status. The dashboard has a "Run in background" option in the Create from description modal.

---

## Terminal 3 – Dashboard

```powershell
cd c:\Users\Gururaj\Desktop\urumi\dashboard
npm install
npm run dev
```

Open the URL shown (e.g. http://localhost:5173).

---

## Terminal 4 – One-time setup (run once per machine/cluster)

Cluster, ingress, and store chart deps.

```powershell
k3d cluster start urumi
kubectl config set-cluster k3d-urumi --server=https://127.0.0.1:6443
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update
helm install ingress-nginx ingress-nginx/ingress-nginx --set controller.service.type=NodePort -n ingress-nginx --create-namespace
helm repo add bitnami https://charts.bitnami.com/bitnami
cd c:\Users\Gururaj\Desktop\urumi\charts\store
helm dependency update
cd c:\Users\Gururaj\Desktop\urumi
```

After that, use **Terminals 1, 2, 3** to run the app every time.

---

## WooCommerce API keys (optional, for “Create from description” products)

To have the platform create products in a store after it’s Ready:

1. Open the store URL (e.g. `http://store-xxx.127-0-0-1.nip.io`), log in to WordPress admin.
2. Go to **WooCommerce → Settings → Advanced → REST API** → **Add key**. Description e.g. “Urumi”, User “admin”, Permissions “Read/Write”. Copy **Consumer key** and **Consumer secret**.
3. Send them to the backend:  
   `POST /api/stores/<store-id>/credentials`  
   Body: `{ "consumerKey": "<key>", "consumerSecret": "<secret>" }`  
   In the dashboard, use **Setup API keys** on a store card for instructions; POST the keys with curl or another client.

---

## Optional – Queue, Worker, Event Bus (Redis)

When `REDIS_URL` is set, create/delete stores are enqueued; a separate worker processes them. Event bus pushes StoreReady/StoreFailed/StoreDeleted; backend subscribes and updates store status.

**1. Start Redis + Prometheus:** `docker compose -f docker-compose.dev.yaml up -d` (Redis: 6379, Prometheus: 9090)

**2. Backend:** Add `$env:REDIS_URL = "redis://localhost:6379"` to Terminal 2, then `npm start`

**3. Metrics:** `GET /metrics` exposes Prometheus metrics.

**4. Multi-cluster:** Set `CLUSTER_REGISTRY` as JSON array of `{ id, kubeconfig }`. Create store body can include `clusterId`.

---

## Terminal 5 – Worker (only when using Redis queue)

Run this when `REDIS_URL` is set on the backend. The worker consumes create/delete jobs and provisions stores.

```powershell
$env:KUBECONFIG = "$env:USERPROFILE\.kube\config"
$env:REDIS_URL = "redis://localhost:6379"
cd c:\Users\Gururaj\Desktop\urumi\backend
npm run worker
```

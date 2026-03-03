# Urumi Store Provisioning Platform

A production-oriented multi-tenant platform that dynamically provisions fully isolated WooCommerce stores on Kubernetes.

Each store is a first-class tenant with:

- Its own Kubernetes namespace
- Dedicated WordPress + MariaDB
- Isolated PVCs, Secrets, and Services
- Resource guardrails via `ResourceQuota` and `LimitRange`
- Clean create / upgrade / delete paths driven by Helm

The platform includes:

- **Dashboard (React)** – users create/delete stores, see status, activity, and use "Create from description" (Gen AI).
- **Backend API (Node)** – provisioning API that calls Helm and the K8s API, enforces limits, tracks stores, and orchestrates Gen AI flows.
- **Helm Charts (store + platform)** – production-grade charts for per-store WooCommerce and for the platform itself.

---

## High-Level Capabilities

- **Create isolated WooCommerce stores** on demand
- **Automatically provision Kubernetes infrastructure** per store (namespace, DB, WordPress, Ingress, PVCs, Secrets)
- **Enforce strict resource isolation and guardrails** (Namespace, ResourceQuota, LimitRange)
- **Allow real orders** inside each store, backed by its own MySQL database
- **Delete stores with guaranteed cleanup** (Helm uninstall + namespace delete)
- **Idempotent operations** for provisioning and Gen AI "Create from description"
- **Production-grade patterns**: Helm, namespace isolation, RBAC, observability, rate limits

---

## System Architecture

### High-Level Architecture Diagram

```
                                    ┌─────────────────────────────────────────────────────────────────────────────┐
                                    │                         CONTROL PLANE                                        │
                                    │                                                                               │
  ┌──────────────┐      ┌───────────────┐      ┌──────────────┐      ┌──────────────────┐      ┌─────────────────┐ │
  │  Dashboard   │─────▶│  Backend API  │─────▶│  Job Queue   │─────▶│ Provisioning     │─────▶│  Event Bus      │ │
  │  (React)     │      │  (Node)       │      │  (in-memory  │      │ Workers          │      │  (activity log) │ │
  │              │      │               │      │   or Redis)  │      │                  │      │                  │ │
  └──────────────┘      └───────┬───────┘      └──────────────┘      └────────┬─────────┘      └────────┬────────┘ │
                               │                                                      │                      │     │
                               │  Policy / Quotas        Gen AI (OpenAI)             │   StoreCreated      │     │
                               ▼                                                      ▼   StoreReady         │     │
                    ┌──────────────────┐                                    ┌──────────────────────────┐      │
                    │  Policy Engine    │                                    │   Helm + K8s API         │      │
                    │  (MAX_STORES,     │                                    │   (Orchestration)         │      │
                    │   rate limits)    │                                    └────────────┬─────────────┘      │
                    └──────────────────┘                                                 │                    │
                                                                                          │                    │
                    ┌──────────────────┐                                    ┌─────────────┴─────────────┐     │
                    │  Secret Manager   │◀───────────────────────────────────│  External Secrets         │     │
                    │  (Vault / K8s    │     sync credentials per store     │  (per namespace)          │     │
                    │   Secrets)       │                                    └─────────────┬─────────────┘      │
                    └──────────────────┘                                                 │                    │
                                                                                          │                    │
                    ┌──────────────────┐                                                  │                    │
                    │  Observability   │◀────────────────────────────────────────────────────────────────────┘
                    │  (Prometheus,     │     metrics, logs, traces
                    │   Grafana,       │
                    │   Alertmanager)  │
                    └──────────────────┘
                                    │
                                    └─────────────────────────────────────────────────────────────────────────────┘
                                                                 │
                                                                 │  provision store
                                                                 ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                        DATA PLANE (Kubernetes Cluster)                                                │
│                                                                                                                       │
│   ┌─────────────────────────┐   ┌─────────────────────────┐   ┌─────────────────────────┐   ┌─────────────────┐   │
│   │  Namespace: store-1     │   │  Namespace: store-2     │   │  Namespace: store-3     │   │  Ingress-Nginx   │   │
│   │  ┌───────────────────┐  │   │  ┌───────────────────┐  │   │  ┌───────────────────┐  │   │  (shared)        │   │
│   │  │ WordPress         │  │   │  │ WordPress         │  │   │  │ WordPress         │  │   │                  │   │
│   │  │ (WooCommerce)     │◀─┼───┼──┼─ Ingress            │  │   │  │ (WooCommerce)     │  │   │  *.nip.io        │   │
│   │  └─────────┬─────────┘  │   │  └─────────┬─────────┘  │   │  └─────────┬─────────┘  │   │  or *.domain.com  │   │
│   │            │            │   │            │            │   │            │            │   └─────────────────┘   │
│   │  ┌─────────▼─────────┐  │   │  ┌─────────▼─────────┐  │   │  ┌─────────▼─────────┐  │                       │
│   │  │ MariaDB           │  │   │  │ MariaDB           │  │   │  │ MariaDB           │  │                       │
│   │  │ StatefulSet       │  │   │  │ StatefulSet       │  │   │  │ StatefulSet       │  │                       │
│   │  │ + PVC             │  │   │  │ + PVC             │  │   │  │ + PVC             │  │                       │
│   │  └───────────────────┘  │   │  └───────────────────┘  │   │  └───────────────────┘  │                       │
│   │  ResourceQuota          │   │  ResourceQuota          │   │  ResourceQuota          │                       │
│   │  LimitRange             │   │  LimitRange             │   │  LimitRange             │                       │
│   │  NetworkPolicy          │   │  NetworkPolicy          │   │  NetworkPolicy          │                       │
│   └─────────────────────────┘   └─────────────────────────┘   └─────────────────────────┘                       │
│                                                                                                                       │
└─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Control Plane vs Data Plane

| Layer | Components | Responsibility |
|-------|------------|----------------|
| **Control Plane** | Dashboard, Backend API, Job Queue, Workers, Event Bus, Policy Engine, Secret Manager, Observability | User-facing APIs, job scheduling, orchestration, policy enforcement, event streaming, secrets sync, metrics/logs/alerts |
| **Data Plane** | Per-store namespaces, WordPress, MariaDB, Ingress, PVCs | Tenant workloads; isolated store instances with dedicated DB and storage |

The control plane is stateless (or backed by external services like Redis, Vault, Prometheus). The data plane holds all tenant state. This separation allows:

- **Independent scaling**: scale API/workers without touching store workloads
- **Blast radius containment**: provisioning failures do not affect running stores
- **Multi-cluster readiness**: control plane can target multiple clusters (regions) as the data plane

### Request Flow (Create Store)

```
User  ──▶  Dashboard  ──▶  Backend API  ──▶  Policy Engine (check quotas)
                    │
                    │  pass
                    ▼
              Job Queue  ◀──  enqueue CreateStore job
                    │
                    │  consume
                    ▼
              Worker  ──▶  Helm upgrade --install  ──▶  K8s API
                    │
                    │  success
                    ▼
              Event Bus  ──▶  StoreCreated / StoreReady  ──▶  Activity sidebar
                    │
                    └─────────────────────────────────────▶  Observability (metrics)
```

### Per-Namespace Contents (Data Plane)

Each store namespace contains:

- **WordPress Deployment** (WooCommerce)
- **MySQL/MariaDB StatefulSet** + dedicated PVC
- **Services** (ClusterIP for DB; Ingress for WordPress)
- **Secrets** (DB credentials, WordPress; optionally synced from External Secrets)
- **ResourceQuota** (CPU, memory, PVC size, pod count)
- **LimitRange** (default requests/limits)
- **NetworkPolicy** (deny-by-default; allow only ingress-nginx)

---

## End-to-End Flow

### 1. Create Store

User clicks **"Create Store"** in the dashboard or uses **"Create from description"** (Gen AI).

**Backend:**

- Validates request and enforces global limits (rate limiting + `MAX_STORES`)
- Creates an in-memory store record
- Calls `helm upgrade --install` with a deterministic release name
- Creates a dedicated namespace and deploys the store chart

**Kubernetes** provisions within that namespace: Namespace, ResourceQuota, LimitRange, MySQL StatefulSet + PVC, WordPress Deployment (WooCommerce), Services (ClusterIP), Ingress, Secrets.

The store becomes accessible via a generated URL (e.g. `http://store-xxx.127-0-0-1.nip.io`).

### 2. Store Ready

WordPress (WooCommerce) startup: waits for MySQL readiness, completes initial setup, configures pages and rewrite rules, exposes readiness and liveness probes. When the readiness probe passes, the backend marks the store as **Ready**.

### 3. Place Order

User visits the store URL, adds products to cart, checks out. WooCommerce stores orders in the store-local MySQL database; no data is shared between stores.

### 4. Delete Store

**Backend:** Validates the store exists, runs `helm uninstall` for the per-store release, calls `kubectl delete namespace <store-namespace>`.

**Namespace deletion guarantees:** PVC removal, Secret removal, Deployment/Service removal, no cross-tenant leakage.

---

## Component Responsibilities

### Dashboard (React)

- **Store list:** name, type, status (Provisioning / Ready / Failed), URL, created time
- **Store create:** standard form + "Create from description" (Gen AI) flow
- **Store delete:** calls backend API; shows status and errors
- **Status tracking:** polls stats and activity; shows sidebar with events
- **WooCommerce setup helper:** "Setup API keys" opens a modal with URLs and instructions
- **Gen AI UX:** synchronous "Create from description" with idempotency key; optional "Run in background" using `?async=1` + job polling

Dashboard is stateless and horizontally scalable.

### Backend API (Node)

- Validates and processes user actions
- Enforces: global rate limiting (10 store creates/min/IP), `MAX_STORES` (default 20)
- Triggers Helm operations (`helm upgrade --install`, `helm uninstall`)
- Manages store metadata in memory; resyncs from Kubernetes on GET and startup
- **Gen AI orchestration:** calls OpenAI (if `OPENAI_API_KEY` set) to extract storeName + products; validates JSON; creates store and waits for Ready; uses WooCommerce REST API to create products when API keys are provided; supports idempotency (`X-Idempotency-Key`) and async jobs (`?async=1`, `GET /api/jobs/:id`)
- In-memory audit log (create/delete); exposes `/api/activity`, `/api/stats`

Backend is stateless and safe to scale horizontally.

### Helm Charts

- **Store chart (`charts/store`):** one namespace per store; WordPress (WooCommerce) + MySQL; Ingress for WordPress; DB internal (ClusterIP); ResourceQuota, LimitRange; NetworkPolicy (deny-by-default)
- **Platform chart (`charts/platform`):** deploys backend and dashboard; ServiceAccount, ClusterRole, ClusterRoleBinding; configurable Ingress/TLS (see [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md))

---

## Isolation and Guardrails

### Namespace Isolation

Each store runs in its own namespace (`store-<id>`): resource separation, secret isolation, PVC isolation, network boundary.

### Secret Isolation

Each namespace contains its own Kubernetes Secrets (DB credentials, WordPress); no cross-namespace sharing.

### Storage Isolation

Each store has its own MySQL PVC; one database per store; no shared database between tenants.

### Service Isolation

- MySQL: **ClusterIP** only (internal)
- WordPress: exposed via **Ingress** (public)
- No direct cross-store service access

### Resource Guardrails

Each namespace includes **ResourceQuota** (total CPU, memory, max PVC size, max pods) and **LimitRange** (default CPU/memory requests and limits) to prevent noisy neighbors and ensure predictable usage.

---

## Idempotency and Failure Handling

### Idempotent Store Provisioning

Uses `helm upgrade --install` with deterministic release naming; namespace and release existence checks; retries reconcile state without duplicating resources. Store list is synced from Kubernetes on startup and on GET.

### Idempotent Gen AI "Create from description"

- **X-Idempotency-Key** header: responses cached for 24h; same key returns same response
- **Async jobs:** `POST /api/create-store-from-prompt?async=1` returns 202 + jobId; poll `GET /api/jobs/:id` until completed/failed

If `OPENAI_API_KEY` is not set, the backend falls back to a regex-based store name extractor (no product list from AI).

### Failure Handling

Init containers and startup logic ensure WordPress waits for MySQL. Liveness and readiness probes handle transient errors. If provisioning fails (e.g. helm install error), the backend marks the store as **Failed**, logs the error, and the store remains visible for delete/retry. Deleting a failed store still runs Helm uninstall and namespace deletion to clean up partial resources.

---

## Provisioning Workers & Queue

The provisioning flow can be structured as a **queue-backed worker model** for production:

| Component | Role |
|-----------|------|
| **Backend API** | Receives create/delete requests; validates via Policy Engine; enqueues jobs; returns jobId or 202 for async |
| **Job Queue** | In-memory (current) or Redis/RabbitMQ/NATS; stores `CreateStore`, `DeleteStore` jobs with retry metadata |
| **Provisioning Worker(s)** | Consume jobs; call `helm upgrade --install` or `helm uninstall`; emit events to Event Bus; handle retries and dead-letter |

**Benefits:**

- **Backpressure**: API stays responsive; workers process at controlled concurrency
- **Retries**: Failed jobs can be retried with exponential backoff; failed-after-N retries move to dead-letter queue
- **Throughput**: Scale workers horizontally to increase provisioning throughput
- **Resilience**: Queue persists jobs; worker crash does not lose work

**Current implementation:** The backend uses in-memory job storage for async "Create from description" (`?async=1`). A production deployment can replace this with Redis or a dedicated queue service.

---

## Event Bus & Activity

Lifecycle events drive the activity feed and observability:

| Event | When |
|-------|------|
| `StoreProvisioningStarted` | Backend enqueues or starts a create job |
| `StoreCreated` | Helm install succeeds; namespace exists |
| `StoreReady` | WordPress readiness probe passes |
| `StoreFailed` | Helm install fails or provisioning times out |
| `StoreDeleted` | Helm uninstall + namespace deletion complete |
| `OrderPlaced` | (Future) webhook from WooCommerce on order creation |

**Flow:**

- **Workers** emit events after each provisioning step
- **Event Bus** (in-memory log today; Kafka/NATS in production) stores events
- **Activity service** (or Backend `/api/activity`) tails the bus and materializes a read model for the dashboard sidebar
- **Observability** ingests the same events for metrics (e.g. provisioning duration, failure rate)

**Current implementation:** The backend maintains an in-memory audit log and exposes `/api/activity`. A full event bus would enable real-time push, replay, and multi-consumer patterns (CQRS-style).

---

## Secret Management

Secrets are isolated per namespace. Two approaches:

### 1. Kubernetes Secrets (current)

- Each store namespace gets its own Secrets (DB credentials, WordPress keys)
- Created by the Helm chart during provisioning
- Scoped to namespace; not shared
- Stored in etcd (consider encryption at rest)

### 2. External Secret Manager (production enhancement)

- Use **Vault**, **AWS Secrets Manager**, or **GCP Secret Manager**
- Store secret **references** (IDs) in backend metadata; never store plaintext
- Per-store namespace: **ExternalSecret** CRD (or init container) pulls credentials from the external store
- Enables **secret rotation** without reprovisioning
- **Least-privilege**: each store's workload gets only its own secrets

**Integration points:**

- Backend or chart passes secret manager path/ID to the store Helm chart
- Chart renders `ExternalSecret` or uses an operator (e.g. External Secrets Operator) to sync into the namespace

---

## Observability & SLOs

A full observability stack supports reliability and operations:

### Metrics (Prometheus)

| Metric | Description |
|--------|-------------|
| `provisioning_duration_seconds` | Time from job enqueue to StoreReady |
| `provisioning_failures_total` | Count of failed provisions |
| `stores_active` | Current count of Ready stores |
| `queue_depth` | Pending jobs in queue |
| `rate_limit_hits_total` | Per-IP rate limit violations |

### Logs (Loki / ELK)

- Backend request logs (correlation IDs)
- Worker logs (jobId, storeId, Helm output)
- Per-store pod logs (WordPress, MariaDB) scoped by namespace

### Traces (Jaeger / Tempo)

- Trace create-store flow: API → Queue → Worker → Helm → K8s
- Span per component for latency analysis

### Dashboards (Grafana)

- Provisioning throughput and latency (p50, p95, p99)
- Failure rate and top errors
- Per-store resource usage (CPU, memory, PVC)
- Queue depth and worker utilization

### Alerting (Alertmanager)

- Provisioning failure rate exceeds threshold
- Queue depth grows unbounded
- Store namespace CPU/memory near ResourceQuota

### SLOs (example)

- **Availability**: Dashboard and API 99.9% uptime
- **Provisioning latency**: p95 &lt; 5 minutes from request to StoreReady
- **Cleanup**: Store deletion completes within 2 minutes (namespace gone)

---

## Cleanup Guarantees

Store deletion: `helm uninstall` + `kubectl delete namespace`. Namespace deletion guarantees PVC removal, Secret removal, Deployment/Service removal, and zero cross-tenant leakage.

---

## Security and Scaling

- **Secrets:** stored as Kubernetes Secrets, namespace-scoped; see [Secret Management](#secret-management) for external secret manager path
- **RBAC:** backend uses ServiceAccount with least-privilege when run in-cluster
- **Public vs internal:** WordPress via Ingress; MySQL ClusterIP only
- **Horizontal scaling:** Control plane (Dashboard, Backend, Workers) is stateless and scales horizontally; Data plane (per-store MySQL + PVC) scales vertically per tenant. See [Provisioning Workers & Queue](#provisioning-workers--queue) for throughput scaling via worker pool and queue.

---

## Local Development and Running Commands

See [RUN-COMMANDS.md](RUN-COMMANDS.md) for a 4-terminal step-by-step. Summary below.

### Prerequisites

- Node 18+
- Docker Desktop (WSL2)
- k3d, kubectl, Helm
- k3d cluster `urumi` (create once)

### 1. Start Kubernetes (k3d)

```powershell
k3d cluster start urumi
kubectl config set-cluster k3d-urumi --server=https://127.0.0.1:6443
```

### 2. Port-forward Ingress (Terminal 1)

```powershell
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 80:80
```

### 3. Install Ingress controller (once per cluster)

```powershell
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update
helm install ingress-nginx ingress-nginx/ingress-nginx --set controller.service.type=NodePort -n ingress-nginx --create-namespace
```

### 4. Store chart dependencies (once)

```powershell
helm repo add bitnami https://charts.bitnami.com/bitnami
cd charts/store
helm dependency update
cd ../..
```

### 5. Backend (Terminal 2 – with KUBECONFIG and optional Gen AI)

```powershell
$env:KUBECONFIG = "$env:USERPROFILE\.kube\config"
$env:STORE_DEMO_PASSWORD = "admin"
$env:OPENAI_API_KEY = "sk-your-openai-api-key"
# $env:OPENAI_MODEL = "gpt-4o-mini"
# $env:MAX_STORES = "10"
cd backend
npm install
npm start
```

**OPENAI_API_KEY:** Set as an environment variable when starting the backend (do not put the key in source code). The backend reads it in `backend/src/gen-ai.js` at lines 6–7. If unset, "Create from description" still works with a regex fallback for the store name (no product list from AI).

Use [backend/.env.example](backend/.env.example) as a reference for all backend env vars; copy to `.env` if your tool/IDE loads env files automatically.

### 6. Dashboard (Terminal 3)

```powershell
cd dashboard
npm install
npm run dev
```

Open the URL shown (e.g. http://localhost:5173). Store URLs will be like `http://store-xxx.127-0-0-1.nip.io` (see [kubernetes-commands.md](kubernetes-commands.md) or RUN-COMMANDS.md for port-forward if needed).

---

## Environment Variables (Backend)

| Variable | Purpose |
|----------|---------|
| `KUBECONFIG` | Path to kubeconfig for Helm/kubectl (required for create/delete when running outside cluster) |
| `STORE_DEMO_PASSWORD` | Default WordPress admin password for new stores (optional) |
| `MAX_STORES` | Maximum number of stores allowed (default 20) |
| `OPENAI_API_KEY` | OpenAI key for Gen AI "Create from description" (optional) |
| `OPENAI_MODEL` | OpenAI model name (default `gpt-4o-mini`) |

See `backend/.env.example` for a full list.

---

## Project Layout

- **dashboard/** – React app (list/create/delete stores, stats, activity sidebar, Gen AI UI)
- **backend/** – Node API + orchestrator (Helm/kubectl), K8s sync, audit log, rate limit, Gen AI orchestration
- **charts/store/** – Helm chart for one WooCommerce store (WordPress + MariaDB + ResourceQuota + LimitRange + NetworkPolicy)
- **charts/platform/** – Helm chart for backend + dashboard (Deployments, Services, RBAC, optional Ingress/TLS)
- **docs/** – SYSTEM-DESIGN.md, CODE-WALKTHROUGH.md, TLS-PRODUCTION.md
- **kubernetes-commands.md** – k3d / kubectl / Helm / port-forward cheat sheet
- **RUN-COMMANDS.md** – step-by-step terminal commands (4-terminal workflow)
- **backend/.env.example** – example backend env file (including OPENAI_API_KEY)

---

## Create a Store and Place an Order

1. Dashboard → **Create New Store** (or **Create from description**) → name, type WooCommerce → Create
2. Wait until status is **Ready**; open the store URL from the card
3. Complete WordPress setup if first time (admin user `admin`; password from backend or STORE_DEMO_PASSWORD)
4. In WordPress: add a product; on storefront add to cart → checkout → place order

To have the platform create products automatically via "Create from description," add WooCommerce API keys after the store is Ready: use **Setup API keys** on the store card for instructions, then `POST /api/stores/:id/credentials` with consumerKey and consumerSecret.

---

## Deploy Platform to Kubernetes (optional)

1. Build and load images (from repo root):

   ```powershell
   docker build -t urumi-backend:latest ./backend
   docker build -t urumi-dashboard:latest ./dashboard
   k3d image import urumi-backend:latest urumi-dashboard:latest -c urumi
   ```

2. Install platform chart:

   ```powershell
   helm install platform ./charts/platform -n urumi-platform --create-namespace -f charts/platform/values.yaml -f charts/platform/values-local.yaml
   ```

3. Port-forward or add Ingress for the platform (see [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md)).

When running in-cluster, the backend uses the platform chart's ServiceAccount + RBAC (no KUBECONFIG needed).

---

## VPS / Production

Use the same Helm charts with production values (`values-prod.yaml`): set `wordpress.ingress.hostname` to your domain, configure TLS (e.g. cert-manager per [docs/TLS-PRODUCTION.md](docs/TLS-PRODUCTION.md)), point DNS to the cluster ingress. Optionally add an external secret manager and observability stack (Prometheus/Grafana).

The architecture is designed for horizontal scaling of the dashboard and backend, with per-store isolation, resource guardrails, idempotent orchestration, and strict cleanup guarantees.

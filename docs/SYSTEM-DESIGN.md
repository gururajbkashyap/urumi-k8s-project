# System design & tradeoffs

## Architecture

- **Dashboard (React)**: SPA that lists stores, creates (POST), deletes (DELETE). Polls list every 8s.
- **Backend (Node/Express)**: REST API; in-memory store list; on create/delete calls the **orchestrator**.
- **Orchestrator**: Runs `helm install` / `helm uninstall` and `kubectl delete namespace`. One namespace per store; one Helm release per store (WooCommerce = Bitnami WordPress chart with WooCommerce plugin).
- **Store chart**: Bitnami WordPress + MariaDB, Ingress per store, PVC for DB. Values differ local vs prod (hostname, TLS).

## Idempotency / failure / cleanup

- **Create**: Store is added to in-memory list and URL is set immediately; provisioning runs in background. If Helm install fails, status is set to Failed. Retrying create with the same store id is not supported (we generate a new id each time); duplicate namespaces are avoided because each store has a unique id.
- **Delete**: We run `helm uninstall` then `kubectl delete namespace`. If uninstall fails we still try to delete the namespace. Resources are removed; in-memory list is updated only after successful deprovision. On 500 we do not remove from list so the user can retry delete.
- **Recovery**: Backend is stateless; store list is in memory. After backend restart, created stores (namespaces) still exist in the cluster but the dashboard list is empty. A future improvement is to derive the list from K8s (e.g. list namespaces with label `app=urumi-store`) and sync status from deployment readiness.

## What changes for production (VPS)

- **DNS**: Set `wordpress.ingress.hostname` per store to a real domain (e.g. `store-xxx.yourdomain.com`).
- **Ingress**: Use `values-prod.yaml` (TLS, HTTPS). Optionally cert-manager for certificates.
- **Storage**: Use a persistent storage class on the VPS (e.g. local-path or cloud block).
- **Secrets**: Passwords are set via `--set` today; in prod use a secret manager or Helm secrets plugin, or mount K8s Secrets.
- **Platform**: Deploy dashboard and backend with the platform Helm chart (build images, push to registry, set image in values).

## Local domain approach

- **Local**: Store hostname is `{storeId}.127.0.0.1.nip.io` (nip.io resolves to 127.0.0.1). Ingress controller must be installed and reachable (NodePort or port-forward to ingress-nginx).

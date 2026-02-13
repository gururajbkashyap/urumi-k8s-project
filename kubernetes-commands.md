# Kubernetes commands (quick reference)

## k3d cluster

| Command | What it does |
|--------|----------------|
| `k3d cluster create urumi --api-port 6443` | Create cluster `urumi` and expose API on port 6443 |
| `k3d cluster list` | List all k3d clusters |
| `k3d cluster start urumi` | Start the cluster (after PC restart or stop) |
| `k3d cluster stop urumi` | Stop the cluster (saves CPU; cluster config kept) |
| `k3d cluster delete urumi` | Delete the cluster and all its resources |
| `k3d kubeconfig merge urumi --kubeconfig-switch-context` | Merge cluster config into kubectl and switch to it |

## kubectl – cluster access

| Command | What it does |
|--------|----------------|
| `kubectl config set-cluster k3d-urumi --server=https://127.0.0.1:6443` | Point kubectl at the cluster (run after create/start if needed) |
| `kubectl config get-contexts` | Show current context and cluster |
| `kubectl get nodes` | List cluster nodes and status |

## kubectl – workloads

| Command | What it does |
|--------|----------------|
| `kubectl get pods -A` | List all pods in all namespaces |
| `kubectl get pods -n <namespace>` | List pods in a namespace |
| `kubectl get svc -A` | List all services |
| `kubectl get ingress -A` | List all ingresses |
| `kubectl get ns` | List namespaces |
| `kubectl describe pod <pod-name> -n <namespace>` | Show pod details and events |
| `kubectl logs <pod-name> -n <namespace>` | Show pod logs |
| `kubectl delete namespace <name>` | Delete a namespace and all resources in it |

## Helm

| Command | What it does |
|--------|----------------|
| `helm repo add <name> <url>` | Add a Helm repo |
| `helm repo update` | Update repo index |
| `helm install <release> <chart> -n <namespace> --create-namespace` | Install a release from a chart |
| `helm upgrade <release> <chart> -n <namespace>` | Upgrade an existing release |
| `helm uninstall <release> -n <namespace>` | Uninstall a release |
| `helm list -A` | List all releases in all namespaces |

## Port-forward (Windows + Docker Desktop – store URLs to work)

Run in a **separate** PowerShell and leave it open while you use the dashboard and open store URLs:

```powershell
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 80:80
```

- If the service name differs, run `kubectl get svc -n ingress-nginx` and use the HTTP service name (e.g. `ingress-nginx-controller`).
- If port 80 fails (e.g. "permission denied"), run PowerShell **as Administrator**, or use a different local port and add it when opening the store: `8080:80` then open `http://store-xxx.127.0.0.1.nip.io:8080`.

## Typical workflow (after PC restart)

```powershell
# 1. Start Docker Desktop, then:
k3d cluster start urumi

# 2. Fix API server address if needed
kubectl config set-cluster k3d-urumi --server=https://127.0.0.1:6443

# 3. Confirm cluster is up
kubectl get nodes
```

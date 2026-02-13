# Run the project (4 terminals)

## Terminal 1 – Port-forward (Ingress)

So store URLs work at `http://<store-id>.127-0-0-1.nip.io`.

```powershell
kubectl port-forward -n ingress-nginx svc/ingress-nginx-controller 80:80
```

---

## Terminal 2 – Backend

Set `KUBECONFIG` then start the API (required for create/delete store).

```powershell
$env:KUBECONFIG = "$env:USERPROFILE\.kube\config"
$env:STORE_DEMO_PASSWORD = "admin"
cd c:\Users\Gururaj\Desktop\urumi\backend
npm install
npm start
```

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

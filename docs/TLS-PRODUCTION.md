# TLS for production (cert-manager)

For production (VPS/k3s), use cert-manager to issue TLS certificates for store Ingress hosts.

## 1. Install cert-manager

```bash
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml
```

Or with Helm:

```bash
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager --set installCRDs=true -n cert-manager --create-namespace
```

## 2. ClusterIssuer (e.g. Let's Encrypt)

Create a ClusterIssuer (replace email and optionally use HTTP-01 or DNS-01):

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@yourdomain.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
      - http01:
          ingress:
            class: nginx
```

## 3. Store chart: enable TLS in values-prod

In `charts/store/values-prod.yaml` (or per-install `--set`):

```yaml
wordpress:
  ingress:
    enabled: true
    tls: true
    annotations:
      cert-manager.io/cluster-issuer: letsencrypt-prod
```

When installing a store, set the hostname to your domain:

```bash
--set wordpress.ingress.hostname=store-xyz.yourdomain.com
```

cert-manager will create a Certificate and store the TLS secret; the Ingress will use it automatically.

## 4. Optional: default TLS for platform Ingress

If you add an Ingress to the platform chart for dashboard/backend, add the same annotations and `tls` block with the host and secret name.

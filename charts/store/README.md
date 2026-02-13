# Store Helm chart (WooCommerce)

One store = one namespace + one Helm release (Bitnami WordPress + WooCommerce).

## Dependencies

From repo root:

```bash
helm repo add bitnami https://charts.bitnami.com/bitnami
helm dependency update charts/store
```

## Install (manual example)

```bash
export STORE_ID=store-demo-1
helm install $STORE_ID ./charts/store \
  -n $STORE_ID --create-namespace \
  -f charts/store/values.yaml \
  -f charts/store/values-local.yaml \
  --set wordpress.ingress.hostname=${STORE_ID}.127.0.0.1.nip.io \
  --set wordpress.wordpressPassword=changeme \
  --set wordpress.mariadb.auth.rootPassword=root \
  --set wordpress.mariadb.auth.password=dbpass
```

Normally the backend orchestrator runs this when you click "Create New Store".

## Local vs prod

- **values-local.yaml**: Ingress class, no TLS. Hosts like `store-xxx.127.0.0.1.nip.io`.
- **values-prod.yaml**: TLS, HTTPS. Set hostname per store at install time.

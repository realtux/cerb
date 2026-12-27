# cerb

Cerb is a small file server. It stores files on disk, serves `/public/*` without a signature, and serves private files through HMAC signed URLs. Management calls go through `/api` with an API key.

The published image is `ghcr.io/realtux/cerb`. Pin a version tag in production, for example `ghcr.io/realtux/cerb:0.0.1`.

## Production

On the host, run the published image with compose and a `.env` file. The source tree does not need to be present.

```yaml
services:
    cerb:
        image: ghcr.io/realtux/cerb:latest
        ports:
            - "127.0.0.1:7171:7171"
        env_file:
            - .env
        volumes:
            - ${CERB_DATA_PATH}:/data
        restart: unless-stopped
```

```bash
CERB_API_KEY=
CERB_SIGNING_SECRET=
CERB_DATA_PATH=/var/lib/cerb
PUBLIC_BASE_URL=https://filestore.example.org
```

`CERB_DATA_PATH` must exist and be writable by uid `1000`. `PUBLIC_BASE_URL` must match the public URL nginx exposes. For a path proxy that is `https://example.org/filestore`.

Production also needs the two items below.

### nginx

nginx runs on the host and proxies to `127.0.0.1:7171`. Sample configs are in `docs/proxy_by_subdomain` and `docs/proxy_by_path`.

Subdomain:

```nginx
server {
    listen 443 ssl;
    server_name filestore.example.org;

    location / {
        proxy_pass http://127.0.0.1:7171;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        client_max_body_size 0;
        proxy_request_buffering off;
    }
}
```

Path prefix:

```nginx
location /filestore/ {
    proxy_pass http://127.0.0.1:7171/;
    proxy_http_version 1.1;

    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    client_max_body_size 0;
    proxy_request_buffering off;
}
```

A path proxy must strip `/filestore` before forwarding, which the trailing slash on `proxy_pass` does. `PUBLIC_BASE_URL` still includes that prefix so minted links point at nginx.

### Integrating app

The app talks to cerb with `@exajs/cerb`. Point `base_url` at the internal cerb address, `public_base_url` at the nginx URL, and give it the same API key and signing secret.

```js
import cerb from '@exajs/cerb';

const store = new cerb({
    base_url: 'http://127.0.0.1:7171',
    api_key: process.env.CERB_API_KEY,
    signing_secret: process.env.CERB_SIGNING_SECRET,
    public_base_url: process.env.PUBLIC_BASE_URL,
});
```

The app decides whether a user may see a private path, then signs that path and sends the signed URL to the browser. Public files can be linked as `/public/...` with no signature.

```js
await store.upload('mail/abc.jpg', buffer);
const url = store.sign('mail/abc.jpg', 1);
const urls = store.sign(['mail/abc.jpg', 'mail/def.jpg'], 1);
```

`sign()` is local and synchronous. `remote_sign()` asks cerb to mint the same URLs. Image transforms such as `width` and `height` can be appended to a signed URL without signing again.

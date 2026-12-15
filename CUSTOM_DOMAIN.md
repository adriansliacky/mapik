# Custom domain: mapik.adriansliacky.sk

The domain `adriansliacky.sk` is on Cloudflare. Mapík is the Worker `mapik`,
attached by the route `mapik.adriansliacky.sk/*` in
[`wrangler.jsonc`](wrangler.jsonc).

## DNS records

Cloudflare → `adriansliacky.sk` → **DNS → Records**:

| Type | Name | Content | Proxy status | Serves |
| --- | --- | --- | --- | --- |
| AAAA | `mapik` | `100::` | **Proxied** | the site |
| AAAA | `em` | `100::` | **Proxied** | the old address, redirects only |

`100::` is a placeholder: the Worker answers every request, so there is no
server behind it. Both records must stay **Proxied** (orange cloud). With a grey
cloud the address goes offline.

Cloudflare issues and renews the HTTPS certificates. **SSL/TLS → Edge
Certificates → Always Use HTTPS** is on for the whole domain and redirects
`http://` addresses.

## The old address

Until December 2026 the site ran at `em.adriansliacky.sk`. That host now belongs
to the Worker `editor-map-2` in [`redirect/`](redirect/), which answers every
path with a 301 to the same path and query on `mapik.adriansliacky.sk`, plus
`#from-em`. That fragment makes the page show a one-time "new address, new name"
dialog (`webapp/js/moved.js`); search engines ignore fragments. Keep it
running indefinitely: old links, bookmarks and search results depend on it. It
still serves Google's verification file, so the old Search Console property
stays verified.

## Check

```powershell
curl.exe -sI https://mapik.adriansliacky.sk/
curl.exe -sI "https://em.adriansliacky.sk/slepa-mapa-slovenska/?a=1"
```

Expected: `200` with `Server: cloudflare` for the first; `301` with
`Location: https://mapik.adriansliacky.sk/slepa-mapa-slovenska/?a=1#from-em` for the
second.

The bare domain `adriansliacky.sk` is a different site, in its own project.

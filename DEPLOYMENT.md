# Deployment

| | |
| --- | --- |
| **Live site** | **<https://mapik.adriansliacky.sk/>** |
| Host | Cloudflare Workers, static files only (Worker `mapik`) |
| Configuration | [`wrangler.jsonc`](wrangler.jsonc) |
| Published folder | `webapp/`, except what `webapp/.assetsignore` lists |
| Repository | <https://github.com/adriansliacky/mapik> (public, MIT) |
| Old address | `em.adriansliacky.sk` redirects; see [`redirect/`](redirect/) |
| Domain | see [`CUSTOM_DOMAIN.md`](CUSTOM_DOMAIN.md) |

**A push to `master` publishes the site.** GitHub Actions does it, see
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Updating the live site

Verify and preview the change locally first, and push only after the preview has
been approved; see [`DEVELOPMENT.md`](DEVELOPMENT.md).

A push that changes `webapp/` or `wrangler.jsonc` runs
`npm run deploy` on GitHub: the tests, the upload of the changed files and a
notice to search engines (IndexNow). A failing test stops it before anything is
published. The result is in the repository's **Actions** tab, where
**Run workflow** also publishes `master` again.

To publish from this computer instead:

```powershell
npx wrangler login   # once per computer
cd webapp
npm run deploy
```

### The Cloudflare token

The workflow uses two repository secrets, `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`. The token (named "GitHub Actions: mapik deploy") has
only **Workers Scripts: Edit** for the account, and **Workers Routes: Edit** and
**Zone: Read** for `adriansliacky.sk`. Don't put a broader token here. If a
release fails with an authentication error, create a new token with the same
permissions (in the Cloudflare dashboard, or through the API with a
token-creating token) and replace the secret:

```powershell
gh secret set CLOUDFLARE_API_TOKEN
```

### The old address

`redirect/` is a second Worker, `editor-map-2`, on `em.adriansliacky.sk`. It
only redirects (see [`CUSTOM_DOMAIN.md`](CUSTOM_DOMAIN.md)) and rarely changes.
Publish it by hand from the repository root:

```powershell
npx wrangler deploy --config redirect/wrangler.jsonc
```

## Files that control hosting

- `webapp/.assetsignore`: files in `webapp/` that are not part of the site.
- `webapp/_headers`: security headers, caching (10 minutes) and the type of the
  `.mef` maps.
- `webapp/_redirects`: keeps Google's verification file at its exact address.
- `webapp/404.html`: shown for unknown addresses.

Addresses ending in `.html` redirect to the same address without it.

## Undoing a release

```powershell
npx wrangler rollback
```

## Troubleshooting

- **The site is offline but the Worker exists:** the `mapik` DNS record must
  be **Proxied**.
- **The page is stale after a release:** browsers keep files for up to 10
  minutes; hard-refresh with `Ctrl+F5`.
- **CSS or JS is missing:** check that `webapp/.assetsignore` doesn't list it.

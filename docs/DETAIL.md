# Login QR

A Web-only bundle with two halves.

**Host** (`index.js`, activated only when `webServer`, `connection` and `webApp`
are present) registers four routes:

| Route | Body |
| --- | --- |
| `GET /plugin/login-qr/url` | `application/json` — `{ ticket, url, expiresAt, ttlMinutes, maxUses }` |
| `GET /plugin/login-qr/qr.png[?ticket=…]` | `image/png` QR code of the redeemable link |
| `GET /plugin/login-qr/scan?t=…` | `302` to the real login link, or `410` once the ticket is spent or expired |
| `GET|PUT /plugin/login-qr/settings` | the stored policy (`ttlMinutes`, `maxUses`, `allowCidrs`); `GET` also returns `detectedCidrs` |

The first two answer `401`/`403` **before** a link is ever minted, so an
unauthenticated caller cannot read the token. All four answer `403` when a remote
peer is outside the configured networks (loopback is always allowed, see below),
and all carry `Cache-Control: no-store`.

## Short-lived links

The QR does not contain the token. It contains a 128-bit ticket; `/scan` looks
the ticket up, decrements its remaining uses, and redirects to
`connection.authenticatedUrl(webApp.getAdvertisedUrl())`. Consequences:

- a photographed code stops working after `ttlMinutes` (default 10) or after
  `maxUses` redemptions (default 3);
- every **Refresh** mints a new ticket, and the copied link is the same ticket the
  image encodes;
- tickets live in process memory only — nothing token-bearing is written to disk.

The session cookie the phone receives at the end is core DSH policy (365 days).
A plugin cannot shorten that; it can only control when the link may be redeemed.

## Networks

`allowCidrs` is checked against the socket peer address — no `X-Forwarded-For`,
because nothing sits in front of this host. The default is derived per boot:
loopback plus the network of every non-internal private/CGNAT IPv4 interface,
with the mask narrowed to at most `/24` and link-local (`169.254.0.0/16`) skipped,
so a machine that changes networks (or uses an overlay network) keeps working
without edits. Public ranges are never auto-added — a host on a public segment
must opt in explicitly.
An empty list means "any network". `127.0.0.1/32` and `::1/128` are always
allowed regardless of the list: the dialog and this settings screen are served to
the host's own browser, and a remote-only policy must not lock the local operator
out. CIDR parsing covers IPv4 and IPv6, including IPv4-mapped peers
(`::ffff:192.168.1.7`).

The dialog offers **Use this host's networks**, which fills the textarea from the
`detectedCidrs` returned by `GET /settings` — useful after a network change or
when reverting a hand-written subnet.

Settings are edited from the dialog (齿轮/「设置」) and stored outside the package,
at `plugin-state/login-qr.json` under the host's state root — on this machine
`%USERPROFILE%\.dsh\plugin-state\login-qr.json`. The host resolves that root from
`DSH_PROFILE_DIR`/`DSH_HOME` when it exports them into the plugin environment and
falls back to `%USERPROFILE%\.dsh`; it is never written into the profile's
`cordis.patch.yml`. Delete the file to fall back to the defaults. Loopback always
reaches this screen, so a remote-only policy can still be corrected from the host
browser; otherwise edit that file directly.

A `PUT` only replaces the fields it carries, so a partial update cannot silently
widen the network rule. Out-of-range numbers are clamped
(`ttlMinutes` 1–1440, `maxUses` 1–100) and echoed back with their bounds.

## Notes

- Colour comes exclusively from `--dsw-alias-*` tokens (`bg-base`, `bg-layer-1`,
  `bg-layer-2`, `bg-overlay`, `border-l1`, `border-l2`, `label-primary`,
  `label-secondary`, `label-tertiary`, `state-error-primary`,
  `state-success-primary`), so light and dark themes both work.
- Text is chosen from the document language (`zh*` → Chinese, otherwise English);
  the plugin-row strings live in `locale/en.json` and `locale/zh.json`.
- The QR encoder is vendored inline (`qrcode-generator` 1.4.4, MIT) and the PNG is
  written with `node:zlib`, because this host's plugin sandbox returns an empty
  module for any third-party `require`/`import`.
- `navigator.clipboard` is unavailable on a plain-HTTP origin, so **Copy link**
  falls back to selecting the field for `Ctrl+C`.

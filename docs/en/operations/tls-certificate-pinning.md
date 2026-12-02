# TLS certificate pinning and AnyTLS fingerprints

Xboard can store a TLS server certificate pin and export it to supported clients.
The node editor exposes the pin for standard TLS on VMess, VLESS, Trojan,
HTTP, SOCKS, and AnyTLS, and for Hysteria 1 and 2 and TUIC 4 and 5. It also
offers uTLS client fingerprints for VMess, VLESS, Trojan, and AnyTLS.

## Configure an AnyTLS server

In the admin panel, create or edit an AnyTLS node. Turn on **uTLS** and select
a client fingerprint. To pin the certificate, enter its SHA-256 fingerprint in
the **TLS certificate SHA-256** field. Save the node and refresh the client
subscription.

### Configure through the admin API

Authenticate as an administrator and send the login response's `auth_data`
value in the `Authorization` header. Send a POST request to
`/api/v2/<admin-path>/server/manage/save` to create a server. Replace the example
host and group ID with your own values.

```json
{
  "name": "AnyTLS",
  "type": "anytls",
  "host": "anytls.example.com",
  "port": 443,
  "server_port": 443,
  "rate": 1,
  "show": true,
  "group_ids": ["1"],
  "protocol_settings": {
    "tls": {
      "server_name": "anytls.example.com",
      "allow_insecure": false
    },
    "utls": {
      "enabled": true,
      "fingerprint": "firefox"
    }
  }
}
```

Use string group IDs, as in the example, so subscriptions match the server to
users in that group.

The `utls` setting selects a ClientHello fingerprint. Mihomo-format
subscriptions emit `client-fingerprint: firefox`, and sing-box-format
subscriptions emit `tls.utls` with `enabled: true` and `fingerprint:
"firefox"`. AnyTLS support in sing-box requires version 1.12.0 or later.
When `utls.enabled` is true and the fingerprint is omitted, Xboard uses
`chrome`. Disabling or omitting `utls` omits the ClientHello fingerprint.

To update an existing server, retrieve it with a GET request to
`/api/v2/<admin-path>/server/manage/getNodes`, include its `id` in the save
request, and send its required server fields and complete `protocol_settings`.
Saving `protocol_settings` replaces that object, so retain the pin and other
settings when editing. Existing servers without a pin keep their existing
subscription behavior.

## Add a server certificate pin

In the node editor, select standard TLS if the protocol offers a TLS mode.
Enter the server's actual certificate fingerprint in **TLS certificate SHA-256**.
Clear the input and save to remove the pin. Switching to plaintext or Reality
clears the pin when you save.

To configure a pin through the API, add the optional `protocol_settings.certificate_sha256`
field to the same `protocol_settings` object.

```json
{
  "certificate_sha256": "<leaf certificate SHA-256>"
}
```

The value is one SHA-256 digest of the complete DER-encoded leaf certificate.
It accepts 64 hexadecimal characters or 32 colon-separated hexadecimal bytes,
using uppercase or lowercase letters. It is the certificate fingerprint, not
an SPKI or public-key hash. Set the field to `null` in the full settings object
to clear a pin.

Run the following command on a PEM file containing the leaf certificate that
clients actually receive.

```bash
openssl x509 -in leaf.pem -noout -fingerprint -sha256
```

Copy the hexadecimal value after `=`. If a proxy or CDN terminates TLS, use
the certificate presented there. A renewed certificate normally has a new
fingerprint even if its key stays the same. Xboard stores one pin, so coordinate
the certificate change, pin update, and subscription refresh.

## Subscription compatibility

Each exporter applies its own compatibility rules to pinned nodes.

- Mihomo-format subscriptions carry the pin in the `fingerprint` field.
  Xboard checks standalone core version tokens such as `mihomo/1.19.20` or
  `clash.meta/v1.19.20`. A reported core version below the node's minimum
  causes Xboard to omit the pinned node. The minimum is 1.19.20 for most
  nodes, 1.19.22 for VLESS XHTTP, and 1.19.23 for VMess over TCP with an HTTP
  header (exported as `network: http`). Requests without a recognized core
  version still receive pinned nodes, including wrappers such as Clash Party
  that report their app version. Xboard emits `skip-cert-verify: false` for
  these nodes. Mihomo's leaf fingerprint verifier authenticates a matching
  leaf by its hash without ordinary CA-chain or hostname verification. See the
  [Mihomo verifier](https://github.com/MetaCubeX/mihomo/blob/v1.19.20/component/ca/fingerprint.go)
  and [TLS configuration](https://github.com/MetaCubeX/mihomo/blob/v1.19.20/component/ca/config.go).
- Native Hysteria 2.6.4 or later receives Hysteria 2 pins as the `pinSHA256`
  URI parameter. With `tls.allow_insecure: false`, the client performs normal
  certificate verification and checks the pin. With `true`, it skips normal
  verification and still checks the pin. See the
  [Hysteria client implementation](https://github.com/apernet/hysteria/blob/app/v2.6.4/app/cmd/client.go).
- The sing-box exporter and other exporters omit pinned nodes because they do
  not export this full leaf-certificate pin.

Append `?flag=mihomo` to the subscription URL to request Mihomo YAML. A flag
such as `?flag=mihomo/1.19.34` explicitly supplies the target core version for
the compatibility check. For native Hysteria, use a flag such as
`?flag=hysteria/2.6.4` that matches the intended client's version. The Hysteria
response is a base64-encoded list of URIs. With `?flag=general`, Hysteria
pinning depends on the actual client UA. Use `&flag=...` if the URL already
has a query string.

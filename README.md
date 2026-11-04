# Merchant Demo: Checkout Integration Sample

A minimal example of how an independent merchant integrates with the payment gateway's hosted checkout. It has two parts:

- A small **Node/Express backend** that holds the merchant's secret API key and creates checkout sessions.
- A plain **HTML/JavaScript checkout page** that loads the gateway's hosted card fields, tokenizes the card in the browser, and confirms the payment.

Card numbers never touch the merchant's server or the page's own JavaScript. They are entered into hosted fields served by the card processor.

## How it works

```
Browser (checkout.html)        Merchant backend (server.js)         Gateway
        |                                  |                            |
        |  1. POST /api/checkout --------> |                            |
        |                                  |  2. POST /v1/checkout/     |
        |                                  |     sessions  (secret key) |
        |                                  | <-------- id, clientSecret |
        | <-------- id, clientSecret ----- |                            |
        |                                                               |
        |  3. GET  /v1/public/checkout/sessions/{id}/init  (client secret)
        | <------------------------------------------ captureContext --|
        |  4. Load card fields from the capture context                 |
        |  5. Customer enters card; browser tokenizes it (transientToken)
        |  6. POST /v1/public/checkout/sessions/{id}/confirm            |
        | <------------------------------------ status, redirectUrl ---|
        |  7. Redirect to returnUrl (thanks.html)                       |
```

1. The page asks the **merchant backend** for a session.
2. The backend calls the gateway with the **secret key** (`Authorization: Bearer sk_...`). The key never leaves the server.
3. The browser receives only the session `id` and a short-lived `clientSecret`, and uses them to call the gateway's public checkout API.
4. `init` returns a `captureContext` (a signed token) that names the card-field library to load.
5. The card is tokenized in the browser, and the resulting `transientToken` is sent to `confirm` together with the billing address.

## Prerequisites

- **Node.js 20.6 or newer** (`node -v`). The project loads `.env` with Node's built-in `--env-file` flag.
- A **running gateway** you can reach (for local development, the portal on `http://localhost:8081` with its payment service on `8083`).
- A **test secret key** (`sk_test_...`) and the **id of an existing customer** from the merchant portal.
- Your demo's origin (`http://localhost:3000` by default) added to the merchant's **allowed domains** in the portal.

## Quick start

```bash
git clone <this-repo-url>
cd merchant-demo
npm install
cp .env.example .env     # then edit .env
npm start
```

Open **http://localhost:3000/checkout.html**. The address must match `MERCHANT_ORIGIN` exactly.

The terminal running `npm start` must stay open while you test.

## Configuration

Copy `.env.example` to `.env` and fill in the values. Write each line as `NAME=value`, with no spaces around `=`, no quotes, and no repeated name.

| Variable          | Description                                                                 | Example                      |
| ----------------- | --------------------------------------------------------------------------- | ---------------------------- |
| `GATEWAY_URL`     | Base URL of the gateway, including `http://` or `https://`, no trailing `/` | `http://localhost:8081`      |
| `SECRET_KEY`      | Merchant secret API key. **Server-side only.**                              | `sk_test_xxx`                |
| `CUSTOMER_ID`     | Id of an existing customer to attach the payment to                         | `e5b8352c-...`               |
| `MERCHANT_ORIGIN` | Exact origin the checkout page is served from                               | `http://localhost:3000`      |
| `PORT`            | Port the demo listens on. Must match the port in `MERCHANT_ORIGIN`.         | `3000`                       |

`.env` is only read at startup, so restart `npm start` after changing it.

## Project structure

```
merchant-demo/
  package.json        "type": "module" and the start script
  .env.example        configuration template (commit this)
  .env                your real configuration (never commit this)
  .gitignore          must contain .env and node_modules
  server.js           merchant backend, creates checkout sessions
  public/
    checkout.html     checkout page: card fields, tokenize, confirm
    thanks.html       return page the customer lands on after paying
```

`package.json` needs these two entries:

```json
{
  "type": "module",
  "scripts": { "start": "node --env-file=.env server.js" }
}
```

## Gateway API used

| Step           | Request                                                  | Authentication                          |
| -------------- | -------------------------------------------------------- | --------------------------------------- |
| Create session | `POST {GATEWAY_URL}/v1/checkout/sessions`                | `Authorization: Bearer <secret key>`    |
| Init           | `GET  {GATEWAY_URL}/v1/public/checkout/sessions/{id}/init`    | `X-Client-Secret: <clientSecret>`  |
| Confirm        | `POST {GATEWAY_URL}/v1/public/checkout/sessions/{id}/confirm` | `X-Client-Secret: <clientSecret>`  |

**Create session body**

```json
{
  "amountMinor": 300,
  "currency": "USD",
  "customerId": "<existing customer id>",
  "returnUrl": "http://localhost:3000/thanks.html",
  "origin": "http://localhost:3000"
}
```

`amountMinor` is in minor units (300 = $3.00). The response contains `id`, `clientSecret` and `expiresAt`.

**Confirm body**

```json
{
  "transientToken": "<from the card fields>",
  "billing": {
    "firstName": "Test",
    "lastName": "User",
    "email": "test@example.com",
    "address1": "1 Market St",
    "locality": "San Francisco",
    "administrativeArea": "CA",
    "postalCode": "94105",
    "country": "US"
  }
}
```

`country` is a 2-letter code. For `US` and `CA`, `administrativeArea` must be a 2-letter state or province code.

**Confirm response**

```json
{ "status": "succeeded", "redirectUrl": "http://localhost:3000/thanks.html?session_id=...&status=succeeded", "message": null }
```

| `status`    | `redirectUrl` | Meaning                                                                 | What the page does               |
| ----------- | ------------- | ----------------------------------------------------------------------- | -------------------------------- |
| `succeeded` | set           | Payment authorized                                                      | Redirect to `redirectUrl`        |
| `declined`  | `null`        | Card declined, retry allowed                                            | Show `message`, let them retry   |
| `declined`  | set           | Too many failed attempts; session is closed (`status=failed` in the URL) | Redirect to `redirectUrl`        |

## Testing a payment

Use a processor **sandbox** with test credentials only. A commonly used test card is Visa `4111 1111 1111 1111`, with any future expiry (for example `12` / `2030`) and any 3-digit security code. Check your gateway's sandbox documentation for other cards that simulate declines.

While testing, watch three places:

- **Browser DevTools, Network tab:** `/api/checkout` should return a session; `init` and `confirm` go to the gateway.
- **Browser console:** the page logs the raw `confirm response`.
- **The `npm start` terminal:** session-creation failures are logged here.

## Troubleshooting

| Symptom                                                              | Likely cause and fix                                                                                                                                     |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Merchant demo on undefined`, or `GATEWAY_URL` is `undefined`        | `.env` isn't loaded. Check the start script has `--env-file=.env` and that you run `npm start` in the project folder (`ls -a` shows `.env`).            |
| `ERR_INVALID_URL`                                                    | `GATEWAY_URL` is malformed: missing `http://`, quoted, or written twice (`GATEWAY_URL=GATEWAY_URL=http://...`).                                          |
| `MODULE_TYPELESS_PACKAGE_JSON` warning                               | Add `"type": "module"` to `package.json`.                                                                                                                |
| Session creation returns HTML and **405 Not Allowed** (nginx)        | The gateway's reverse proxy doesn't forward `/v1/` to the portal. Add a `location /v1/ { proxy_pass ...; }` block, or point `GATEWAY_URL` at the portal directly. |
| `POST /api/checkout` returns **405** from another port               | You opened the page from a different server (for example another dev server on 3001). Use the port set in `PORT` and `MERCHANT_ORIGIN`.                  |
| Browser console shows a **CORS** error on `init` or `confirm`        | The gateway doesn't allow your origin on `/v1/public/checkout/**`, or doesn't allow the `X-Client-Secret` header. Add the origin to the merchant's allowed domains and to the gateway's CORS config. |
| Session creation rejected with an origin error                       | `MERCHANT_ORIGIN` isn't on the merchant's allowed domains. It must match the page's address exactly (scheme, host, port).                                |
| Card fields stay empty                                               | The processor's card fields may refuse plain `http://localhost`. Serve the page over HTTPS (for example `ngrok http 3000`) and use that URL as `MERCHANT_ORIGIN`. |
| `confirm` returns `declined` with "Payments are temporarily unavailable" | The gateway can't reach its payment service. Start the payment service, then reload the page to get a fresh session.                                  |
| `confirm` is rejected with 409                                       | The session was already used or is in review. Reload the page to create a new one.                                                                       |

If the gateway is behind a free ngrok tunnel, browsers may receive an HTML warning page instead of JSON. The demo sends the `ngrok-skip-browser-warning` header to avoid this. That header triggers a CORS preflight, so the gateway must allow it.

## Security notes

- **Keep the secret key on the server.** It belongs in `.env`, never in `public/`, never in the page, never in git. Commit `.env.example` only.
- **Rotate any key that has been shared**, pasted into a chat or ticket, or committed to a repository.
- **Derive the amount on the server.** The demo hard-codes 300 for simplicity. A real merchant must compute it from its own order, never accept it from the browser.
- **Don't trust the redirect.** The `status` in the return URL's query string is only for display, and anyone can type `?status=succeeded` into the address bar. Before fulfilling an order, verify the payment on the server, using the gateway's webhook (`payment.authorized`) or a session lookup with the secret key.
- **Production needs HTTPS** on both the merchant page and the gateway.

## Adapting it to your own site

1. Replace the hard-coded amount and `CUSTOMER_ID` in `server.js` with values from your own order and customer records.
2. Keep session creation on your server. The browser calls only your own `/api/checkout`, then talks to the gateway with the session's `clientSecret`.
3. Replace `thanks.html` with your own confirmation page, and fulfil the order from a server-side verification, not from the redirect.
4. Add your production origin to the merchant's allowed domains, and use a live secret key only in your production environment.
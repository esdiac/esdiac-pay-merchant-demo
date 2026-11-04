import express from 'express';

const { GATEWAY_URL, SECRET_KEY, CUSTOMER_ID, MERCHANT_ORIGIN, PORT = 3001 } = process.env;
console.log('GATEWAY_URL =', JSON.stringify(GATEWAY_URL));
const app = express();
app.use(express.json());
app.use(express.static('public'));

app.post('/api/checkout', async (_req, res) => {
  try {
    const r = await fetch(`${GATEWAY_URL}/v1/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${SECRET_KEY}`,
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({
        amountMinor: 300,
        currency: 'USD',
        customerId: CUSTOMER_ID,
        returnUrl: `${MERCHANT_ORIGIN}/thanks.html`,
        origin: MERCHANT_ORIGIN,
      }),
    });

    const text = await r.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { error: 'Gateway returned non-JSON', status: r.status, body: text.slice(0, 300) }; }

    if (!r.ok || !body.id) return res.status(r.status === 200 ? 502 : r.status).json(body);
    res.json({ id: body.id, clientSecret: body.clientSecret, gatewayUrl: GATEWAY_URL });
  } catch (e) {
    console.error('Session creation failed:', e);
    res.status(502).json({ error: 'Could not reach the gateway', detail: String(e.cause?.code || e.message) });
  }
});
app.listen(PORT, () => console.log(`Merchant demo on ${MERCHANT_ORIGIN}`));
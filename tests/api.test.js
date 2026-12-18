// The AI endpoint's abuse checks, run without any AI key or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/ask.js';

const call = async (headers = {}, body = { prompt: '' }) => {
  const r = { code: 0, body: null, status(c) { this.code = c; return this; }, setHeader() { return this; }, send(b) { this.body = JSON.parse(b); } };
  await handler({ method: 'POST', headers: { host: 'krishione.vercel.app', ...headers }, body }, r);
  return r;
};

test('another website cannot use the AI endpoint from a browser', async () => {
  const r = await call({ origin: 'https://evil.example', 'x-real-ip': '1.1.1.1' });
  assert.equal(r.code, 403);
  const ok = await call({ origin: 'https://krishione.vercel.app', 'x-real-ip': '1.1.1.2' });
  assert.equal(ok.code, 400); // reaches the input checks (empty prompt)
});

test('a broken body is refused cleanly, without a server error', async () => {
  const r = await call({ 'x-real-ip': '1.1.1.3' }, '{not json');
  assert.equal(r.code, 400); assert.equal(r.body.error, 'body');
});

test('one address is slowed down after 60 calls in 10 minutes', async () => {
  let last;
  for (let i = 0; i < 61; i++) last = await call({ 'x-real-ip': '2.2.2.2' });
  assert.equal(last.code, 429);
  assert.equal((await call({ 'x-real-ip': '3.3.3.3' })).code, 400);
});

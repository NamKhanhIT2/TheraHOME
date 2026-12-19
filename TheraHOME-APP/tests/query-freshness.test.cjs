// When the app may reuse a customer's own rows instead of asking the server
// again (src/lib/queryFreshness.ts). Too eager and every return to the app
// burns log quota; too lazy and support activates a device the customer
// cannot see.
const test = require('node:test');
const assert = require('node:assert/strict');
const { QueryClient, QueryObserver, focusManager } = require('@tanstack/react-query');
const { loadModule } = require('./call-test-helpers.cjs');

const localDate = loadModule('src/lib/localDate.ts', {});
const fresh = loadModule('src/lib/queryFreshness.ts', { '@/lib/localDate': localDate });
const { OWN_DATA_FRESH_MS, ownDataStaleTime, ownListStaleTime } = fresh;
const { freshMs } = fresh.__test;

const at = (...args) => new Date(2026, 11, ...args).getTime();

test('rows read minutes ago today are reused', () => {
  assert.equal(freshMs(at(19, 10, 0), at(19, 10, 4), at(19, 9, 0)), OWN_DATA_FRESH_MS);
});

test('rows from the disk copy are never trusted: a force-quit always asks again', () => {
  assert.equal(freshMs(at(19, 9, 58), at(19, 10, 0), at(19, 9, 59)), 0);
});

test('a new calendar day asks again even one minute later', () => {
  assert.equal(freshMs(at(19, 23, 59, 30), at(20, 0, 0, 30), at(19, 9, 0)), 0);
});

/** Mounts a query the way a screen does and counts trips to the server. */
async function reads(staleTime, data, then) {
  const client = new QueryClient();
  let count = 0;
  const options = { queryKey: ['x'], queryFn: async () => { count += 1; return data; }, staleTime };
  const stop = new QueryObserver(client, options).subscribe(() => {});
  client.mount();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  await settle();
  await then({ client, settle });
  await settle();
  stop();
  client.unmount();
  client.clear();
  focusManager.setFocused(undefined);
  return count;
}

const leaveAndReturn = async ({ settle }) => {
  focusManager.setFocused(false);
  await settle();
  focusManager.setFocused(true);
};

test('leaving and coming straight back does not read again', async () => {
  assert.equal(await reads(ownDataStaleTime, { a: 1 }, leaveAndReturn), 1);
});

test('the default still does, which chat, calls and notifications rely on', async () => {
  assert.equal(await reads(undefined, { a: 1 }, leaveAndReturn), 2);
});

test('finishing a day, logging pain or water still refreshes at once', async () => {
  assert.equal(await reads(ownDataStaleTime, { a: 1 }, ({ client }) => client.invalidateQueries({ queryKey: ['x'] })), 2);
});

test('a customer with no device yet sees it the moment support activates one', async () => {
  assert.equal(await reads(ownListStaleTime, [], leaveAndReturn), 2);
  assert.equal(await reads(ownListStaleTime, [{ id: 1 }], leaveAndReturn), 1);
});

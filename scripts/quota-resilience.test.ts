import assert from 'node:assert/strict';
import Module from 'node:module';
const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
const originalLoad = loader._load;
let rejectAuth = false;
loader._load = function(request, ...args) {
  if (request === '@/auth') return { auth: async () => { if (rejectAuth) throw new Error('session lookup unavailable'); return null; } };
  if (request === '@/lib/pricing/entitlements') return { getEntitlements: () => { throw new Error('anonymous requests must not read entitlements'); } };
  if (request === '@/lib/ad-reward') return { rewardedAdUnit: () => undefined };
  if (request === '@/lib/pricing/quota') return { canEarnAdReward: () => false, describeQuota: () => '' };
  return originalLoad.call(this, request, ...args);
};
async function main() {
  try {
    const { GET } = require('../src/app/api/quota/route');
    const anonymous = await GET();
    assert.equal(anonymous.status, 200);
    assert.equal((await anonymous.json()).signedIn, false);
    rejectAuth = true;
    const originalError = console.error;
    console.error = () => {};
    try {
      const failed = await GET();
      assert.equal(failed.status, 500);
      assert.deepEqual(await failed.json(), { error: 'Failed to load quota' });
    } finally { console.error = originalError; }
    console.log('Quota anonymous and authentication failure checks passed');
  } finally { loader._load = originalLoad; }
}
void main().catch(error => { console.error(error); process.exitCode = 1; });

// Lets the scan in, and nobody else, without any stored password: GitHub signs a short-lived identity
// token for each run, saying which repository, branch and workflow it belongs to. This checks the signature and those details.
const ISSUER = 'https://token.actions.githubusercontent.com';
const REPOSITORY = 'ee-job-il/ee-job-il.github.io';
const EXPECTED = {iss: ISSUER, aud: 'eejobil-push', repository: REPOSITORY, ref: 'refs/heads/main', workflow_ref: `${REPOSITORY}/.github/workflows/scan.yml@refs/heads/main`};
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const parse = s => JSON.parse(new TextDecoder().decode(bytes(s)));

export async function isScanRun(token, now = Date.now()) {
  try {
    const [head, body, signature, extra] = token.split('.');
    if (!signature || extra !== undefined) return false;
    const header = parse(head), claims = parse(body);
    if (header.alg !== 'RS256' || Object.entries(EXPECTED).some(([name, value]) => claims[name] !== value)) return false;
    // A minute of tolerance for clocks that differ slightly.
    if (!(claims.exp * 1000 > now - 60000) || claims.nbf * 1000 > now + 60000) return false;
    const r = await fetch(ISSUER + '/.well-known/jwks', {signal: AbortSignal.timeout(10000)});
    const jwk = r.ok && (await r.json()).keys.find(k => k.kid === header.kid && k.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', {kty: 'RSA', n: jwk.n, e: jwk.e}, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), new TextEncoder().encode(head + '.' + body));
  } catch { return false; }
}

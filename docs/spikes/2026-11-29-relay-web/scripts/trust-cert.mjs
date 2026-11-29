// `node --import` preload: trusts the certificate in SPIKE_TRUST_CERT in this process only.
// The test gateway serves its leaf without its CA, so the leaf is a partial-chain anchor; other
// certificates are verified as usual, and a caller that passes its own `ca` keeps it.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";

const tls = NodeModule.createRequire(import.meta.url)("node:tls");
const extra = NodeFS.readFileSync(process.env.SPIKE_TRUST_CERT, "utf8");
const ca = [...tls.rootCertificates, extra];
const createSecureContext = tls.createSecureContext;
tls.createSecureContext = (options = {}) =>
  createSecureContext({ ...options, ca: options.ca ?? ca, allowPartialTrustChain: true });

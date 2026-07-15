// ============================================================
// Module 3: SSL Security Verification
// Purpose: Check website security configuration
//
// Primary method: connect directly to the target's TLS socket and read
// the live certificate off the handshake (Node's `tls` module). This is
// both more accurate (crt.sh serves Certificate Transparency log entries,
// which can lag behind or include long-superseded certs) and far more
// reliable, since it doesn't depend on any third-party service's uptime.
// crt.sh has a well-documented history of extended outages/502s, which
// previously caused this module to silently degrade to "info unavailable"
// for every single scan whenever crt.sh was struggling — a systemic
// false-blank bug, not a per-domain issue.
// ============================================================

import tls from 'node:tls';
import { SSLInfo, RiskLevel } from '@/types';

const CONNECT_TIMEOUT_MS = 7000;

export async function checkSSL(url: string): Promise<SSLInfo> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
  } catch {
    return noSSLResult('Invalid URL');
  }

  const isHttps = parsedUrl.protocol === 'https:';
  if (!isHttps) {
    return {
      hasSSL: false,
      isValid: false,
      expiryDate: null,
      issuer: null,
      daysUntilExpiry: null,
      riskLevel: 'high_risk',
      error: 'Site uses HTTP – no SSL/TLS encryption',
    };
  }

  const domain = parsedUrl.hostname;

  // Primary: read the certificate directly off a real TLS handshake.
  const direct = await fetchCertViaTls(domain);
  if (direct) return direct;

  // Fallback: if the direct socket connection itself fails (e.g. the host
  // blocks raw TLS probes but still serves HTTPS through some intermediary,
  // or our outbound network briefly hiccups), at least confirm SSL is
  // present via a normal HTTPS fetch rather than reporting nothing at all.
  try {
    const res = await fetch(`https://${domain}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok || res.status < 500) {
      return {
        hasSSL: true,
        isValid: true,
        expiryDate: null,
        issuer: null,
        daysUntilExpiry: null,
        riskLevel: 'low_risk',
        error: 'SSL present but detailed certificate info unavailable',
      };
    }
    return noSSLResult('HTTPS connection unsuccessful');
  } catch {
    return noSSLResult('HTTPS connection failed');
  }
}

function fetchCertViaTls(domain: string): Promise<SSLInfo | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: SSLInfo | null) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        /* no-op */
      }
      resolve(result);
    };

    const socket = tls.connect(
      {
        host: domain,
        port: 443,
        servername: domain, // SNI — required for hosts serving multiple certs per IP
        timeout: CONNECT_TIMEOUT_MS,
        rejectUnauthorized: false, // we want to inspect the cert even if untrusted/self-signed/expired
      },
      () => {
        try {
          const cert = socket.getPeerCertificate(false);
          if (!cert || Object.keys(cert).length === 0) {
            finish(null);
            return;
          }

          const now = new Date();
          const expiryDate = cert.valid_to ? new Date(cert.valid_to).toISOString() : null;
          const notBefore = cert.valid_from ? new Date(cert.valid_from) : null;
          const daysUntilExpiry = expiryDate
            ? Math.floor((new Date(expiryDate).getTime() - now.getTime()) / 86_400_000)
            : null;

          const isNotYetValid = notBefore ? notBefore > now : false;
          const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
          // socket.authorized is false for self-signed / untrusted-CA / hostname-mismatch
          // certs (we set rejectUnauthorized:false specifically so we can still inspect
          // and report on these rather than getting a bare connection error).
          const isValid = socket.authorized && !isExpired && !isNotYetValid;

          const issuer = parseIssuerName(cert.issuer);
          const riskLevel = assessSSLRisk(daysUntilExpiry, isValid);

          let error: string | undefined;
          if (isExpired) error = 'SSL certificate has expired';
          else if (isNotYetValid) error = 'SSL certificate is not yet valid';
          else if (!socket.authorized) {
            error = `Certificate not trusted: ${socket.authorizationError ?? 'unknown reason'}`;
          }

          finish({
            hasSSL: true,
            isValid,
            expiryDate,
            issuer,
            daysUntilExpiry,
            riskLevel,
            ...(error ? { error } : {}),
          });
        } catch {
          finish(null);
        }
      }
    );

    socket.on('timeout', () => finish(null));
    socket.on('error', () => finish(null));
  });
}

function parseIssuerName(
  issuer: { O?: string | string[]; CN?: string | string[] } | undefined
): string | null {
  if (!issuer) return null;
  const org = Array.isArray(issuer.O) ? issuer.O[0] : issuer.O;
  if (org) return org;
  const cn = Array.isArray(issuer.CN) ? issuer.CN[0] : issuer.CN;
  return cn ?? null;
}

function assessSSLRisk(daysUntilExpiry: number | null, isValid: boolean): RiskLevel {
  if (!isValid) return 'high_risk';
  if (daysUntilExpiry === null) return 'low_risk';
  if (daysUntilExpiry < 14) return 'high_risk';
  if (daysUntilExpiry < 30) return 'suspicious';
  if (daysUntilExpiry < 60) return 'low_risk';
  return 'safe';
}

function noSSLResult(error: string): SSLInfo {
  return {
    hasSSL: false,
    isValid: false,
    expiryDate: null,
    issuer: null,
    daysUntilExpiry: null,
    riskLevel: 'high_risk',
    error,
  };
}

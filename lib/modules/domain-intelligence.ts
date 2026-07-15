// ============================================================
// Module 2: Domain Intelligence Module
// Purpose: Analyze domain-related trust indicators
// ============================================================

import net from 'node:net';
import { DomainIntelligence, RiskLevel } from '@/types';

export async function analyzeDomain(domain: string): Promise<DomainIntelligence> {
  const cleanDomain = domain.replace(/^www\./, '');

  // Try multiple sources in order, since availability varies by TLD/registry.
  // Sources 1-2 are RDAP over HTTPS; source 3 is raw WHOIS over TCP port 43 —
  // a different transport entirely, so it keeps working even if rdap.org or
  // the IANA bootstrap host are rate-limiting/blocking cloud-provider IP
  // ranges (a common anti-abuse measure that can make every HTTP-based
  // lookup fail at once for a serverless deployment, even though nothing is
  // wrong with the target domain itself).
  const sources: { name: string; run: () => Promise<RawRdap | RawWhois | null> }[] = [
    { name: 'rdap.org', run: () => fetchViaRdapOrg(cleanDomain) },
    { name: 'IANA RDAP bootstrap', run: () => fetchViaIanaBootstrap(cleanDomain) },
    { name: 'WHOIS (port 43)', run: () => fetchViaWhois(cleanDomain) },
  ];

  const failureReasons: string[] = [];

  for (const source of sources) {
    try {
      const data = await source.run();
      if (data) {
        return 'raw' in data
          ? buildResultFromWhois(cleanDomain, data)
          : buildResult(cleanDomain, data);
      }
      failureReasons.push(`${source.name}: no data`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      failureReasons.push(`${source.name}: ${reason}`);
    }
  }

  // Surfaced in server logs (e.g. Vercel function logs) so a systemic
  // failure across all three sources is diagnosable instead of silently
  // showing "Unknown" to every user with no trace of why.
  console.error(
    `[domain-intelligence] All sources failed for "${cleanDomain}": ${failureReasons.join(' | ')}`
  );

  return buildFallback(cleanDomain, `Domain registration data unavailable from all sources (${failureReasons.join('; ')})`);
}

async function fetchViaRdapOrg(domain: string): Promise<RawRdap | null> {
  const res = await fetch(`https://rdap.org/domain/${domain}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return null;
  return res.json();
}

async function fetchViaIanaBootstrap(domain: string): Promise<RawRdap | null> {
  const tld = domain.split('.').pop();
  if (!tld) return null;

  // IANA's RDAP bootstrap registry maps TLDs to their authoritative RDAP servers
  const bootstrapRes = await fetch(
    'https://data.iana.org/rdap/dns.json',
    { signal: AbortSignal.timeout(6000) }
  );
  if (!bootstrapRes.ok) return null;
  const bootstrap = await bootstrapRes.json();

  const entry = (bootstrap.services as [string[], string[]][]).find(
    ([tlds]) => tlds.includes(tld)
  );
  const serverBase = entry?.[1]?.[0];
  if (!serverBase) return null;

  const res = await fetch(`${serverBase.replace(/\/$/, '')}/domain/${domain}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return null;
  return res.json();
}

interface RawWhois {
  raw: string;
}

// Public IANA-assigned WHOIS servers for the TLDs most relevant to Indian
// internship/company sites. IANA's own WHOIS (whois.iana.org) can answer
// "which server handles this TLD" for anything not listed here, so this
// list only needs to cover the common cases directly to save a round trip.
const TLD_WHOIS_SERVERS: Record<string, string> = {
  com: 'whois.verisign-grs.com',
  net: 'whois.verisign-grs.com',
  org: 'whois.pir.org',
  in: 'whois.registry.in',
  co: 'whois.nic.co',
  io: 'whois.nic.io',
  info: 'whois.nic.info',
};

async function fetchViaWhois(domain: string): Promise<RawWhois | null> {
  const tld = domain.split('.').pop();
  if (!tld) return null;

  let server = TLD_WHOIS_SERVERS[tld];
  if (!server) {
    // Ask IANA which WHOIS server is authoritative for this TLD.
    const ianaResponse = await whoisQuery('whois.iana.org', tld, 5000);
    const match = ianaResponse.match(/refer:\s*(\S+)/i);
    if (!match) return null;
    server = match[1];
  }

  const response = await whoisQuery(server, domain, 6000);
  if (!response || response.trim().length === 0) return null;

  // A thin/no-data response is common for a registrar referral without a
  // direct answer — treat it as "no data" so the caller moves on rather
  // than parsing garbage.
  if (/no match|not found|no data found|no entries found/i.test(response) && response.length < 300) {
    return null;
  }

  return { raw: response };
}

function whoisQuery(server: string, query: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: server, port: 43 });
    let data = '';
    let settled = false;

    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      fn();
    };

    socket.setTimeout(timeoutMs);
    socket.on('connect', () => socket.write(`${query}\r\n`));
    socket.on('data', (chunk) => (data += chunk.toString('utf8')));
    socket.on('end', () => done(() => resolve(data)));
    socket.on('close', () => done(() => resolve(data)));
    socket.on('timeout', () => done(() => reject(new Error('WHOIS query timed out'))));
    socket.on('error', (err) => done(() => reject(err)));
  });
}

function buildResultFromWhois(cleanDomain: string, { raw }: RawWhois): DomainIntelligence {
  const registrationDate = extractWhoisDate(raw, [
    'Creation Date',
    'Domain Registration Date',
    'created',
    'Registered on',
  ]);
  const expiryDate = extractWhoisDate(raw, [
    'Registry Expiry Date',
    'Expiration Date',
    'Domain Expiration Date',
    'paid-till',
    'Registry Expiration Date',
  ]);
  const registrarMatch = raw.match(/Registrar:\s*(.+)/i);
  const registrar = registrarMatch ? registrarMatch[1].trim() : null;

  const ageInDays = registrationDate ? daysBetween(new Date(registrationDate), new Date()) : null;
  const domainLifetimeDays =
    registrationDate && expiryDate
      ? daysBetween(new Date(registrationDate), new Date(expiryDate))
      : null;

  const { riskLevel, riskReasons } = assessDomainRisk(ageInDays, domainLifetimeDays, registrationDate);

  return {
    domain: cleanDomain,
    registrationDate,
    expiryDate,
    ageInDays,
    registrar,
    domainLifetimeDays,
    riskLevel,
    riskReasons,
  };
}

function extractWhoisDate(raw: string, labels: string[]): string | null {
  for (const label of labels) {
    const re = new RegExp(`${label}:\\s*(.+)`, 'i');
    const match = raw.match(re);
    if (match) {
      const parsed = new Date(match[1].trim());
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
  }
  return null;
}

interface RawRdap {
  events?: { eventAction?: string; eventDate?: string }[];
  entities?: {
    roles?: string[];
    handle?: string;
    vcardArray?: [string, [string, ...unknown[]][]];
  }[];
}

function buildResult(cleanDomain: string, data: RawRdap): DomainIntelligence {
  // Extract events
  const events: Record<string, string> = {};
  if (Array.isArray(data.events)) {
    for (const ev of data.events) {
      if (ev.eventAction && ev.eventDate) {
        events[ev.eventAction] = ev.eventDate;
      }
    }
  }

  const registrationDate = events['registration'] ?? null;
  const expiryDate = events['expiration'] ?? events['expiry'] ?? null;

  const ageInDays = registrationDate
    ? daysBetween(new Date(registrationDate), new Date())
    : null;

  const domainLifetimeDays =
    registrationDate && expiryDate
      ? daysBetween(new Date(registrationDate), new Date(expiryDate))
      : null;

  // Registrar
  const registrarEntity = data.entities?.find((e) => e.roles?.includes('registrar'));
  const registrar =
    registrarEntity?.vcardArray?.[1]?.find((v) => v[0] === 'fn')?.[3] as
      | string
      | undefined ??
    registrarEntity?.handle ??
    null;

  const { riskLevel, riskReasons } = assessDomainRisk(
    ageInDays,
    domainLifetimeDays,
    registrationDate
  );

  return {
    domain: cleanDomain,
    registrationDate,
    expiryDate,
    ageInDays,
    registrar,
    domainLifetimeDays,
    riskLevel,
    riskReasons,
  };
}

// ── Risk Assessment ───────────────────────────────────────────

function assessDomainRisk(
  ageInDays: number | null,
  lifetimeDays: number | null,
  registrationDate: string | null
): { riskLevel: RiskLevel; riskReasons: string[] } {
  const reasons: string[] = [];

  if (ageInDays === null) {
    reasons.push('Domain age could not be determined');
    return { riskLevel: 'suspicious', riskReasons: reasons };
  }

  if (ageInDays < 30) {
    reasons.push(`Domain is only ${ageInDays} days old – very new`);
  } else if (ageInDays < 90) {
    reasons.push(`Domain is less than 3 months old (${ageInDays} days)`);
  } else if (ageInDays < 365) {
    reasons.push(`Domain is less than 1 year old (${ageInDays} days)`);
  }

  if (lifetimeDays !== null && lifetimeDays < 365) {
    reasons.push(
      `Very short registration period: ${lifetimeDays} days – typical of throwaway domains`
    );
  }

  if (registrationDate) {
    const regYear = new Date(registrationDate).getFullYear();
    const currentYear = new Date().getFullYear();
    if (currentYear - regYear <= 0) {
      reasons.push('Domain registered this year');
    }
  }

  const risk: RiskLevel =
    ageInDays < 30
      ? 'high_risk'
      : ageInDays < 90
      ? 'suspicious'
      : ageInDays < 365
      ? 'low_risk'
      : 'safe';

  return { riskLevel: risk, riskReasons: reasons };
}

function buildFallback(domain: string, error: string): DomainIntelligence {
  return {
    domain,
    registrationDate: null,
    expiryDate: null,
    ageInDays: null,
    registrar: null,
    domainLifetimeDays: null,
    riskLevel: 'suspicious',
    riskReasons: ['Could not retrieve domain registration data'],
    error,
  };
}

function daysBetween(a: Date, b: Date): number {
  return Math.floor(Math.abs(b.getTime() - a.getTime()) / 86_400_000);
}

#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = 3154;
const DATA_FILE = path.join(__dirname, 'data', 'store.json');

// ─── Seed Data ─────────────────────────────────────────────────────────────────
const SEED = {
  company: {
    name: 'Hargrove Construction Group',
    contact: 'Diane Hargrove',
    email: 'diane@hargrove-cg.com',
  },
  projects: [
    { id: 'proj-001', name: 'Riverside Commons Phase 2', status: 'active', client: 'Meridian Properties LLC', startDate: '2026-02-01', endDate: '2026-10-31' },
    { id: 'proj-002', name: 'Lakewood Office Retrofit', status: 'active', client: 'Lakewood Holdings', startDate: '2026-03-15', endDate: '2026-07-31' },
  ],
  vendors: [
    {
      id: 'vnd-001',
      name: 'Pacific Electrical Services',
      contact: 'Mark Raines',
      email: 'mark@pacelec.com',
      phone: '503-555-0192',
      trade: 'Electrical',
      projects: ['proj-001'],
      intakeToken: 'pacelec-demo',
    },
    {
      id: 'vnd-002',
      name: 'Summit Plumbing Co.',
      contact: 'Lisa Tran',
      email: 'lisa@summitplumb.com',
      phone: '503-555-0347',
      trade: 'Plumbing',
      projects: ['proj-001', 'proj-002'],
      intakeToken: 'summit-demo',
    },
    {
      id: 'vnd-003',
      name: 'Cascade Concrete & Masonry',
      contact: 'Derek Cole',
      email: 'derek@cascademason.com',
      phone: '971-555-0811',
      trade: 'Concrete / Masonry',
      projects: ['proj-001'],
      intakeToken: 'cascade-demo',
    },
    {
      id: 'vnd-004',
      name: 'NW Framing Solutions',
      contact: 'Tom Nguyen',
      email: 'tom@nwframing.com',
      phone: '971-555-0445',
      trade: 'Framing',
      projects: ['proj-002'],
      intakeToken: 'nwframing-demo',
    },
  ],
  cois: [
    {
      id: 'coi-001',
      vendorId: 'vnd-001',
      carrier: 'Liberty Mutual',
      policyNumber: 'LM-441892-GL',
      coverageType: 'General Liability',
      limitPerOccurrence: 1000000,
      limitAggregate: 2000000,
      effectiveDate: '2026-01-01',
      expirationDate: '2026-12-31',
      holderId: 'Hargrove Construction Group',
      additionalInsured: true,
      waiverOfSubrogation: true,
      submittedAt: '2026-01-15T10:22:00Z',
    },
    {
      id: 'coi-002',
      vendorId: 'vnd-001',
      carrier: 'Travelers',
      policyNumber: 'TRV-88172-WC',
      coverageType: "Workers' Compensation",
      limitPerOccurrence: 500000,
      limitAggregate: 500000,
      effectiveDate: '2026-01-01',
      expirationDate: '2026-12-31',
      holderId: 'Hargrove Construction Group',
      additionalInsured: false,
      waiverOfSubrogation: true,
      submittedAt: '2026-01-15T10:22:00Z',
    },
    {
      id: 'coi-003',
      vendorId: 'vnd-002',
      carrier: 'Hartford Fire',
      policyNumber: 'HF-229034-GL',
      coverageType: 'General Liability',
      limitPerOccurrence: 1000000,
      limitAggregate: 2000000,
      effectiveDate: '2025-04-01',
      expirationDate: '2026-03-31',   // EXPIRED — 26 days ago
      holderId: 'Hargrove Construction Group',
      additionalInsured: true,
      waiverOfSubrogation: false,
      submittedAt: '2025-04-02T09:00:00Z',
    },
    // Summit WC — expiring soon (in 12 days)
    {
      id: 'coi-004',
      vendorId: 'vnd-002',
      carrier: 'Zurich',
      policyNumber: 'ZUR-991122-WC',
      coverageType: "Workers' Compensation",
      limitPerOccurrence: 500000,
      limitAggregate: 500000,
      effectiveDate: '2025-05-08',
      expirationDate: '2026-05-08',   // expiring in ~12 days from Apr 26
      holderId: 'Hargrove Construction Group',
      additionalInsured: false,
      waiverOfSubrogation: true,
      submittedAt: '2025-05-09T14:00:00Z',
    },
    {
      id: 'coi-005',
      vendorId: 'vnd-003',
      carrier: 'CNA',
      policyNumber: 'CNA-554481-GL',
      coverageType: 'General Liability',
      limitPerOccurrence: 2000000,
      limitAggregate: 4000000,
      effectiveDate: '2026-02-15',
      expirationDate: '2027-02-14',
      holderId: 'Hargrove Construction Group',
      additionalInsured: true,
      waiverOfSubrogation: true,
      submittedAt: '2026-02-16T11:30:00Z',
    },
    {
      id: 'coi-006',
      vendorId: 'vnd-003',
      carrier: 'CNA',
      policyNumber: 'CNA-554481-WC',
      coverageType: "Workers' Compensation",
      limitPerOccurrence: 1000000,
      limitAggregate: 1000000,
      effectiveDate: '2026-02-15',
      expirationDate: '2027-02-14',
      holderId: 'Hargrove Construction Group',
      additionalInsured: false,
      waiverOfSubrogation: true,
      submittedAt: '2026-02-16T11:30:00Z',
    },
    // NW Framing — no COI on file (non-compliant)
  ],
  waitlist: [],
};

// ─── Store ─────────────────────────────────────────────────────────────────────
function loadStore() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    fs.writeFileSync(DATA_FILE, JSON.stringify(SEED, null, 2));
    return JSON.parse(JSON.stringify(SEED));
  }
}

function saveStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

// ─── Compliance Engine ─────────────────────────────────────────────────────────
function daysUntil(dateStr) {
  return Math.ceil((new Date(dateStr) - Date.now()) / 86400000);
}

function vendorCompliance(vendor, cois) {
  const vendorCois = cois.filter(c => c.vendorId === vendor.id);
  const today = new Date().toISOString().slice(0, 10);

  const glCois = vendorCois.filter(c => c.coverageType === 'General Liability');
  const wcCois = vendorCois.filter(c => c.coverageType === "Workers' Compensation");

  const activeGL = glCois.filter(c => c.expirationDate >= today);
  const activeWC = wcCois.filter(c => c.expirationDate >= today);

  const issues = [];
  let status = 'compliant';

  if (glCois.length === 0) {
    issues.push({ type: 'missing', coverage: 'General Liability', message: 'No GL certificate on file' });
    status = 'non-compliant';
  } else if (activeGL.length === 0) {
    const latest = glCois.sort((a, b) => b.expirationDate.localeCompare(a.expirationDate))[0];
    const d = daysUntil(latest.expirationDate);
    issues.push({ type: 'expired', coverage: 'General Liability', message: `GL expired ${Math.abs(d)} days ago`, expiredDate: latest.expirationDate });
    status = 'non-compliant';
  } else {
    const soonest = activeGL.sort((a, b) => a.expirationDate.localeCompare(b.expirationDate))[0];
    const d = daysUntil(soonest.expirationDate);
    if (d <= 30) {
      issues.push({ type: 'expiring-soon', coverage: 'General Liability', message: `GL expires in ${d} days`, expiresDate: soonest.expirationDate });
      if (status === 'compliant') status = 'expiring-soon';
    }
  }

  if (wcCois.length === 0) {
    issues.push({ type: 'missing', coverage: "Workers' Compensation", message: 'No WC certificate on file' });
    status = 'non-compliant';
  } else if (activeWC.length === 0) {
    const latest = wcCois.sort((a, b) => b.expirationDate.localeCompare(a.expirationDate))[0];
    const d = daysUntil(latest.expirationDate);
    issues.push({ type: 'expired', coverage: "Workers' Compensation", message: `WC expired ${Math.abs(d)} days ago`, expiredDate: latest.expirationDate });
    status = 'non-compliant';
  } else {
    const soonest = activeWC.sort((a, b) => a.expirationDate.localeCompare(b.expirationDate))[0];
    const d = daysUntil(soonest.expirationDate);
    if (d <= 30) {
      issues.push({ type: 'expiring-soon', coverage: "Workers' Compensation", message: `WC expires in ${d} days`, expiresDate: soonest.expirationDate });
      if (status === 'compliant') status = 'expiring-soon';
    }
  }

  const glNoAI = activeGL.length > 0 && !activeGL.some(c => c.additionalInsured);
  if (glNoAI) {
    issues.push({ type: 'missing-ai', coverage: 'General Liability', message: 'Additional Insured endorsement not confirmed' });
    if (status === 'compliant') status = 'expiring-soon';
  }

  const activeCois = vendorCois.filter(c => c.expirationDate >= today);
  const nextExpiry = activeCois.length > 0
    ? activeCois.sort((a, b) => a.expirationDate.localeCompare(b.expirationDate))[0].expirationDate
    : null;

  return { status, issues, vendorCois, nextExpiry, daysUntilNextExpiry: nextExpiry ? daysUntil(nextExpiry) : null };
}

function buildComplianceReport(store) {
  const summary = store.vendors.map(v => {
    const comp = vendorCompliance(v, store.cois);
    return { ...v, compliance: comp };
  });

  const nonCompliant = summary.filter(v => v.compliance.status === 'non-compliant');
  const expiringSoon = summary.filter(v => v.compliance.status === 'expiring-soon');
  const compliant = summary.filter(v => v.compliance.status === 'compliant');

  const riskLevel = nonCompliant.length > 0 ? 'high' : expiringSoon.length > 0 ? 'medium' : 'low';

  return { summary, nonCompliant, expiringSoon, compliant, riskLevel };
}

function buildFollowUpEmail(vendor, issues, company) {
  const issueLines = issues.map(i => `  • ${i.message}`).join('\n');
  return `Subject: URGENT: Certificate of Insurance Required – ${company.name}

Dear ${vendor.contact},

We are writing regarding the insurance certificates on file for ${vendor.name} as a vendor/subcontractor for ${company.name}.

Our records indicate the following compliance issues that must be resolved before work may continue on active projects:

${issueLines}

To remain eligible to work on active job sites, please have your insurance broker send an updated Certificate of Insurance (ACORD 25 form) to:

  ${company.contact}
  ${company.email}

Requirements:
  • General Liability: $1,000,000 per occurrence / $2,000,000 aggregate
  • Workers' Compensation: $500,000 per occurrence
  • ${company.name} named as Additional Insured on GL policy
  • Waiver of Subrogation on WC policy

Please note: failure to provide compliant certificates within 5 business days may result in suspension from active job sites and withholding of payment per our subcontract agreement.

If you have already renewed your policies, please forward the updated COI at your earliest convenience.

Sincerely,
${company.contact}
${company.name}`;
}

// ─── HTTP Server ───────────────────────────────────────────────────────────────
function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => data += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(data)); } catch { resolve({}); }
    });
  });
}

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(body);
}

function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
    res.end(content);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST', 'Access-Control-Allow-Headers': 'Content-Type' });
    return res.end();
  }

  // ── API Routes ──
  if (pathname.startsWith('/api/')) {
    const store = loadStore();

    // GET /api/state — full workspace state with compliance report
    if (req.method === 'GET' && pathname === '/api/state') {
      const report = buildComplianceReport(store);
      return sendJSON(res, 200, { ...store, complianceReport: report });
    }

    // GET /api/intake-by-token — vendor submission portal
    if (req.method === 'GET' && pathname === '/api/intake-by-token') {
      const token = url.searchParams.get('token');
      const vendor = store.vendors.find(v => v.intakeToken === token);
      if (!vendor) return sendJSON(res, 404, { error: 'Token not found' });
      const comp = vendorCompliance(vendor, store.cois);
      const projects = store.projects.filter(p => vendor.projects.includes(p.id));
      return sendJSON(res, 200, {
        vendor: { id: vendor.id, name: vendor.name, contact: vendor.contact, trade: vendor.trade },
        projects,
        company: store.company,
        compliance: comp,
        requirements: {
          glMinPerOccurrence: 1000000,
          glMinAggregate: 2000000,
          wcMinPerOccurrence: 500000,
          requiresAdditionalInsured: true,
          requiresWaiverOfSubrogation: true,
        },
      });
    }

    // POST /api/intake-submit — vendor submits updated COI data
    if (req.method === 'POST' && pathname === '/api/intake-submit') {
      const body = await parseBody(req);
      const { token, carrier, policyNumber, coverageType, limitPerOccurrence, limitAggregate, effectiveDate, expirationDate, additionalInsured, waiverOfSubrogation } = body;
      const vendor = store.vendors.find(v => v.intakeToken === token);
      if (!vendor) return sendJSON(res, 404, { error: 'Token not found' });
      const newCoi = {
        id: `coi-${crypto.randomBytes(4).toString('hex')}`,
        vendorId: vendor.id,
        carrier: carrier || 'Unknown',
        policyNumber: policyNumber || 'N/A',
        coverageType: coverageType || 'General Liability',
        limitPerOccurrence: Number(limitPerOccurrence) || 1000000,
        limitAggregate: Number(limitAggregate) || 2000000,
        effectiveDate: effectiveDate || new Date().toISOString().slice(0, 10),
        expirationDate: expirationDate || '',
        holderId: store.company.name,
        additionalInsured: !!additionalInsured,
        waiverOfSubrogation: !!waiverOfSubrogation,
        submittedAt: new Date().toISOString(),
        source: 'vendor-portal',
      };
      store.cois.push(newCoi);
      saveStore(store);
      const comp = vendorCompliance(vendor, store.cois);
      return sendJSON(res, 200, { ok: true, coi: newCoi, newComplianceStatus: comp.status });
    }

    // GET /api/follow-up-email — draft follow-up for a vendor
    if (req.method === 'GET' && pathname === '/api/follow-up-email') {
      const vendorId = url.searchParams.get('vendorId');
      const vendor = store.vendors.find(v => v.id === vendorId);
      if (!vendor) return sendJSON(res, 404, { error: 'Vendor not found' });
      const comp = vendorCompliance(vendor, store.cois);
      const email = buildFollowUpEmail(vendor, comp.issues, store.company);
      return sendJSON(res, 200, { email, vendor: vendor.name, issueCount: comp.issues.length });
    }

    // POST /api/vendor — add a vendor
    if (req.method === 'POST' && pathname === '/api/vendor') {
      const body = await parseBody(req);
      const { name, contact, email, phone, trade, projectIds } = body;
      if (!name) return sendJSON(res, 400, { error: 'name required' });
      const vendor = {
        id: `vnd-${crypto.randomBytes(4).toString('hex')}`,
        name, contact: contact || '', email: email || '', phone: phone || '', trade: trade || '',
        projects: projectIds || [],
        intakeToken: crypto.randomBytes(8).toString('hex'),
      };
      store.vendors.push(vendor);
      saveStore(store);
      return sendJSON(res, 200, { ok: true, vendor });
    }

    // POST /api/waitlist
    if (req.method === 'POST' && pathname === '/api/waitlist') {
      const body = await parseBody(req);
      const { email, name, company } = body;
      if (!email) return sendJSON(res, 400, { error: 'email required' });
      store.waitlist = store.waitlist || [];
      store.waitlist.push({ email, name, company, joinedAt: new Date().toISOString() });
      saveStore(store);
      return sendJSON(res, 200, { ok: true, position: store.waitlist.length });
    }

    return sendJSON(res, 404, { error: 'Unknown API route' });
  }

  // ── Static Files ──
  if (pathname === '/' || pathname === '/index.html') return serveStatic(res, path.join(__dirname, 'public', 'index.html'));
  if (pathname.startsWith('/intake')) return serveStatic(res, path.join(__dirname, 'public', 'index.html'));
  return serveStatic(res, path.join(__dirname, 'public', pathname));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`COICheck running on http://localhost:${PORT}`);
  console.log(`API state: http://localhost:${PORT}/api/state`);
  console.log(`Vendor intake demo: http://localhost:${PORT}/api/intake-by-token?token=summit-demo`);
});

import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const TEST_PORT = 5099;
process.env.PORT = String(TEST_PORT);
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/ishsys_crm_test';
process.env.JWT_SECRET = 'test-secret-key';

const BASE = `http://localhost:${TEST_PORT}/api`;

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  return { status: res.status, data };
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();

  // Start server
  await import('../src/index.js');
  await new Promise((r) => setTimeout(r, 1500));

  try {
    // 1. Health check
    const health = await req('/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.database, 'connected');

    // 2. Unauthenticated access blocked
    const unauth = await req('/leads');
    assert.equal(unauth.status, 401);

    // 3. Verify /api/auth/setup is disabled & seed Admin directly in DB
    const setupBlocked = await req('/auth/setup', {
      method: 'POST',
      body: { name: 'Hacker', email: 'hack@ishsys.test', password: 'password123' },
    });
    assert.equal(setupBlocked.status, 404);

    const { default: User } = await import('../src/models/User.js');
    await User.create({
      name: 'Test Admin',
      email: 'admin@ishsys.test',
      password: 'password123',
      role: 'admin',
      isActive: true,
    });

    const adminLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'admin@ishsys.test', password: 'password123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;
    assert.ok(adminToken);

    // 4. Create Sales Executive (even if role: 'admin' is passed, it must force 'executive')
    const execRes = await req('/users', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Rahul Sales',
        email: 'rahul@ishsys.test',
        password: 'password123',
        role: 'admin',
        commissionRate: 10,
      },
    });
    assert.equal(execRes.status, 201);
    assert.equal(execRes.data.user.role, 'executive');
    const execId = execRes.data.user.id;

    // 5. Login as Executive & verify RBAC on admin route
    const execLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'rahul@ishsys.test', password: 'password123' },
    });
    assert.equal(execLogin.status, 200);
    const execToken = execLogin.data.token;

    const forbidden = await req('/users/team', { token: execToken });
    assert.equal(forbidden.status, 403);

    // 6. Create Lead & test duplicate detection
    const leadRes = await req('/leads', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Acme Traders',
        phone: '+91 98765 43210',
        email: 'acme@example.com',
        city: 'Pune',
        leadSource: 'Meta Ads',
        campaignName: 'ERP Q4 Campaign',
        assignedTo: execId,
      },
    });
    assert.equal(leadRes.status, 201);
    const leadId = leadRes.data.lead._id;

    const dupRes = await req('/leads', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Duplicate Acme', phone: '9876543210' },
    });
    assert.equal(dupRes.status, 409);

    // 7. Update Lead Status & Add Note
    const updRes = await req(`/leads/${leadId}`, {
      method: 'PATCH',
      token: execToken,
      body: { status: 'Interested' },
    });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.data.lead.status, 'Interested');

    // 8. Schedule Follow-up & Meeting
    const fuRes = await req('/follow-ups', {
      method: 'POST',
      token: execToken,
      body: { leadId, dueAt: new Date(Date.now() + 3600000).toISOString(), note: 'Send proposal' },
    });
    assert.equal(fuRes.status, 201);

    const mtRes = await req('/meetings', {
      method: 'POST',
      token: execToken,
      body: {
        leadId,
        title: 'ERP Demo',
        scheduledAt: new Date(Date.now() + 7200000).toISOString(),
        meetingLink: 'https://meet.google.com/abc-defg-hij',
      },
    });
    assert.equal(mtRes.status, 201);

    // 9. Close Deal & Record Payment (Admin only) + verify Executive is blocked (403)
    const execDealBlocked = await req('/deals', { token: execToken });
    assert.equal(execDealBlocked.status, 403);
    const execAnalyticsBlocked = await req('/analytics/campaigns', { token: execToken });
    assert.equal(execAnalyticsBlocked.status, 403);

    const dealRes = await req('/deals', {
      method: 'POST',
      token: adminToken,
      body: {
        leadId,
        packageName: 'Ishsys ERP Enterprise',
        dealAmount: 50000,
        advancePayment: 20000,
      },
    });
    assert.equal(dealRes.status, 201);
    assert.equal(dealRes.data.deal.paymentStatus, 'Partial');
    assert.equal(dealRes.data.deal.commissionAmount, 5000);

    // 10. Dashboard & Analytics
    const dash = await req('/dashboard/stats', { token: adminToken });
    assert.equal(dash.status, 200);
    assert.equal(dash.data.kpis.dealsWon, 1);
    assert.equal(dash.data.kpis.totalRevenue, 50000);

    const analytics = await req('/analytics/campaigns', { token: adminToken });
    assert.equal(analytics.status, 200);
    assert.equal(analytics.data.totals.sales, 1);

    // 11. Clients auto-synced from Deal
    const clientsRes = await req('/clients', { token: adminToken });
    assert.equal(clientsRes.status, 200);
    assert.equal(clientsRes.data.clients.length, 1);
    const clientId = clientsRes.data.clients[0]._id;
    assert.equal(clientsRes.data.clients[0].totalBilled, 50000);
    assert.equal(clientsRes.data.clients[0].outstanding, 30000);

    // 12. Finance & Accounting (Expense + Invoice + Summary)
    const expRes = await req('/finance/expenses', {
      method: 'POST',
      token: adminToken,
      body: { title: 'Meta Ads Spend', category: 'Meta Ads', amount: 8000 },
    });
    assert.equal(expRes.status, 201);

    const invRes = await req('/finance/invoices', {
      method: 'POST',
      token: adminToken,
      body: {
        type: 'Invoice',
        clientId,
        taxRate: 18,
        items: [{ description: 'ERP License', quantity: 1, rate: 50000 }],
      },
    });
    assert.equal(invRes.status, 201);
    assert.equal(invRes.data.invoice.totalAmount, 59000);

    const finSum = await req('/finance/summary', { token: adminToken });
    assert.equal(finSum.status, 200);
    assert.equal(finSum.data.summary.monthlyIncome, 20000);
    assert.equal(finSum.data.summary.monthlyExpenses, 8000);
    assert.equal(finSum.data.summary.netProfit, 12000);

    // Executive must be blocked from Finance & Budgets (403)
    const execFinBlocked = await req('/finance/summary', { token: execToken });
    assert.equal(execFinBlocked.status, 403);

    // 13. HR & Payroll
    const attRes = await req('/hr/attendance', {
      method: 'POST',
      token: execToken,
      body: { action: 'checkin', status: 'Present' },
    });
    assert.equal(attRes.status, 200);

    const monthStr = new Date().toISOString().slice(0, 7);
    const payRes = await req('/hr/payroll', {
      method: 'POST',
      token: adminToken,
      body: { employeeId: execId, month: monthStr, baseSalary: 25000, incentives: 5000, deductions: 1000 },
    });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.data.record.netPayable, 29000);

    // 14. Budget Management
    const budRes = await req('/budgets', {
      method: 'POST',
      token: adminToken,
      body: { month: monthStr, category: 'Meta Ads', plannedAmount: 10000, alertThresholdPct: 80 },
    });
    assert.equal(budRes.status, 200);

    const budList = await req(`/budgets?month=${monthStr}`, { token: adminToken });
    assert.equal(budList.status, 200);
    assert.equal(budList.data.budgets[0].actualAmount, 8000);
    assert.equal(budList.data.budgets[0].alertStatus, 'WARNING');

    // 15. Project Management & Developer RBAC
    const devRes = await req('/users', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Dev One', email: 'dev@ishsys.test', password: 'password123', role: 'developer' },
    });
    assert.equal(devRes.status, 201);
    const devId = devRes.data.user.id;

    const projRes = await req('/projects', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Acme ERP Rollout', clientId, projectValue: 50000, assignedDevelopers: [devId] },
    });
    assert.equal(projRes.status, 201);
    const projId = projRes.data.project._id;

    const devLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'dev@ishsys.test', password: 'password123' },
    });
    const devToken = devLogin.data.token;
    const devProjects = await req('/projects', { token: devToken });
    assert.equal(devProjects.status, 200);
    assert.equal(devProjects.data.projects[0].projectValue, undefined); // Financial info hidden from developer

    // 16. Business Analytics
    const bizRes = await req(`/analytics/business?month=${monthStr}`, { token: adminToken });
    assert.equal(bizRes.status, 200);
    assert.equal(bizRes.data.kpis.operatingProfit, 12000);

    // 17. Range Assign (#1 to #1) to Intern & Intern Access
    const internRes = await req('/users', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Intern A', email: 'intern@ishsys.test', password: 'password123', role: 'intern' },
    });
    assert.equal(internRes.status, 201);
    const internId = internRes.data.user.id;

    const rangeRes = await req('/leads/assign-range', {
      method: 'POST',
      token: adminToken,
      body: { fromIndex: 1, toIndex: 1, assignedTo: internId, filters: {} },
    });
    assert.equal(rangeRes.status, 200);
    assert.equal(rangeRes.data.modifiedCount, 1);

    const internLogin = await req('/auth/login', {
      method: 'POST',
      body: { email: 'intern@ishsys.test', password: 'password123' },
    });
    const internToken = internLogin.data.token;
    const internLeads = await req('/leads', { token: internToken });
    assert.equal(internLeads.status, 200);
    assert.equal(internLeads.data.leads.length, 1);

    // 18. Owner Ledger (Super Admin only)
    const ledgerCreate = await req('/finance/owner-ledger/entry', {
      method: 'POST',
      token: adminToken,
      body: {
        projectName: 'Cab Dispatch Pro',
        clientName: 'City Cabs',
        clientPhone: '9988776655',
        totalValue: 40000,
        paidAmount: 15000,
      },
    });
    assert.equal(ledgerCreate.status, 201);

    const ledgerGet = await req('/finance/owner-ledger', { token: adminToken });
    assert.equal(ledgerGet.status, 200);
    assert.equal(ledgerGet.data.summary.totalEarned, 35000);
    assert.equal(ledgerGet.data.summary.totalRemaining, 55000);

    // 19. Monthly Sheet & Profit Calculator
    const sheetPut = await req('/finance/monthly-sheet', {
      method: 'PUT',
      token: adminToken,
      body: {
        month: monthStr,
        revenue: 100000,
        adsExpense: 15000,
        internSalaries: 20000,
        incentives: 5000,
        softwareHosting: 3000,
        operational: 2000,
        otherItems: [{ title: 'Internet', amount: 1000 }],
      },
    });
    assert.equal(sheetPut.status, 200);
    assert.equal(sheetPut.data.sheet.totalExpenses, 46000);
    assert.equal(sheetPut.data.sheet.netProfit, 54000);

    console.log('ALL E2E CRM & BMS TESTS PASSED');
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});

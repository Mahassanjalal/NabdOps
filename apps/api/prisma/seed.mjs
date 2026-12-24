import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const db = new PrismaClient();
const day = 86400000;
const now = Date.now();
const d = (offset) => new Date(now + offset * day);

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 12);
  const makeUser = (email, displayName) => db.user.upsert({ where: { email }, update: { displayName, passwordHash, isActive: true }, create: { email, displayName, passwordHash, role: 'OWNER' } });
  const owner = await makeUser('owner@acme.demo', 'Layla Hassan');
  const manager = await makeUser('manager@acme.demo', 'Omar Khan');
  const analyst = await makeUser('analyst@acme.demo', 'Sara Ali');
  const member = await makeUser('dev@acme.demo', 'Yousef Ahmed');

  await db.organization.deleteMany({ where: { slug: 'acme-delivery' } });
  const org = await db.organization.create({
    data: {
      name: 'Acme Delivery', slug: 'acme-delivery', timezone: 'Asia/Riyadh',
      description: 'Product and platform delivery organization', industry: 'Technology', size: '51-200', website: 'https://acme.demo',
      memberships: {
        create: [
          { userId: owner.id, role: 'OWNER', title: 'Head of Delivery' },
          { userId: manager.id, role: 'MANAGER', title: 'Engineering Manager' },
          { userId: analyst.id, role: 'ANALYST', title: 'Delivery Analyst' },
          { userId: member.id, role: 'MEMBER', title: 'Senior Engineer' }
        ]
      }
    },
    include: { memberships: true }
  });
  const ms = (userId) => org.memberships.find(m => m.userId === userId);

  const projectSpecs = [
    { name: 'Customer Platform Modernization', key: 'CUST-PLAT', status: 'ACTIVE', priority: 'HIGH', progress: 72, start: -60, target: 45, ownerId: owner.id, desc: 'Rebuild the customer portal and billing experience on the new platform.' },
    { name: 'Mobile Experience Revamp', key: 'MOB-REVAMP', status: 'ACTIVE', priority: 'HIGH', progress: 45, start: -45, target: 30, ownerId: manager.id, desc: 'Refresh the iOS and Android apps with offline support and faster startup.' },
    { name: 'Data Platform Migration', key: 'DATA-MIG', status: 'AT_RISK', priority: 'CRITICAL', progress: 38, start: -30, target: 60, ownerId: owner.id, desc: 'Move reporting and warehouse workloads to the new data platform.' },
    { name: 'Identity & Access Rollout', key: 'IAM-ROLL', status: 'ACTIVE', priority: 'MEDIUM', progress: 80, start: -80, target: 20, ownerId: manager.id, desc: 'Roll out directory sync, SSO and access reviews across teams.' },
    { name: 'Legacy Billing Decommission', key: 'BILL-DEC', status: 'COMPLETED', priority: 'LOW', progress: 100, start: -120, target: -5, ownerId: owner.id, desc: 'Retire the legacy billing service and archive historical invoices.' }
  ];
  const projects = {};
  for (const p of projectSpecs) {
    projects[p.key] = await db.project.create({ data: { organizationId: org.id, ownerId: p.ownerId, name: p.name, key: p.key, description: p.desc, status: p.status, priority: p.priority, progress: p.progress, startDate: d(p.start), targetDate: d(p.target) } });
  }
  const milestones = [
    ['CUST-PLAT', 'Platform architecture signed off', -30, 'COMPLETED'], ['CUST-PLAT', 'Billing API integration', -5, 'COMPLETED'], ['CUST-PLAT', 'Portal beta rollout', 18, 'IN_PROGRESS'], ['CUST-PLAT', 'General availability', 45, 'NOT_STARTED'],
    ['MOB-REVAMP', 'Design system adoption', -20, 'COMPLETED'], ['MOB-REVAMP', 'Offline mode beta', 10, 'BLOCKED'], ['MOB-REVAMP', 'App store release', 30, 'NOT_STARTED'],
    ['DATA-MIG', 'Warehouse schema freeze', -10, 'COMPLETED'], ['DATA-MIG', 'Historical backfill', 20, 'IN_PROGRESS'], ['DATA-MIG', 'Legacy reporting shutdown', 58, 'NOT_STARTED'],
    ['IAM-ROLL', 'Directory sync pilot', -15, 'COMPLETED'], ['IAM-ROLL', 'SSO rollout to all teams', 15, 'IN_PROGRESS'],
    ['BILL-DEC', 'Invoice archive complete', -25, 'COMPLETED'], ['BILL-DEC', 'Legacy API keys revoked', -8, 'COMPLETED']
  ];
  for (const [key, name, due, status] of milestones) await db.milestone.create({ data: { projectId: projects[key].id, name, dueDate: d(due), status } });

  const connection = await db.integrationConnection.create({
    data: { organizationId: org.id, createdById: owner.id, provider: 'JIRA_CLOUD', name: 'Jira Cloud · Engineering', baseUrl: 'https://acme-delivery.atlassian.net', accountEmail: 'delivery@acme.demo', encryptedCredential: '00.00.00', credentialHint: '••••9f2a', status: 'CONNECTED', lastSyncAt: d(-0.08) }
  });
  await db.integrationSyncRun.create({ data: { connectionId: connection.id, status: 'SUCCEEDED', startedAt: d(-0.09), completedAt: d(-0.08), fetchedCount: 17, createdCount: 2, updatedCount: 15 } });

  const items = [
    ['CUST-101', 'CUST-PLAT', 'Finalize SSO token refresh policy', 'In Progress', 'High', 'Layla Hassan', 'layla@acme.demo', 5, -12],
    ['CUST-102', 'CUST-PLAT', 'API rate limiting middleware', 'Done', 'Medium', 'Yousef Ahmed', 'yousef@acme.demo', -4, -15],
    ['CUST-103', 'CUST-PLAT', 'Customer data migration dry run', 'Blocked', 'High', 'Yousef Ahmed', 'yousef@acme.demo', 4, -8],
    ['CUST-104', 'CUST-PLAT', 'Design review for billing screens', 'In Progress', 'Medium', 'Sara Ali', 'sara@acme.demo', -3, -10],
    ['MOB-201', 'MOB-REVAMP', 'Fix offline sync conflict handling', 'Blocked', 'Highest', 'Yousef Ahmed', 'yousef@acme.demo', 2, -6],
    ['MOB-202', 'MOB-REVAMP', 'iOS push notification permission flow', 'In Review', 'High', 'Omar Khan', 'omar@acme.demo', -2, -14],
    ['MOB-203', 'MOB-REVAMP', 'Android beta crash triage', 'In Progress', 'High', 'Omar Khan', 'omar@acme.demo', 6, -7],
    ['MOB-204', 'MOB-REVAMP', 'Home screen performance budget', 'Done', 'Medium', 'Yousef Ahmed', 'yousef@acme.demo', -6, -18],
    ['DATA-301', 'DATA-MIG', 'Warehouse schema validation', 'On Hold', 'High', 'Sara Ali', 'sara@acme.demo', 7, -4],
    ['DATA-302', 'DATA-MIG', 'ETL retry queue hardening', 'Blocked', 'Critical', 'Yousef Ahmed', 'yousef@acme.demo', -1, -9],
    ['DATA-303', 'DATA-MIG', 'Legacy orders backfill', 'In Progress', 'High', 'Sara Ali', 'sara@acme.demo', 14, -12],
    ['DATA-304', 'DATA-MIG', 'Data quality dashboard', 'To Do', 'Medium', 'Sara Ali', 'sara@acme.demo', 14, -3],
    ['IAM-401', 'IAM-ROLL', 'Directory sync cutover', 'In Progress', 'High', 'Omar Khan', 'omar@acme.demo', 4, -5],
    ['IAM-402', 'IAM-ROLL', 'Access review campaign', 'Done', 'Medium', 'Layla Hassan', 'layla@acme.demo', -5, -20],
    ['IAM-403', 'IAM-ROLL', 'Audit log export validation', 'To Do', 'Medium', 'Sara Ali', 'sara@acme.demo', 9, -2],
    ['BILL-501', 'BILL-DEC', 'Archive old invoices', 'Closed', 'Low', 'Layla Hassan', 'layla@acme.demo', -12, -30],
    ['BILL-502', 'BILL-DEC', 'Revoke legacy API keys', 'Done', 'Low', 'Omar Khan', 'omar@acme.demo', -8, -25]
  ];
  for (const [externalId, projectKey, title, status, priority, assigneeName, assigneeEmail, dueOffset, importedOffset] of items) {
    await db.externalWorkItem.create({ data: { organizationId: org.id, connectionId: connection.id, externalId, projectKey, title, status, priority, assigneeName, assigneeEmail, externalUrl: `https://acme-delivery.atlassian.net/browse/${externalId}`, dueDate: d(dueOffset), importedAt: d(importedOffset), sourceUpdatedAt: d(importedOffset + 1) } });
  }

  const profiles = [
    [ms(owner.id).id, 40, 'Head of Delivery', ['Delivery', 'Portfolio', 'Agile']],
    [ms(manager.id).id, 40, 'Engineering Manager', ['Platform', 'Leadership', 'Agile']],
    [ms(analyst.id).id, 32, 'Delivery Analyst', ['Analytics', 'Reporting', 'SQL']],
    [ms(member.id).id, 40, 'Senior Engineer', ['Angular', 'Node.js', 'PostgreSQL']]
  ];
  for (const [membershipId, weeklyCapacityHours, title, skills] of profiles) await db.teamCapacityProfile.create({ data: { organizationId: org.id, membershipId, weeklyCapacityHours, title, skills } });

  const allocations = [
    [ms(owner.id).id, 'CUST-PLAT', 24], [ms(owner.id).id, 'DATA-MIG', 8], [ms(owner.id).id, 'IAM-ROLL', 8],
    [ms(manager.id).id, 'MOB-REVAMP', 32], [ms(manager.id).id, 'CUST-PLAT', 12],
    [ms(analyst.id).id, 'DATA-MIG', 16], [ms(analyst.id).id, 'CUST-PLAT', 8],
    [ms(member.id).id, 'CUST-PLAT', 28], [ms(member.id).id, 'MOB-REVAMP', 12], [ms(member.id).id, 'DATA-MIG', 8]
  ];
  for (const [membershipId, key, weeklyHours] of allocations) await db.capacityAllocation.create({ data: { organizationId: org.id, membershipId, projectId: projects[key].id, weeklyHours, startDate: d(-14), endDate: d(30), createdById: owner.id, notes: 'Planned delivery allocation' } });

  await db.portfolioEscalation.createMany({ data: [
    { organizationId: org.id, projectId: projects['MOB-REVAMP'].id, projectName: 'Mobile Experience Revamp', title: 'Mobile release blocked by vendor SDK', description: 'Offline sync beta depends on the vendor SDK fix.', severity: 'HIGH', status: 'OPEN', createdById: owner.id, assignedTo: 'Omar Khan' },
    { organizationId: org.id, projectId: projects['DATA-MIG'].id, projectName: 'Data Platform Migration', title: 'Warehouse migration slipping', description: 'Backfill needs extra review before proceeding.', severity: 'MEDIUM', status: 'ACKNOWLEDGED', createdById: owner.id, assignedTo: 'Layla Hassan' }
  ] });

  const deps = [['CUST-PLAT', 'DATA-MIG'], ['DATA-MIG', 'MOB-REVAMP']];
  for (const [a, b] of deps) await db.projectDependency.create({ data: { organizationId: org.id, predecessorProjectId: projects[a].id, successorProjectId: projects[b].id, description: 'Shared delivery dependency' } });

  await db.savedReportView.create({ data: { organizationId: org.id, name: 'Weekly delivery review', reportType: 'PORTFOLIO', filters: { search: '', status: 'ALL', health: 'ALL', section: 'portfolio' }, isShared: true, createdById: owner.id } });
  await db.reportSchedule.create({ data: { organizationId: org.id, name: 'Weekly leadership digest', reportType: 'PORTFOLIO', frequency: 'WEEKLY', recipients: ['lead@acme.demo', 'pmo@acme.demo'], filters: {}, enabled: true, nextRunAt: d(2), createdById: owner.id } });

  await db.invitation.create({ data: { organizationId: org.id, email: 'newjoiner@acme.demo', role: 'MEMBER', token: 'demo-invite-token-2026', status: 'PENDING', expiresAt: d(7), createdById: owner.id } });

  const auditEvents = [
    ['organization.created', 'organization', org.id], ['member.invited', 'invitation', org.id], ['project.created', 'project', projects['CUST-PLAT'].id],
    ['integration.created', 'integration', connection.id], ['integration.synced', 'integration', connection.id], ['delivery.escalation.created', 'delivery_escalation', projects['MOB-REVAMP'].id],
    ['capacity.allocation.created', 'capacity_allocation', projects['DATA-MIG'].id], ['report.schedule.created', 'report_schedule', org.id]
  ];
  for (const [i, [action, resource, resourceId]] of auditEvents.entries()) await db.auditEvent.create({ data: { organizationId: org.id, actorId: i % 2 ? owner.id : manager.id, action, resource, resourceId, metadata: { seeded: true }, createdAt: d(-(auditEvents.length - i) * 0.05) } });

  console.log('SEED_OK', org.id);
}

main().catch(e => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());

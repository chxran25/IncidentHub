// Fills the database with demo data: 3 users (one per role), 6 services and
// a set of incidents in every status, with realistic timelines and times.
//
//   npm run seed
//
// WARNING: this DELETES all users, services and incidents in the database
// MONGODB_URI points to first. Only run it against a dev/demo database.

import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Service } from '../src/models/Service.js';
import { Incident } from '../src/models/Incident.js';

const DEMO_PASSWORD = 'demo-password-123';
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.now();
const ago = (ms) => new Date(now - ms);

async function seed() {
  await connectDB(env.MONGODB_URI);
  await Promise.all([User.deleteMany({}), Service.deleteMany({}), Incident.deleteMany({})]);

  // User.create (not insertMany) so the pre-save hook hashes the passwords.
  const [admin, priya, rahul, viewer] = await User.create([
    { name: 'Admin User', email: 'admin@demo.test', password: DEMO_PASSWORD, role: 'admin' },
    { name: 'Priya Sharma', email: 'priya@demo.test', password: DEMO_PASSWORD, role: 'responder' },
    { name: 'Rahul Verma', email: 'rahul@demo.test', password: DEMO_PASSWORD, role: 'responder' },
    { name: 'Vik Viewer', email: 'viewer@demo.test', password: DEMO_PASSWORD, role: 'viewer' },
  ]);

  const services = await Service.create([
    { name: 'payments-api', ownerTeam: 'Payments', description: 'Card and UPI payment processing' },
    { name: 'auth-service', ownerTeam: 'Identity', description: 'Login, sessions and tokens' },
    { name: 'checkout-web', ownerTeam: 'Storefront', description: 'Customer-facing checkout pages' },
    { name: 'notifications', ownerTeam: 'Platform', description: 'Email, SMS and push delivery' },
    { name: 'search-api', ownerTeam: 'Discovery', description: 'Product search and autocomplete' },
    { name: 'k8s-cluster-prod', ownerTeam: 'Platform', description: 'Production Kubernetes cluster' },
  ]);
  const svc = Object.fromEntries(services.map((s) => [s.name, s._id]));

  // Builds an incident whose timeline walks through `steps` ([status, minutesAfterStart, author, message]).
  function incident({ title, description, severity, service, reporter, assignee, startedAgo, steps = [], notes = [] }) {
    const createdAt = ago(startedAgo);
    const timeline = [{ type: 'created', message: 'Incident reported', author: reporter._id, at: createdAt }];
    let status = 'open';
    let resolvedAt = null;
    for (const [to, afterMin, author, message = ''] of steps) {
      const at = new Date(createdAt.getTime() + afterMin * MIN);
      timeline.push({ type: 'status_change', from: status, to, message, author: author._id, at });
      status = to;
      resolvedAt = to === 'resolved' ? at : null;
    }
    for (const [afterMin, author, message] of notes) {
      timeline.push({ type: 'note', message, author: author._id, at: new Date(createdAt.getTime() + afterMin * MIN) });
    }
    timeline.sort((a, b) => a.at - b.at);
    return {
      title, description, severity, status, resolvedAt, timeline,
      service: svc[service], reportedBy: reporter._id, assignee: assignee?._id ?? null,
      createdAt, updatedAt: timeline.at(-1).at,
    };
  }

  const incidents = [
    incident({
      title: 'Card payments failing with 502 at checkout',
      description: 'Around 30% of card payments return 502 from the payment gateway since 14:05. UPI is unaffected.',
      severity: 'SEV1', service: 'payments-api', reporter: priya, assignee: priya, startedAgo: 40 * MIN,
      steps: [['investigating', 3, priya, 'Paging Payments on-call, checking gateway dashboards']],
      notes: [[12, rahul, 'Gateway status page reports degraded performance in ap-south-1']],
    }),
    incident({
      title: 'Login latency p95 above 4s',
      description: 'Auth p95 latency jumped from 300ms to 4s after the 13:30 deploy.',
      severity: 'SEV2', service: 'auth-service', reporter: rahul, assignee: rahul, startedAgo: 3 * HOUR,
      steps: [
        ['investigating', 5, rahul],
        ['identified', 35, rahul, 'New session-refresh query is missing an index'],
        ['monitoring', 60, rahul, 'Index added, latency back to 320ms. Watching for an hour'],
      ],
    }),
    incident({
      title: 'Order confirmation emails delayed by 20+ minutes',
      description: 'Queue depth on the email worker keeps growing.',
      severity: 'SEV3', service: 'notifications', reporter: admin, startedAgo: 25 * MIN,
    }),
    incident({
      title: 'Search autocomplete returns stale results',
      severity: 'SEV4', service: 'search-api', reporter: priya, assignee: rahul, startedAgo: 2 * DAY,
      steps: [['investigating', 60, rahul], ['identified', 180, rahul, 'Index rebuild job silently failing since Tuesday']],
    }),
    incident({
      title: 'Checkout page blank on Safari 17',
      description: 'JS error in the new address form on Safari only.',
      severity: 'SEV2', service: 'checkout-web', reporter: priya, assignee: priya, startedAgo: 1 * DAY + 4 * HOUR,
      steps: [
        ['investigating', 10, priya],
        ['identified', 40, priya, 'Uses Array.prototype.findLast via a dependency that skips transpiling'],
        ['monitoring', 75, priya, 'Hotfix deployed with a polyfill'],
        ['resolved', 135, priya, 'No new errors for an hour'],
      ],
    }),
    incident({
      title: 'Payment webhooks processed twice',
      severity: 'SEV2', service: 'payments-api', reporter: rahul, assignee: rahul, startedAgo: 3 * DAY,
      steps: [['investigating', 15, rahul], ['resolved', 95, rahul, 'Added idempotency key check on webhook handler']],
    }),
    incident({
      title: 'Node pool out of memory, pods evicted',
      severity: 'SEV1', service: 'k8s-cluster-prod', reporter: admin, assignee: rahul, startedAgo: 5 * DAY,
      steps: [
        ['investigating', 2, rahul],
        ['identified', 20, rahul, 'Memory leak in the image-resize sidecar'],
        ['monitoring', 45, rahul, 'Rolled back sidecar to previous version'],
        ['investigating', 90, rahul, 'Evictions started again on two nodes'],
        ['identified', 110, rahul, 'Second leak: log shipper buffer unbounded'],
        ['monitoring', 130, rahul],
        ['resolved', 190, rahul, 'Stable for an hour, memory flat'],
      ],
    }),
    incident({
      title: 'Password reset links expired immediately',
      severity: 'SEV3', service: 'auth-service', reporter: priya, assignee: priya, startedAgo: 6 * DAY,
      steps: [['investigating', 30, priya], ['identified', 50, priya, 'TTL set in seconds instead of minutes'], ['monitoring', 70, priya], ['resolved', 100, priya]],
    }),
    incident({
      title: 'SMS OTPs not delivered to one carrier',
      severity: 'SEV2', service: 'notifications', reporter: rahul, assignee: priya, startedAgo: 9 * DAY,
      steps: [['investigating', 20, priya], ['resolved', 240, priya, 'Provider fixed their routing; added a fallback provider']],
    }),
    incident({
      title: 'Checkout total off by one paisa for some coupons',
      severity: 'SEV4', service: 'checkout-web', reporter: priya, startedAgo: 12 * DAY,
      steps: [['investigating', 600, rahul], ['identified', 900, rahul, 'Floating point rounding; switched to integer paise'], ['monitoring', 1000, rahul], ['resolved', 1440, rahul]],
    }),
  ];

  // timestamps: false so our backdated createdAt/updatedAt are kept as-is.
  await Incident.insertMany(incidents, { timestamps: false });

  console.log(`Seeded ${4} users, ${services.length} services, ${incidents.length} incidents.`);
  console.log(`Demo logins (password for all: ${DEMO_PASSWORD}):`);
  for (const u of [admin, priya, rahul, viewer]) console.log(`  ${u.role.padEnd(9)} ${u.email}`);
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});

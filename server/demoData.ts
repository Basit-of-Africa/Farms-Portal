/**
 * A made-up farm company for the demo portal (DEMO_MODE=true): estates, plots,
 * investors, holdings, two years of quarterly payouts and farm updates.
 *
 * Everything here is fictional. Names are common Nigerian names, emails use
 * example.com (which cannot receive mail) and phone numbers are placeholders.
 * The data is the same on every reset, apart from dates, which follow today.
 */
import {
  FarmManagerAssignment,
  Farm,
  FarmPlot,
  FarmUpdate,
  FinancialStatus,
  FinancialSummary,
  InvestorPlot,
  PlotStatus,
  UpdateType,
  User,
  UserRole
} from '../src/types';

/** The demo's sign-in details, shown on its login page. They are not secret. */
export const DEMO_ACCOUNTS = [
  { role: 'admin', label: 'Admin', description: 'Runs the portal: investors, estates, payouts and messages', username: 'admin', password: 'Demo-Admin-2026' },
  { role: 'investor', label: 'Investor', description: 'Sees their plots, payouts and farm updates', username: 'chioma', password: 'Demo-Investor-2026' },
  { role: 'farm_manager', label: 'Farm manager', description: 'Posts farm updates for the estates they manage', username: 'tunde', password: 'Demo-Manager-2026' }
] as const;

export const DEMO_COMPANY = {
  companyName: 'Green Valley Estates',
  portalName: 'Green Valley Estates investor portal',
  websiteUrl: '',
  brandColor: '#1f6f4a'
};

const DEMO_USER_IDS = new Set(['demo-admin', 'demo-inv-01', 'demo-mgr-01']);
/** The accounts whose passwords visitors cannot change, so the demo logins keep working. */
export function isDemoAccount(userId: string | undefined): boolean {
  return !!userId && DEMO_USER_IDS.has(userId);
}

interface DemoParts {
  users: User[];
  farms: Farm[];
  plots: FarmPlot[];
  investorPlots: InvestorPlot[];
  assignments: FarmManagerAssignment[];
  updates: FarmUpdate[];
  financials: FinancialSummary[];
}

/** A small seeded random generator, so every reset gives the same portfolio. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const quarterOf = (d: Date) => Math.floor(d.getUTCMonth() / 3) + 1;
const quarterEnd = (year: number, q: number) => new Date(Date.UTC(year, q * 3, 0));

const ESTATES = [
  { id: 'demo-f1', name: 'Ijebu Oil Palm Estate', location: 'Ijebu-Ode', state: 'Ogun', crop: 'Oil Palm (Tenera Hybrid)', plots: 14, size: 2, roi: [4, 5], est: 34, description: 'Tenera hybrid oil palm on 28 hectares, with its own nursery and a small palm oil mill on site.' },
  { id: 'demo-f2', name: 'Idanre Cocoa Estate', location: 'Idanre', state: 'Ondo', crop: 'Cocoa (Amelonado)', plots: 12, size: 1.5, roi: [3.5, 4.5], est: 30, description: 'Shaded cocoa farm with fermentation and drying sheds. Beans are sold to licensed exporters.' },
  { id: 'demo-f3', name: 'Ogbomoso Cashew Estate', location: 'Ogbomoso', state: 'Oyo', crop: 'Cashew (Anacardium Occidental)', plots: 10, size: 2.5, roi: [3, 4], est: 26, description: 'Grafted cashew orchard on the savannah edge. Raw nuts are sold at harvest from February to May.' },
  { id: 'demo-f4', name: 'Ekpoma Coconut Estate', location: 'Ekpoma', state: 'Edo', crop: 'Coconut (Dwarf Hybrid)', plots: 8, size: 2, roi: [3, 4], est: 18, description: 'Dwarf hybrid coconut, intercropped with plantain while the palms mature.' }
];

const INVESTORS = [
  'Chioma Nwosu', 'Emeka Obi', 'Funmilayo Adeyemi', 'Ibrahim Musa', 'Ngozi Eze', 'Oluwaseun Bakare', 'Aisha Bello', 'Chukwudi Okeke',
  'Folake Ogunleye', 'Yusuf Abdullahi', 'Adaobi Nnamdi', 'Babatunde Afolabi', 'Halima Sani', 'Ikechukwu Umeh', 'Kemi Adebayo', 'Musa Danjuma',
  'Nkechi Ibe', 'Olumide Coker', 'Zainab Lawal', 'Tobi Oyelaran', 'Uche Anyanwu', 'Bisi Akande', 'Segun Fashola', 'Amaka Chukwu',
  'Gbenga Ojo', 'Hauwa Garba', 'Ifeoma Okafor', 'Kunle Adeleke'
];

const UPDATES: { farm: number; daysAgo: number; type: UpdateType; title: string; body: string }[] = [
  { farm: 0, daysAgo: 3, type: UpdateType.HARVEST, title: 'Fresh fruit bunch harvest is under way', body: 'Harvesting started on blocks A and B this week. The first 18 tonnes of fresh fruit bunches went to the mill on Tuesday, and oil yield is in line with last season.' },
  { farm: 1, daysAgo: 6, type: UpdateType.GROWTH, title: 'Main crop pods are ripening well', body: 'Pod counts across the estate are about 12% up on last year. Spraying against black pod finished before the heavy rains, and the drying sheds have been repaired ahead of harvest.' },
  { farm: 2, daysAgo: 9, type: UpdateType.MAINTENANCE, title: 'Firebreaks cleared ahead of the dry season', body: 'The team cleared 6 km of firebreaks around the orchard and pruned the older trees. Flowering is expected to begin next month.' },
  { farm: 3, daysAgo: 12, type: UpdateType.PLANTING, title: 'Plantain suckers planted between young palms', body: 'We planted 2,400 plantain suckers in the rows between the coconut palms. They will give an early income while the palms mature, and shade the young trees.' },
  { farm: 0, daysAgo: 24, type: UpdateType.MILESTONE, title: 'On-site mill upgraded', body: 'The new press on the mill doubles daily capacity to 10 tonnes of fresh fruit bunches, so fruit is processed the same day it is cut.' },
  { farm: 1, daysAgo: 33, type: UpdateType.WEATHER, title: 'Heavy rains: no damage to the farm', body: 'Last week\u2019s heavy rains flooded the access road for two days, but the plantation itself drained well and no trees were lost.' },
  { farm: 2, daysAgo: 45, type: UpdateType.GENERAL, title: 'Raw cashew sold to processor', body: 'This season\u2019s raw cashew nuts were sold to a processor in Ibadan at a better price than last year. Returns for the quarter reflect this.' },
  { farm: 3, daysAgo: 58, type: UpdateType.GROWTH, title: 'Palms past their first year', body: 'Survival rate across the estate is 96%. Missing palms have been replaced from the nursery.' },
  { farm: 0, daysAgo: 75, type: UpdateType.PEST, title: 'Rhinoceros beetle control', body: 'We found beetle damage on a few young palms in block C and set pheromone traps across the block. Damage has stopped spreading.' }
];

/**
 * Builds the demo company's records. `hash` turns a password into the stored
 * form, and `today` sets the dates, so the demo always looks current.
 */
export function buildDemoParts(hash: (plain: string) => string, today: Date = new Date()): DemoParts {
  const random = seeded(20261216);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const between = (lo: number, hi: number) => lo + random() * (hi - lo);
  const ackAt = addDays(today, -30).toISOString();
  const privacy = { noticeVersion: '1.0', noticeAcknowledgedAt: ackAt, marketingConsent: false, marketingConsentAt: ackAt };
  const account = (role: string) => DEMO_ACCOUNTS.find(a => a.role === role)!;

  const users: User[] = [
    { id: 'demo-admin', username: account('admin').username, role: UserRole.ADMIN, name: 'Ada Okafor', email: 'admin@example.com', phone: '+2348000000001', password: hash(account('admin').password), isActive: true, mustChangePassword: false, tokenVersion: 0, privacy },
    { id: 'demo-mgr-01', username: account('farm_manager').username, role: UserRole.FARM_MANAGER, name: 'Tunde Bello', email: 'tunde@example.com', phone: '+2348000000002', password: hash(account('farm_manager').password), isActive: true, mustChangePassword: false, tokenVersion: 0, privacy },
    { id: 'demo-mgr-02', username: 'grace', role: UserRole.FARM_MANAGER, name: 'Grace Edet', email: 'grace@example.com', phone: '+2348000000003', password: hash('Demo-Manager-2026-b'), isActive: true, mustChangePassword: false, tokenVersion: 0, privacy }
  ];
  INVESTORS.forEach((name, i) => {
    const n = String(i + 1).padStart(2, '0');
    const first = name.split(' ')[0].toLowerCase();
    const isDemoInvestor = i === 0;
    users.push({
      id: `demo-inv-${n}`,
      username: isDemoInvestor ? account('investor').username : `${first}${n}`,
      role: UserRole.INVESTOR,
      name,
      email: `${first}.${name.split(' ')[1].toLowerCase()}@example.com`,
      phone: `+2348030000${n}`,
      password: hash(isDemoInvestor ? account('investor').password : `Demo-Investor-${n}-locked`),
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 0,
      privacy
    });
  });

  const farms: Farm[] = [];
  const plots: FarmPlot[] = [];
  ESTATES.forEach(e => {
    farms.push({
      id: e.id, name: e.name, location: e.location, state: e.state,
      totalPlots: e.plots, totalHectares: e.plots * e.size, description: e.description,
      dateEstablished: iso(addDays(today, -e.est * 30)), isActive: true
    });
    for (let p = 1; p <= e.plots; p++) {
      plots.push({
        id: `${e.id}-p${p}`, farmId: e.id,
        plotNumber: `${String.fromCharCode(65 + Math.floor((p - 1) / 6))}-${String(((p - 1) % 6) + 1).padStart(2, '0')}`,
        sizeHectares: e.size, cropType: e.crop,
        status: PlotStatus.AVAILABLE
      });
    }
  });

  // Holdings: each investor owns one to three plots. A few plots stay unsold.
  const investorPlots: InvestorPlot[] = [];
  const free = [...plots];
  const takePlot = (farmIndex?: number) => {
    const pool = farmIndex === undefined ? free : free.filter(p => p.farmId === ESTATES[farmIndex].id);
    if (!pool.length) return null;
    const plot = pick(pool);
    free.splice(free.indexOf(plot), 1);
    return plot;
  };
  let ref = 1001;
  users.filter(u => u.role === UserRole.INVESTOR).forEach((u, i) => {
    const count = i === 0 ? 3 : 1 + Math.floor(random() * 2.4);
    for (let k = 0; k < count; k++) {
      // The demo investor holds plots on three estates, to show a mixed portfolio.
      const plot = takePlot(i === 0 ? k : undefined);
      if (!plot) break;
      const estate = ESTATES.find(e => e.id === plot.farmId)!;
      const monthsAgo = Math.min(estate.est - 4, Math.round(between(8, 28)));
      const amount = Math.round(between(2, 9) * 2) * 500000;
      plot.status = estate.est > 24 && random() < 0.35 ? PlotStatus.HARVESTING : PlotStatus.ACTIVE;
      investorPlots.push({
        id: `demo-ip-${ref}`, investorId: u.id, plotId: plot.id, investmentAmount: amount,
        ownershipPercentage: 100, startDate: iso(addDays(today, -monthsAgo * 30)),
        contractRef: `GVE-${ref}`, isActive: true
      });
      ref++;
    }
  });

  // Payouts: one per holding per quarter, from the second full quarter after it
  // started. Past quarters are paid; the current quarter is due, and two
  // payouts are overdue so the admin home has something to follow up (never
  // the showcase investor's, so their home looks the way it should).
  const financials: FinancialSummary[] = [];
  const nowQ = quarterOf(today);
  const nowY = today.getUTCFullYear();
  let overdueLeft = 2;
  investorPlots.forEach(h => {
    const estate = ESTATES.find(e => h.plotId.startsWith(e.id + '-'))!;
    const start = new Date(h.startDate + 'T00:00:00Z');
    let y = start.getUTCFullYear();
    let q = quarterOf(start) + 2;
    while (q > 4) { q -= 4; y++; }
    while (y < nowY || (y === nowY && q <= nowQ)) {
      const roi = Math.round(between(estate.roi[0], estate.roi[1]) * 10) / 10;
      const isCurrent = y === nowY && q === nowQ;
      const isPrevious = (y === nowY && q === nowQ - 1) || (nowQ === 1 && y === nowY - 1 && q === 4);
      let status = FinancialStatus.PAID;
      let payoutDate = addDays(quarterEnd(y, q), 10);
      if (isCurrent) {
        status = FinancialStatus.PENDING;
      } else if (isPrevious && h.investorId !== 'demo-inv-01' && overdueLeft > 0 && random() < 0.25) {
        status = FinancialStatus.OVERDUE;
        overdueLeft--;
      }
      if (status === FinancialStatus.PAID && payoutDate > today) payoutDate = addDays(today, -1);
      financials.push({
        id: `demo-fin-${h.id}-${y}Q${q}`, plotId: h.plotId, uploadedBy: 'demo-admin',
        period: `Q${q}`, year: y, roiPercentage: roi,
        payoutAmount: Math.round((h.investmentAmount * roi) / 100 / 1000) * 1000,
        payoutDate: iso(payoutDate), status, notes: ''
      });
      q++;
      if (q > 4) { q = 1; y++; }
    }
  });

  const assignments: FarmManagerAssignment[] = [
    { id: 'demo-as1', managerId: 'demo-mgr-01', farmId: 'demo-f1', assignedDate: iso(addDays(today, -400)), isActive: true },
    { id: 'demo-as2', managerId: 'demo-mgr-01', farmId: 'demo-f2', assignedDate: iso(addDays(today, -400)), isActive: true },
    { id: 'demo-as3', managerId: 'demo-mgr-02', farmId: 'demo-f3', assignedDate: iso(addDays(today, -300)), isActive: true },
    { id: 'demo-as4', managerId: 'demo-mgr-02', farmId: 'demo-f4', assignedDate: iso(addDays(today, -300)), isActive: true }
  ];

  const managerOf = (farmId: string) => users.find(u => u.id === assignments.find(a => a.farmId === farmId)!.managerId)!;
  const updates: FarmUpdate[] = UPDATES.map((u, i) => {
    const farmId = ESTATES[u.farm].id;
    const by = managerOf(farmId);
    const at = addDays(today, -u.daysAgo).toISOString();
    return {
      id: `demo-update-${i + 1}`, farmId, postedBy: by.id, postedByName: by.name,
      title: u.title, body: u.body, updateType: u.type, isPublished: true,
      createdAt: at, updatedAt: at, photos: [], comments: []
    };
  });

  return { users, farms, plots, investorPlots, assignments, updates, financials };
}

import { LegislatorScorecard } from '../../types';

export type LegislatorWithDistrict = LegislatorScorecard & {
  district?: string;
};

export interface CivicRepOfficial {
  name: string;
  party?: string;
  photoUrl?: string;
  bioguideId?: string;
  state?: string;
  district?: string;
}

export interface CivicRepOffice {
  name: string;
  officialIndices: number[];
}

export interface CivicRepsResponse {
  normalizedInput?: {
    line1?: string;
    city?: string;
    state?: string;
    zip?: string;
  };
  divisions?: Record<string, unknown>;
  state: string;
  district?: string | null;
  offices: CivicRepOffice[];
  officials: CivicRepOfficial[];
}

export interface StateTile {
  code: string;
  row: number;
  col: number;
}

export interface StateDelegationSummary {
  code: string;
  name: string;
  total: number;
  senateCount: number;
  houseCount: number;
  demCount: number;
  repCount: number;
  indCount: number;
  majorityParty: 'D' | 'R' | 'Split' | 'None';
  avgAttendance: number | null;
  avgBillsSponsored: number | null;
  topCommittees: string[];
  senators: LegislatorWithDistrict[];
  representatives: LegislatorWithDistrict[];
}

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DE: 'Delaware',
  DC: 'District of Columbia',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
};

export const STATE_GRID: StateTile[] = [
  { code: 'AK', row: 0, col: 0 },
  { code: 'ME', row: 0, col: 10 },
  { code: 'VT', row: 1, col: 9 },
  { code: 'NH', row: 1, col: 10 },
  { code: 'WA', row: 2, col: 0 },
  { code: 'ID', row: 2, col: 1 },
  { code: 'MT', row: 2, col: 2 },
  { code: 'ND', row: 2, col: 3 },
  { code: 'MN', row: 2, col: 4 },
  { code: 'IL', row: 2, col: 5 },
  { code: 'WI', row: 2, col: 6 },
  { code: 'MI', row: 2, col: 7 },
  { code: 'NY', row: 2, col: 8 },
  { code: 'MA', row: 2, col: 9 },
  { code: 'RI', row: 2, col: 10 },
  { code: 'OR', row: 3, col: 0 },
  { code: 'NV', row: 3, col: 1 },
  { code: 'WY', row: 3, col: 2 },
  { code: 'SD', row: 3, col: 3 },
  { code: 'IA', row: 3, col: 4 },
  { code: 'IN', row: 3, col: 5 },
  { code: 'OH', row: 3, col: 6 },
  { code: 'PA', row: 3, col: 7 },
  { code: 'NJ', row: 3, col: 8 },
  { code: 'CT', row: 3, col: 9 },
  { code: 'CA', row: 4, col: 0 },
  { code: 'UT', row: 4, col: 1 },
  { code: 'CO', row: 4, col: 2 },
  { code: 'NE', row: 4, col: 3 },
  { code: 'MO', row: 4, col: 4 },
  { code: 'KY', row: 4, col: 5 },
  { code: 'WV', row: 4, col: 6 },
  { code: 'VA', row: 4, col: 7 },
  { code: 'MD', row: 4, col: 8 },
  { code: 'DE', row: 4, col: 9 },
  { code: 'DC', row: 4, col: 10 },
  { code: 'AZ', row: 5, col: 1 },
  { code: 'NM', row: 5, col: 2 },
  { code: 'KS', row: 5, col: 3 },
  { code: 'AR', row: 5, col: 4 },
  { code: 'TN', row: 5, col: 5 },
  { code: 'NC', row: 5, col: 6 },
  { code: 'SC', row: 5, col: 7 },
  { code: 'OK', row: 6, col: 3 },
  { code: 'LA', row: 6, col: 4 },
  { code: 'MS', row: 6, col: 5 },
  { code: 'AL', row: 6, col: 6 },
  { code: 'GA', row: 6, col: 7 },
  { code: 'HI', row: 7, col: 0 },
  { code: 'TX', row: 7, col: 3 },
  { code: 'FL', row: 7, col: 8 },
];

export function normalizePartyCode(party?: string): 'D' | 'R' | 'I' {
  const p = (party || '').trim().toUpperCase();
  if (p.startsWith('D')) return 'D';
  if (p.startsWith('R')) return 'R';
  return 'I';
}

export function getPartyFullName(party?: string): string {
  const code = normalizePartyCode(party);
  if (code === 'D') return 'Democratic';
  if (code === 'R') return 'Republican';
  return 'Independent';
}

export function getPartyBadgeClasses(party?: string): string {
  const code = normalizePartyCode(party);
  if (code === 'D') return 'bg-blue-950 text-[#FBF9F5] border-blue-950';
  if (code === 'R') return 'bg-red-950 text-[#FBF9F5] border-red-950';
  return 'bg-amber-900 text-[#FBF9F5] border-amber-900';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizeBillKey(billId: string): string {
  return (billId || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function computeStateDelegationSummary(
  stateCode: string,
  legislators: LegislatorWithDistrict[]
): StateDelegationSummary {
  const code = stateCode.toUpperCase();
  const members = legislators.filter((l) => String(l.state).toUpperCase() === code);
  const senators = members.filter((l) => l.chamber === 'Senate');
  const representatives = members
    .filter((l) => l.chamber !== 'Senate')
    .sort((a, b) => Number(a.district || 0) - Number(b.district || 0));

  let demCount = 0;
  let repCount = 0;
  let indCount = 0;
  let attendanceSum = 0;
  let attendanceCount = 0;
  let sponsoredSum = 0;
  let sponsoredCount = 0;
  const committeeFreq = new Map<string, number>();

  for (const member of members) {
    const p = normalizePartyCode(member.party);
    if (p === 'D') demCount += 1;
    else if (p === 'R') repCount += 1;
    else indCount += 1;

    if (typeof member.attendanceRate === 'number' && !Number.isNaN(member.attendanceRate)) {
      attendanceSum += member.attendanceRate;
      attendanceCount += 1;
    }
    if (typeof member.billsSponsored === 'number' && !Number.isNaN(member.billsSponsored)) {
      sponsoredSum += member.billsSponsored;
      sponsoredCount += 1;
    }
    if (Array.isArray(member.committees)) {
      for (const c of member.committees) {
        if (c) committeeFreq.set(c, (committeeFreq.get(c) || 0) + 1);
      }
    }
  }

  let majorityParty: 'D' | 'R' | 'Split' | 'None' = 'None';
  if (members.length > 0) {
    if (demCount > repCount && demCount > indCount) majorityParty = 'D';
    else if (repCount > demCount && repCount > indCount) majorityParty = 'R';
    else majorityParty = 'Split';
  }

  const topCommittees = Array.from(committeeFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name]) => name);

  return {
    code,
    name: STATE_NAMES[code] || code,
    total: members.length,
    senateCount: senators.length,
    houseCount: representatives.length,
    demCount,
    repCount,
    indCount,
    majorityParty,
    avgAttendance: attendanceCount > 0 ? Math.round((attendanceSum / attendanceCount) * 10) / 10 : null,
    avgBillsSponsored: sponsoredCount > 0 ? Math.round((sponsoredSum / sponsoredCount) * 10) / 10 : null,
    topCommittees,
    senators,
    representatives,
  };
}

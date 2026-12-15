import type { ClanStats, GenerationStat, Member } from './types';

export function computeClanStats(members: Member[]): ClanStats {
  let alive = 0;
  let deceased = 0;
  let verifiedCount = 0;
  let maxGen = 0;
  const martyrs: Member[] = [];
  const genMap = new Map<number, GenerationStat>();

  for (const m of members) {
    if (m.status === 'alive') alive++;
    else deceased++;

    if (m.verified) verifiedCount++;
    if (m.is_martyr) martyrs.push(m);
    if (m.generation > maxGen) maxGen = m.generation;

    let g = genMap.get(m.generation);
    if (!g) {
      g = {
        generation: m.generation,
        total: 0,
        xuat_dinh: 0,
        vo_con_gai: 0,
        alive: 0,
        deceased: 0,
      };
      genMap.set(m.generation, g);
    }
    g.total++;
    if (m.member_type === 'xuat_dinh') g.xuat_dinh++;
    else g.vo_con_gai++;
    if (m.status === 'alive') g.alive++;
    else g.deceased++;
  }

  martyrs.sort((a, b) => a.generation - b.generation || a.full_name.localeCompare(b.full_name, 'vi'));
  const byGeneration = Array.from(genMap.values()).sort((a, b) => a.generation - b.generation);

  return {
    total: members.length,
    generations: maxGen,
    alive,
    deceased,
    martyrs_count: martyrs.length,
    verified_count: verifiedCount,
    unverified_count: members.length - verifiedCount,
    martyrs,
    by_generation: byGeneration,
  };
}

export function generateNextMemberId(members: Member[], generation: number): string {
  const prefix = `D${Math.max(1, generation)}_`;
  let maxNum = 0;
  for (const m of members) {
    if (m.id.startsWith(prefix)) {
      const numPart = Number(m.id.slice(prefix.length).split('_')[0]);
      if (!Number.isNaN(numPart) && numPart > maxNum) {
        maxNum = numPart;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export const CSV_COLUMNS: (keyof Member)[] = [
  'id',
  'full_name',
  'taboo_name',
  'gender',
  'member_type',
  'generation',
  'branch_name',
  'child_order',
  'is_eldest',
  'is_martyr',
  'status',
  'birth_date',
  'death_date',
  'lunar_death_date',
  'father_id',
  'mother_id',
  'spouse_id',
  'occupation',
  'workplace',
  'academic_degree',
  'academic_title',
  'awards',
  'address',
  'phone',
  'husband_family_info',
  'biography',
  'notes',
  'verified',
];

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function membersToCsv(members: Member[]): string {
  const header = CSV_COLUMNS.join(',');
  const rows = members.map((m) => CSV_COLUMNS.map((col) => escapeCsvCell(m[col])).join(','));
  // Prepend UTF-8 BOM so Microsoft Excel reads Vietnamese characters cleanly
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

export function parseCsvToRecords(csvText: string): Record<string, string>[] {
  const text = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmpty.length < 2) return [];

  const headers = nonEmpty[0].map((h) => h.trim());
  return nonEmpty.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });
}

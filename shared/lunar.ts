import type { LunarMemorialItem, Member } from './types';

/**
 * Vietnamese Astronomical Lunar Calendar (UTC+7 — Hồ Ngọc Đức algorithm).
 * Accurately converts between Gregorian (Dương lịch) and Vietnamese Lunar (Âm lịch)
 * dates for calculating upcoming ngày giỗ countdowns without external packages.
 */

const PI = Math.PI;
const VN_TIMEZONE = 7;

function INT(d: number): number {
  return Math.floor(d);
}

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

export function jdToDate(jd: number): { day: number; month: number; year: number } {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return { day, month, year };
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return INT(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L = L * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  leap: boolean;
}

export function convertSolar2Lunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = VN_TIMEZONE
): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth = lunarMonth - 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap };
}

export function convertLunar2Solar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = VN_TIMEZONE
): { day: number; month: number; year: number } {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (lunarLeap && lunarMonth !== leapMonth) {
      return { day: 0, month: 0, year: 0 };
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  }
  const monthStart = getNewMoonDay(k + off, timeZone);
  const nextMonthStart = getNewMoonDay(k + off + 1, timeZone);
  const maxDayInMonth = nextMonthStart - monthStart;
  const clampedDay = Math.min(lunarDay, maxDayInMonth);
  return jdToDate(monthStart + clampedDay - 1);
}

/**
 * Parse strings like "15/08", "5/1", "12/01 ÂL", "15-08" into { day, month }
 */
export function parseLunarDayMonth(raw: string): { day: number; month: number } | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/ÂL|AL|âm lịch/gi, '').trim();
  const match = cleaned.match(/^(\d{1,2})\s*[/-]\s*(\d{1,2})/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  if (day < 1 || day > 30 || month < 1 || month > 12) return null;
  return { day, month };
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLunarDateLabel(day: number, month: number): string {
  return `${pad2(day)}/${pad2(month)}`;
}

export function getLunarMonthName(month: number): string {
  if (month === 1) return 'Tháng Giêng';
  if (month === 12) return 'Tháng Chạp';
  return `Tháng ${month}`;
}

/**
 * Given a lunar day/month and a reference Date (defaults to today in local time),
 * compute the next Gregorian date and days remaining (>= 0).
 */
export function getNextSolarForLunar(
  lunarDay: number,
  lunarMonth: number,
  referenceDate = new Date()
): { solarDate: { day: number; month: number; year: number }; daysUntil: number } {
  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  const todayJd = jdFromDate(refDay, refMonth, refYear);
  const currentLunar = convertSolar2Lunar(refDay, refMonth, refYear);

  // Check candidate lunar years: currentLunar.year - 1, currentLunar.year, currentLunar.year + 1
  let bestSolar: { day: number; month: number; year: number } | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;

  for (const candYear of [currentLunar.year - 1, currentLunar.year, currentLunar.year + 1, currentLunar.year + 2]) {
    const solar = convertLunar2Solar(lunarDay, lunarMonth, candYear, false);
    if (solar.year === 0) continue;
    const candJd = jdFromDate(solar.day, solar.month, solar.year);
    const diff = candJd - todayJd;
    if (diff >= 0 && diff < bestDiff) {
      bestDiff = diff;
      bestSolar = solar;
    }
  }

  return {
    solarDate: bestSolar ?? { day: refDay, month: refMonth, year: refYear },
    daysUntil: Number.isFinite(bestDiff) ? bestDiff : 0,
  };
}

/**
 * Build complete lunar memorial list sorted chronologically by Lunar Month/Day (Tháng Giêng -> Tháng Chạp),
 * with exact next Gregorian date and countdown days.
 */
export function buildLunarMemorials(
  members: Member[],
  referenceDate = new Date()
): LunarMemorialItem[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const items: LunarMemorialItem[] = [];

  for (const m of members) {
    const parsed = parseLunarDayMonth(m.lunar_death_date);
    if (!parsed) continue;

    // Find spouse name
    let spouseName = '';
    if (m.spouse_id && byId.has(m.spouse_id)) {
      spouseName = byId.get(m.spouse_id)!.full_name;
    } else {
      const reverseSpouse = members.find((other) => other.spouse_id === m.id);
      if (reverseSpouse) spouseName = reverseSpouse.full_name;
    }

    const { solarDate, daysUntil } = getNextSolarForLunar(parsed.day, parsed.month, referenceDate);

    items.push({
      member_id: m.id,
      full_name: m.full_name,
      taboo_name: m.taboo_name,
      generation: m.generation,
      member_type: m.member_type,
      is_eldest: Boolean(m.is_eldest),
      is_martyr: Boolean(m.is_martyr),
      spouse_name: spouseName,
      lunar_date: formatLunarDateLabel(parsed.day, parsed.month),
      lunar_day: parsed.day,
      lunar_month: parsed.month,
      next_solar_date: `${pad2(solarDate.day)}/${pad2(solarDate.month)}/${solarDate.year}`,
      next_solar_iso: `${solarDate.year}-${pad2(solarDate.month)}-${pad2(solarDate.day)}`,
      days_until: daysUntil,
      birth_date: m.birth_date,
      death_date: m.death_date,
    });
  }

  items.sort((a, b) => {
    if (a.lunar_month !== b.lunar_month) return a.lunar_month - b.lunar_month;
    if (a.lunar_day !== b.lunar_day) return a.lunar_day - b.lunar_day;
    return a.generation - b.generation;
  });

  return items;
}

export function getTodayLunarSummary(referenceDate = new Date()): {
  solarLabel: string;
  lunarLabel: string;
  lunar: LunarDate;
} {
  const d = referenceDate.getDate();
  const m = referenceDate.getMonth() + 1;
  const y = referenceDate.getFullYear();
  const lunar = convertSolar2Lunar(d, m, y);
  return {
    solarLabel: `${pad2(d)}/${pad2(m)}/${y}`,
    lunarLabel: `${pad2(lunar.day)}/${pad2(lunar.month)}${lunar.leap ? ' nhuận' : ''}/${lunar.year} ÂL`,
    lunar,
  };
}

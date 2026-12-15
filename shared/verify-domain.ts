import assert from 'node:assert/strict';
import { calculateKinship } from './kinship';
import { buildLunarMemorials, convertLunar2Solar, convertSolar2Lunar } from './lunar';
import { checkTabooName } from './taboo';
import { db, initDatabase } from '../server/db';
import { seedDemoData } from '../server/seed';
import type { Member } from './types';

initDatabase();
seedDemoData(false);

const members = db.prepare('SELECT * FROM members').all() as unknown as Member[];
console.log(`Loaded ${members.length} seeded members.`);
assert.ok(members.length >= 45, 'Expected rich seeded family tree');

// 1. Lunar calendar roundtrip checks (Tết Nguyên Đán 2026 = 17/02/2026 DL = 01/01/2026 ÂL)
const tet2026 = convertSolar2Lunar(17, 2, 2026);
assert.equal(tet2026.day, 1);
assert.equal(tet2026.month, 1);
assert.equal(tet2026.year, 2026);
const backToSolar = convertLunar2Solar(1, 1, 2026);
assert.deepEqual(backToSolar, { day: 17, month: 2, year: 2026 });

const memorials = buildLunarMemorials(members);
assert.ok(memorials.length >= 18, `Expected >= 18 lunar memorials, got ${memorials.length}`);
console.log(`Lunar calendar OK! ${memorials.length} memorials, nearest in ${Math.min(...memorials.map((m) => m.days_until))} days.`);

// 2. Kinship tests matching Video 2 examples!
// Siblings: Nguyễn Văn Hán (1990, con thứ 2) vs Nguyễn Văn Khỏi (1986, con trưởng)
const k1 = calculateKinship(members, 'D6_003', 'D6_001');
assert.ok(k1);
assert.equal(k1.aCallsB, 'Anh trai');
assert.equal(k1.bCallsA, 'Em trai');

// Cousins same gen: Nguyễn Văn Hán (Chi 1 - con ông Quang, con trưởng ông Đức) vs Nguyễn Văn Hữu (con ông Cường, con thứ 2 ông Đức)
const k2 = calculateKinship(members, 'D6_003', 'D6_006');
assert.ok(k2);
assert.equal(k2.aCallsB, 'Em họ');
assert.equal(k2.bCallsA, 'Anh họ');

// Cross-generation in-law: Nguyễn Văn Hán (D6_003, cháu cụ Khang qua con trưởng Đức) vs Trương Thị Sáu (D4_005, vợ ông Lễ - em trai ông Đức!) -> Hán gọi bà Sáu là Bà thím!
// Wait: let's also test Nguyễn Văn Đàn (D6_008, cháu nội bà Trương Thị Sáu D4_005) -> Bà nội / Cháu nội
const k3 = calculateKinship(members, 'D6_008', 'D4_005');
assert.ok(k3);
assert.equal(k3.aCallsB, 'Bà nội');
assert.equal(k3.bCallsA, 'Cháu nội');

// Chú / Thím test: Nguyễn Văn Khỏi (D6_001, con ông Quang - con trưởng) vs Trần Thị Thu (D5_004, vợ ông Cường - em trai ông Quang) -> Thím / Cháu!
const k4 = calculateKinship(members, 'D6_001', 'D5_004');
assert.ok(k4);
assert.equal(k4.aCallsB, 'Thím');
assert.equal(k4.bCallsA, 'Cháu');

// Bác vs Chú test: Nguyễn Văn Hữu (D6_006, con ông Cường - con thứ 2) vs Nguyễn Văn Quang (D5_001, anh trai ông Cường) -> Bác / Cháu!
const k5 = calculateKinship(members, 'D6_006', 'D5_001');
assert.ok(k5);
assert.equal(k5.aCallsB, 'Bác');
assert.equal(k5.bCallsA, 'Cháu');

console.log('Kinship engine OK!', {
  siblings: `${k1.aCallsB} / ${k1.bCallsA}`,
  cousins: `${k2.aCallsB} / ${k2.bCallsA}`,
  grandma: `${k3.aCallsB} / ${k3.bCallsA}`,
  auntInLaw: `${k4.aCallsB} / ${k4.bCallsA}`,
  elderUncle: `${k5.aCallsB} / ${k5.bCallsA}`,
});

// 3. Taboo-name tests
const t1 = checkTabooName(members, 'Nguyễn Minh Trực', 'D6_003');
assert.equal(t1.overallStatus, 'danger');
const t2 = checkTabooName(members, 'Nguyễn Gia Khánh', 'D6_003');
assert.equal(t2.overallStatus, 'safe');
console.log('Taboo checker OK!', { truc: t1.overallStatus, khanh: t2.overallStatus });

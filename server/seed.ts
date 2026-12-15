import { createInitialDemoDataset } from '../shared/seedData';
import { db } from './db';

export function seedDemoData(forceReset = false): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM members').get() as { cnt: number };
  if (!forceReset && countRow.cnt > 0) {
    return;
  }

  const { members, proposals } = createInitialDemoDataset();

  db.exec('BEGIN TRANSACTION');
  try {
    if (forceReset) {
      db.exec('DELETE FROM member_photos; DELETE FROM proposals; DELETE FROM members;');
    }

    const insertStmt = db.prepare(`
      INSERT INTO members (
        id, full_name, taboo_name, gender, member_type, generation, branch_name,
        child_order, is_eldest, is_martyr, status, birth_date, death_date,
        lunar_death_date, father_id, mother_id, spouse_id, avatar_url,
        occupation, workplace, academic_degree, academic_title, awards,
        address, phone, husband_family_info, biography, notes,
        verified, verified_by, verified_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?
      )
    `);

    for (const m of members) {
      insertStmt.run(
        m.id,
        m.full_name,
        m.taboo_name,
        m.gender,
        m.member_type,
        m.generation,
        m.branch_name,
        m.child_order,
        m.is_eldest,
        m.is_martyr,
        m.status,
        m.birth_date,
        m.death_date,
        m.lunar_death_date,
        m.father_id,
        m.mother_id,
        m.spouse_id,
        m.avatar_url,
        m.occupation,
        m.workplace,
        m.academic_degree,
        m.academic_title,
        m.awards,
        m.address,
        m.phone,
        m.husband_family_info,
        m.biography,
        m.notes,
        m.verified,
        m.verified_by,
        m.verified_at,
        m.created_at,
        m.updated_at
      );
    }

    const propStmt = db.prepare(`
      INSERT INTO proposals (
        action_type, target_member_id, proposer_name, proposer_contact,
        proposer_relation, reason, payload_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of proposals) {
      propStmt.run(
        p.action_type,
        p.target_member_id,
        p.proposer_name,
        p.proposer_contact,
        p.proposer_relation,
        p.reason,
        p.payload_json,
        p.status,
        p.created_at
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

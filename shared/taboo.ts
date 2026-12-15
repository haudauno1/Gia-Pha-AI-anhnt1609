import type { Member, TabooCheckResult, TabooMatch } from './types';

/**
 * Vietnamese Taboo-Name Checker ("Tra Cứu Tránh Phạm Húy")
 *
 * Checks a proposed baby name against:
 * 1. Ancestor `taboo_name` (Tên húy / Tên tự / Hiệu) — highest severity
 * 2. Ancestor given name (tên chính) in upper generations — especially direct ancestors (trực hệ)
 * Supports both exact accented matching and accent-insensitive base Vietnamese matching.
 */

const COMMON_SURNAMES = new Set([
  'nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo',
  'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'truong', 'dinh', 'doan',
  'lam', 'trinh', 'dao', 'cao', 'luong', 'ta', 'mai', 'chu', 'thai', 'to',
]);

const COMMON_MIDDLE_FILLERS = new Set(['van', 'thi', 'duc', 'minh', 'quoc', 'gia', 'hoang', 'ngoc', 'thanh', 'xuan', 'bao', 'anh', 'huu', 'cong', 'dinh']);

export function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTokens(raw: string): string[] {
  return raw
    .trim()
    .split(/[\s,.;:/()-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function getDirectAncestorIds(members: Member[], parentId?: string | null): Set<string> {
  const result = new Set<string>();
  if (!parentId) return result;
  const byId = new Map(members.map((m) => [m.id, m]));
  const queue: string[] = [parentId];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (result.has(id)) continue;
    const m = byId.get(id);
    if (!m) continue;
    result.add(id);
    if (m.father_id) queue.push(m.father_id);
    if (m.mother_id) queue.push(m.mother_id);
    if (m.spouse_id && !result.has(m.spouse_id)) {
      // Include spouse of direct ancestor (e.g., bà nội, cụ bà)
      result.add(m.spouse_id);
    }
  }
  return result;
}

export function checkTabooName(
  members: Member[],
  proposedFullName: string,
  parentMemberId?: string | null
): TabooCheckResult {
  const cleaned = proposedFullName.trim();
  const rawTokens = getTokens(cleaned);
  const givenName = rawTokens.length > 0 ? rawTokens[rawTokens.length - 1] : cleaned;
  const normGiven = normalizeVietnamese(givenName);

  // Also check meaningful middle/given words (excluding common surname at index 0)
  const candidateTokens = rawTokens
    .map((raw, idx) => ({ raw, norm: normalizeVietnamese(raw), isGiven: idx === rawTokens.length - 1, isSurname: idx === 0 && rawTokens.length > 1 }))
    .filter((t) => t.norm.length >= 2 && !(t.isSurname && COMMON_SURNAMES.has(t.norm)));

  const directAncestors = getDirectAncestorIds(members, parentMemberId);
  const parent = parentMemberId ? members.find((m) => m.id === parentMemberId) : null;
  const childGeneration = parent ? parent.generation + 1 : 99;

  const matches: TabooMatch[] = [];
  const seenKey = new Set<string>();

  for (const m of members) {
    // Only consider elders / ancestors (higher generations or deceased elders)
    if (m.generation >= childGeneration && m.status === 'alive') continue;

    const isDirect = directAncestors.has(m.id);

    // 1. Check Tên Húy / Hiệu (taboo_name)
    if (m.taboo_name && m.taboo_name.trim()) {
      const tabooAll = getTokens(m.taboo_name);
      const tabooCore = tabooAll.length > 0 ? tabooAll[tabooAll.length - 1] : '';
      const tabooTokens = tabooAll.filter(
        (tok) => !['tu', 'hieu', 'huy', 'ten', 'phuc', 'my', 'thi', 'van'].includes(normalizeVietnamese(tok))
      );
      const effectiveTabooTokens = tabooTokens.length > 0 ? tabooTokens : tabooCore ? [tabooCore] : [];

      for (const cand of candidateTokens) {
        // Ignore common middle fillers (Minh, Đức, Văn...) unless it's the actual given name
        if (!cand.isGiven && COMMON_MIDDLE_FILLERS.has(cand.norm)) continue;

        for (const tTok of effectiveTabooTokens) {
          const exactSame = cand.raw.toLowerCase() === tTok.toLowerCase();
          const normSame = cand.norm === normalizeVietnamese(tTok);
          if (exactSame || (normSame && cand.isGiven)) {
            const key = `${m.id}:taboo:${cand.norm}`;
            if (seenKey.has(key)) continue;
            seenKey.add(key);

            const severity: TabooMatch['severity'] = exactSame
              ? isDirect || m.generation <= 3
                ? 'high'
                : 'medium'
              : 'low';

            matches.push({
              member: m,
              matchedField: 'taboo_name',
              matchedToken: tTok,
              severity,
              reason: exactSame
                ? `Trùng chính xác chữ "${tTok}" trong Tên húy/Hiệu ("${m.taboo_name}") của ${m.full_name} (Đời ${m.generation}).`
                : `Gần âm với chữ "${tTok}" trong Tên húy ("${m.taboo_name}") của ${m.full_name} (Đời ${m.generation}).`,
              isDirectAncestor: isDirect,
            });
          }
        }
      }
    }

    // 2. Check Ancestor's Given Name (last word of full_name)
    const mTokens = getTokens(m.full_name);
    if (mTokens.length > 0) {
      const ancestorGiven = mTokens[mTokens.length - 1];
      const normAncestorGiven = normalizeVietnamese(ancestorGiven);

      // Compare proposed given name with ancestor given name
      if (normGiven && normAncestorGiven && normGiven === normAncestorGiven) {
        const exact = givenName.toLowerCase() === ancestorGiven.toLowerCase();
        const key = `${m.id}:name:${normGiven}`;
        if (!seenKey.has(key)) {
          seenKey.add(key);
          const severity: TabooMatch['severity'] = !exact
            ? 'low'
            : isDirect || m.generation <= 2
            ? 'high'
            : m.status === 'deceased' || m.generation <= 4
            ? 'medium'
            : 'low';

          matches.push({
            member: m,
            matchedField: 'full_name',
            matchedToken: ancestorGiven,
            severity,
            reason: exact
              ? `Tên chính "${givenName}" trùng tên của ${isDirect ? 'tổ tiên trực hệ ' : ''}${m.full_name} (Đời ${m.generation}${m.status === 'deceased' ? ', đã khuất' : ''}).`
              : `Tên chính "${givenName}" gần âm (khác dấu) với tên "${ancestorGiven}" của ${m.full_name} (Đời ${m.generation}).`,
            isDirectAncestor: isDirect,
          });
        }
      }

      // Also check if a non-filler middle name matches a high-generation direct ancestor's given name
      for (const cand of candidateTokens) {
        if (cand.isGiven || COMMON_MIDDLE_FILLERS.has(cand.norm)) continue;
        if (cand.norm === normAncestorGiven && (isDirect || m.generation <= 2)) {
          const key = `${m.id}:mid:${cand.norm}`;
          if (!seenKey.has(key)) {
            seenKey.add(key);
            matches.push({
              member: m,
              matchedField: 'full_name',
              matchedToken: ancestorGiven,
              severity: 'medium',
              reason: `Tên đệm "${cand.raw}" trùng tên chính "${ancestorGiven}" của cụ ${m.full_name} (Đời ${m.generation}).`,
              isDirectAncestor: isDirect,
            });
          }
        }
      }
    }
  }

  // Sort matches: high first, then direct ancestors, then lower generation number (older ancestors)
  const severityRank = { high: 0, medium: 1, low: 2 };
  matches.sort((a, b) => {
    if (severityRank[a.severity] !== severityRank[b.severity]) {
      return severityRank[a.severity] - severityRank[b.severity];
    }
    if (a.isDirectAncestor !== b.isDirectAncestor) {
      return a.isDirectAncestor ? -1 : 1;
    }
    return a.member.generation - b.member.generation;
  });

  const highCount = matches.filter((m) => m.severity === 'high').length;
  const mediumCount = matches.filter((m) => m.severity === 'medium').length;

  let overallStatus: TabooCheckResult['overallStatus'] = 'safe';
  let summary = `Tên "${cleaned}" không trùng tên húy hay tên chính của các cụ đời trên — An toàn để đặt tên.`;

  if (highCount > 0) {
    overallStatus = 'danger';
    summary = `Phát hiện ${highCount} trường hợp PHẠM HÚY NẶNG (trùng tên húy hoặc tổ tiên trực hệ/đời đầu). Nên đổi tên khác để giữ lễ nghĩa dòng tộc.`;
  } else if (mediumCount > 0 || matches.length > 0) {
    overallStatus = 'warning';
    summary = `Phát hiện ${matches.length} trường hợp trùng/gần trùng tên các bậc tiền bối trong họ. Gia đình nên cân nhắc hoặc hỏi ý kiến các cụ trong chi.`;
  }

  return {
    inputName: cleaned,
    givenName,
    overallStatus,
    summary,
    matches,
  };
}

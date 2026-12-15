import type { KinshipResult, KinshipStep, Member } from './types';

/**
 * Automatic 2-Way Vietnamese Kinship & Honorifics Engine
 * ("Tra Cứu Danh Xưng Vai Vế Tự Động")
 *
 * Computes accurate Vietnamese family titles (A gọi B, B gọi A) using:
 * - Generation gap (Đời thứ)
 * - Direct lineage vs Collateral branch (Trực hệ vs Bàng hệ)
 * - Branch seniority (Vai trên / Vai dưới — e.g. Bác vs Chú, Anh họ vs Em họ, even if younger in age!)
 * - Paternal vs Maternal side (Nội vs Ngoại — Cô/Chú/Bác vs Cậu/Dì/Mợ)
 * - In-law relationships (Vợ/Chồng, Con dâu/Con rể, Thím, Bác gái, Chị dâu, Anh rể, Bố mẹ chồng/vợ)
 */

interface ParentEdge {
  parentId: string;
  isMaternal: boolean; // true if stepping through mother
}

function isBloodline(m: Member): boolean {
  return m.member_type === 'xuat_dinh' || m.member_type === 'con_gai';
}

function getBirthYear(m: Member): number | null {
  const match = (m.birth_date || '').match(/(1[7-9]\d{2}|20\d{2})/);
  return match ? Number(match[1]) : null;
}

function buildLookup(members: Member[]) {
  const byId = new Map<string, Member>();
  const spousesOf = new Map<string, Member[]>();
  const childrenOf = new Map<string, Member[]>();

  for (const m of members) {
    byId.set(m.id, m);
    spousesOf.set(m.id, []);
    childrenOf.set(m.id, []);
  }

  for (const m of members) {
    if (m.spouse_id && byId.has(m.spouse_id)) {
      const partner = byId.get(m.spouse_id)!;
      if (!spousesOf.get(m.id)!.some((s) => s.id === partner.id)) {
        spousesOf.get(m.id)!.push(partner);
      }
      if (!spousesOf.get(partner.id)!.some((s) => s.id === m.id)) {
        spousesOf.get(partner.id)!.push(m);
      }
    }
    if (m.father_id && byId.has(m.father_id)) {
      childrenOf.get(m.father_id)!.push(m);
    }
    if (m.mother_id && byId.has(m.mother_id)) {
      childrenOf.get(m.mother_id)!.push(m);
    }
  }

  return { byId, spousesOf, childrenOf };
}

/**
 * Returns chain from bloodline member UP to the root ancestor: [member, parent, grandparent, ...]
 */
function getAncestorChain(
  member: Member,
  byId: Map<string, Member>
): { member: Member; viaMother: boolean }[] {
  const chain: { member: Member; viaMother: boolean }[] = [{ member, viaMother: false }];
  const visited = new Set<string>([member.id]);
  let curr = member;

  while (true) {
    // Prefer bloodline parent so we trace within the clan lineage cleanly
    const father = curr.father_id ? byId.get(curr.father_id) : undefined;
    const mother = curr.mother_id ? byId.get(curr.mother_id) : undefined;
    let nextParent: Member | undefined;
    let viaMother = false;

    if (father && isBloodline(father) && !visited.has(father.id)) {
      nextParent = father;
      viaMother = false;
    } else if (mother && isBloodline(mother) && !visited.has(mother.id)) {
      nextParent = mother;
      viaMother = true;
    } else if (father && !visited.has(father.id)) {
      nextParent = father;
      viaMother = false;
    } else if (mother && !visited.has(mother.id)) {
      nextParent = mother;
      viaMother = true;
    }

    if (!nextParent) break;
    visited.add(nextParent.id);
    chain.push({ member: nextParent, viaMother });
    curr = nextParent;
  }

  return chain;
}

/**
 * Compares seniority of two siblings (same parent):
 * Returns -1 if x is senior (Anh/Chị), +1 if y is senior, 0 if undetermined.
 */
function compareSiblingSeniority(x: Member, y: Member): number {
  if (x.is_eldest && !y.is_eldest) return -1;
  if (!x.is_eldest && y.is_eldest) return 1;
  if (x.child_order && y.child_order && x.child_order !== y.child_order) {
    return x.child_order < y.child_order ? -1 : 1;
  }
  const bx = getBirthYear(x);
  const by = getBirthYear(y);
  if (bx !== null && by !== null && bx !== by) {
    return bx < by ? -1 : 1;
  }
  return x.id.localeCompare(y.id);
}

/**
 * Given a bloodline pair (u, v) where u and v share an ancestor in the clan,
 * determine core Vietnamese kinship titles between bloodline members u and v.
 */
function resolveBloodlineKinship(
  u: Member,
  v: Member,
  byId: Map<string, Member>
): {
  uCallsV: string;
  vCallsU: string;
  lca: Member | null;
  stepsU: number; // distance from u to LCA
  stepsV: number; // distance from v to LCA
  uBranchChild: Member | null; // child of LCA on u's side
  vBranchChild: Member | null; // child of LCA on v's side
  isUBranchSenior: boolean; // true if u's branch is senior to v's branch
  uViaMotherToLca: boolean; // true if u reaches LCA through mother at immediate parent
  vViaMotherToLca: boolean;
  path: KinshipStep[];
} {
  const chainU = getAncestorChain(u, byId);
  const chainV = getAncestorChain(v, byId);

  const indexV = new Map<string, number>();
  chainV.forEach((node, idx) => indexV.set(node.member.id, idx));

  let lcaIdxU = -1;
  let lcaIdxV = -1;
  for (let i = 0; i < chainU.length; i++) {
    const id = chainU[i].member.id;
    if (indexV.has(id)) {
      lcaIdxU = i;
      lcaIdxV = indexV.get(id)!;
      break;
    }
  }

  if (lcaIdxU === -1) {
    // Disconnected fallback using generation difference
    const genDiff = u.generation - v.generation;
    const path: KinshipStep[] = [
      { member_id: u.id, full_name: u.full_name, generation: u.generation, relation_label: 'Thành viên A' },
      { member_id: v.id, full_name: v.full_name, generation: v.generation, relation_label: 'Thành viên B' },
    ];
    if (genDiff === 0) {
      return {
        uCallsV: v.gender === 'male' ? 'Anh / Em họ' : 'Chị / Em họ',
        vCallsU: u.gender === 'male' ? 'Anh / Em họ' : 'Chị / Em họ',
        lca: null,
        stepsU: 0,
        stepsV: 0,
        uBranchChild: null,
        vBranchChild: null,
        isUBranchSenior: true,
        uViaMotherToLca: false,
        vViaMotherToLca: false,
        path,
      };
    }
    const elder = genDiff > 0 ? v : u;
    const younger = genDiff > 0 ? u : v;
    const gap = Math.abs(genDiff);
    const elderTitle =
      gap === 1
        ? elder.gender === 'male'
          ? 'Bác / Chú'
          : 'Bác / Cô'
        : gap === 2
        ? elder.gender === 'male'
          ? 'Ông'
          : 'Bà'
        : elder.gender === 'male'
        ? 'Cụ ông'
        : 'Cụ bà';
    const youngerTitle = gap === 1 ? 'Cháu' : gap === 2 ? 'Cháu' : 'Chắt';
    return {
      uCallsV: genDiff > 0 ? elderTitle : youngerTitle,
      vCallsU: genDiff > 0 ? youngerTitle : elderTitle,
      lca: null,
      stepsU: Math.max(0, genDiff),
      stepsV: Math.max(0, -genDiff),
      uBranchChild: null,
      vBranchChild: null,
      isUBranchSenior: genDiff < 0,
      uViaMotherToLca: false,
      vViaMotherToLca: false,
      path,
    };
  }

  const lca = chainU[lcaIdxU].member;
  const stepsU = lcaIdxU;
  const stepsV = lcaIdxV;
  const uBranchChild = stepsU > 0 ? chainU[stepsU - 1].member : null;
  const vBranchChild = stepsV > 0 ? chainV[stepsV - 1].member : null;

  const isUBranchSenior =
    uBranchChild && vBranchChild
      ? compareSiblingSeniority(uBranchChild, vBranchChild) < 0
      : stepsU < stepsV;

  const uViaMotherToLca = stepsU >= 1 ? chainU[1].viaMother : false;
  const vViaMotherToLca = stepsV >= 1 ? chainV[1].viaMother : false;

  // Build readable lineage path: u -> ... -> LCA -> ... -> v
  const path: KinshipStep[] = [];
  for (let i = 0; i <= lcaIdxU; i++) {
    const node = chainU[i].member;
    let label = i === 0 ? 'Điểm bắt đầu' : i === lcaIdxU ? 'Tổ chung' : `Đời trên (+${i})`;
    if (i === 0 && lcaIdxU === 0) label = 'Tổ trực hệ';
    path.push({
      member_id: node.id,
      full_name: node.full_name,
      generation: node.generation,
      relation_label: label,
    });
  }
  for (let j = lcaIdxV - 1; j >= 0; j--) {
    const node = chainV[j].member;
    path.push({
      member_id: node.id,
      full_name: node.full_name,
      generation: node.generation,
      relation_label: j === 0 ? 'Đích tra cứu' : `Nhánh dưới (Đời ${node.generation})`,
    });
  }

  // Helper to get directional call from "lower/same" -> "upper/same"
  const getDirectPair = (
    ancestor: Member,
    descendant: Member,
    depth: number,
    descViaMother: boolean
  ): { descCallsAnc: string; ancCallsDesc: string } => {
    const isMaleAnc = ancestor.gender === 'male';
    if (depth === 1) {
      return {
        descCallsAnc: isMaleAnc ? 'Bố' : 'Mẹ',
        ancCallsDesc: descendant.gender === 'male' ? 'Con trai' : 'Con gái',
      };
    }
    if (depth === 2) {
      const side = descViaMother ? 'ngoại' : 'nội';
      return {
        descCallsAnc: isMaleAnc ? `Ông ${side}` : `Bà ${side}`,
        ancCallsDesc: descViaMother ? 'Cháu ngoại' : 'Cháu nội',
      };
    }
    if (depth === 3) {
      return {
        descCallsAnc: isMaleAnc ? 'Cụ ông' : 'Cụ bà',
        ancCallsDesc: 'Chắt',
      };
    }
    if (depth === 4) {
      return {
        descCallsAnc: isMaleAnc ? 'Kỵ ông' : 'Kỵ bà',
        ancCallsDesc: 'Chút (Chít)',
      };
    }
    return {
      descCallsAnc: isMaleAnc ? `Cụ tổ (trên ${depth} đời)` : `Cụ tổ bà (trên ${depth} đời)`,
      ancCallsDesc: `Hậu duệ (dưới ${depth} đời)`,
    };
  };

  // Case 1: Direct ancestor/descendant (V is ancestor of U)
  if (stepsV === 0 && stepsU > 0) {
    const { descCallsAnc, ancCallsDesc } = getDirectPair(v, u, stepsU, uViaMotherToLca);
    return {
      uCallsV: descCallsAnc,
      vCallsU: ancCallsDesc,
      lca,
      stepsU,
      stepsV,
      uBranchChild,
      vBranchChild,
      isUBranchSenior: false,
      uViaMotherToLca,
      vViaMotherToLca,
      path,
    };
  }

  // Case 2: Direct ancestor/descendant (U is ancestor of V)
  if (stepsU === 0 && stepsV > 0) {
    const { descCallsAnc, ancCallsDesc } = getDirectPair(u, v, stepsV, vViaMotherToLca);
    return {
      uCallsV: ancCallsDesc,
      vCallsU: descCallsAnc,
      lca,
      stepsU,
      stepsV,
      uBranchChild,
      vBranchChild,
      isUBranchSenior: true,
      uViaMotherToLca,
      vViaMotherToLca,
      path,
    };
  }

  // Case 3: Full / half siblings (stepsU === 1 && stepsV === 1)
  if (stepsU === 1 && stepsV === 1) {
    if (isUBranchSenior) {
      return {
        uCallsV: v.gender === 'male' ? 'Em trai' : 'Em gái',
        vCallsU: u.gender === 'male' ? 'Anh trai' : 'Chị gái',
        lca,
        stepsU,
        stepsV,
        uBranchChild,
        vBranchChild,
        isUBranchSenior: true,
        uViaMotherToLca,
        vViaMotherToLca,
        path,
      };
    } else {
      return {
        uCallsV: v.gender === 'male' ? 'Anh trai' : 'Chị gái',
        vCallsU: u.gender === 'male' ? 'Em trai' : 'Em gái',
        lca,
        stepsU,
        stepsV,
        uBranchChild,
        vBranchChild,
        isUBranchSenior: false,
        uViaMotherToLca,
        vViaMotherToLca,
        path,
      };
    }
  }

  // Case 4: Same generation cousins (stepsU === stepsV >= 2)
  if (stepsU === stepsV) {
    if (isUBranchSenior) {
      return {
        uCallsV: 'Em họ',
        vCallsU: u.gender === 'male' ? 'Anh họ' : 'Chị họ',
        lca,
        stepsU,
        stepsV,
        uBranchChild,
        vBranchChild,
        isUBranchSenior: true,
        uViaMotherToLca,
        vViaMotherToLca,
        path,
      };
    } else {
      return {
        uCallsV: v.gender === 'male' ? 'Anh họ' : 'Chị họ',
        vCallsU: 'Em họ',
        lca,
        stepsU,
        stepsV,
        uBranchChild,
        vBranchChild,
        isUBranchSenior: false,
        uViaMotherToLca,
        vViaMotherToLca,
        path,
      };
    }
  }

  // Case 5: Collateral different generations (stepsU !== stepsV)
  // Helper: lower calls upper
  const getCollateralUpperTitle = (
    upper: Member,
    gap: number,
    upperBranchIsSenior: boolean,
    lowerParentIsMother: boolean,
    isImmediateUncleAunt: boolean
  ): { lowerCallsUpper: string; upperCallsLower: string } => {
    const isMale = upper.gender === 'male';
    const suffix = isImmediateUncleAunt ? '' : ' họ';

    if (gap === 1) {
      if (lowerParentIsMother) {
        // Maternal side (Bên ngoại)
        if (isMale) {
          return {
            lowerCallsUpper: upperBranchIsSenior ? `Bác / Cậu${suffix}` : `Cậu${suffix}`,
            upperCallsLower: 'Cháu',
          };
        }
        return {
          lowerCallsUpper: upperBranchIsSenior ? `Bác gái / Dì${suffix}` : `Dì${suffix}`,
          upperCallsLower: 'Cháu',
        };
      }
      // Paternal side (Bên nội — chuẩn Bắc Bộ / truyền thống dòng họ)
      if (isMale) {
        return {
          lowerCallsUpper: upperBranchIsSenior ? `Bác${suffix}` : `Chú${suffix}`,
          upperCallsLower: 'Cháu',
        };
      }
      return {
        lowerCallsUpper: upperBranchIsSenior ? `Bác gái${suffix}` : `Cô${suffix}`,
        upperCallsLower: 'Cháu',
      };
    }

    if (gap === 2) {
      if (isMale) {
        return {
          lowerCallsUpper: upperBranchIsSenior ? 'Ông bác' : 'Ông chú',
          upperCallsLower: 'Cháu',
        };
      }
      return {
        lowerCallsUpper: upperBranchIsSenior ? 'Bà bác' : 'Bà cô',
        upperCallsLower: 'Cháu',
      };
    }

    if (gap === 3) {
      return {
        lowerCallsUpper: isMale ? 'Cụ ông' : 'Cụ bà',
        upperCallsLower: 'Chắt',
      };
    }

    return {
      lowerCallsUpper: isMale ? `Cụ kỵ (trên ${gap} đời)` : `Cụ kỵ bà (trên ${gap} đời)`,
      upperCallsLower: `Cháu chắt (dưới ${gap} đời)`,
    };
  };

  if (stepsU > stepsV) {
    // V is higher generation than U
    const gap = stepsU - stepsV;
    const isImmediate = stepsV === 1 && stepsU === 2;
    const { lowerCallsUpper, upperCallsLower } = getCollateralUpperTitle(
      v,
      gap,
      !isUBranchSenior,
      uViaMotherToLca,
      isImmediate
    );
    return {
      uCallsV: lowerCallsUpper,
      vCallsU: upperCallsLower,
      lca,
      stepsU,
      stepsV,
      uBranchChild,
      vBranchChild,
      isUBranchSenior,
      uViaMotherToLca,
      vViaMotherToLca,
      path,
    };
  } else {
    // U is higher generation than V
    const gap = stepsV - stepsU;
    const isImmediate = stepsU === 1 && stepsV === 2;
    const { lowerCallsUpper, upperCallsLower } = getCollateralUpperTitle(
      u,
      gap,
      isUBranchSenior,
      vViaMotherToLca,
      isImmediate
    );
    return {
      uCallsV: upperCallsLower,
      vCallsU: lowerCallsUpper,
      lca,
      stepsU,
      stepsV,
      uBranchChild,
      vBranchChild,
      isUBranchSenior,
      uViaMotherToLca,
      vViaMotherToLca,
      path,
    };
  }
}

/**
 * Transforms a bloodline call title into the corresponding in-law spouse title.
 * Example: if A calls X "Chú", then A calls X's wife "Thím"!
 */
function transformToSpouseTitle(baseTitle: string, spouseGender: 'male' | 'female'): string {
  const t = baseTitle.trim();
  const isWife = spouseGender === 'female';

  if (t === 'Bố') return 'Mẹ';
  if (t === 'Mẹ') return 'Bố';
  if (t === 'Ông nội') return 'Bà nội';
  if (t === 'Bà nội') return 'Ông nội';
  if (t === 'Ông ngoại') return 'Bà ngoại';
  if (t === 'Bà ngoại') return 'Ông ngoại';
  if (t === 'Cụ ông') return 'Cụ bà';
  if (t === 'Cụ bà') return 'Cụ ông';
  if (t === 'Kỵ ông') return 'Kỵ bà';
  if (t === 'Kỵ bà') return 'Kỵ ông';

  if (t === 'Con trai') return 'Con dâu';
  if (t === 'Con gái') return 'Con rể';
  if (t === 'Cháu' || t === 'Cháu nội' || t === 'Cháu ngoại') return isWife ? 'Cháu dâu' : 'Cháu rể';
  if (t === 'Chắt') return isWife ? 'Chắt dâu' : 'Chắt rể';

  if (t === 'Anh trai') return 'Chị dâu';
  if (t === 'Chị gái') return 'Anh rể';
  if (t === 'Em trai') return 'Em dâu';
  if (t === 'Em gái') return 'Em rể';

  if (t === 'Anh họ') return 'Chị dâu họ';
  if (t === 'Chị họ') return 'Anh rể họ';
  if (t === 'Em họ') return isWife ? 'Em dâu họ' : 'Em rể họ';

  if (t === 'Bác') return 'Bác gái';
  if (t === 'Bác họ') return 'Bác gái họ';
  if (t === 'Bác gái') return 'Bác trai (Dượng)';
  if (t === 'Bác gái họ') return 'Bác rể họ';
  if (t === 'Chú') return 'Thím';
  if (t === 'Chú họ') return 'Thím họ';
  if (t === 'Cô') return 'Chú (Dượng)';
  if (t === 'Cô họ') return 'Chú rể họ';
  if (t === 'Cậu' || t === 'Bác / Cậu') return 'Mợ';
  if (t === 'Cậu họ' || t === 'Bác / Cậu họ') return 'Mợ họ';
  if (t === 'Dì' || t === 'Bác gái / Dì') return 'Chú (Dượng)';
  if (t === 'Dì họ' || t === 'Bác gái / Dì họ') return 'Dượng họ';

  if (t === 'Ông bác') return 'Bà bác';
  if (t === 'Bà bác') return 'Ông bác';
  if (t === 'Ông chú') return 'Bà thím';
  if (t === 'Bà cô') return 'Ông dượng';

  return isWife ? `Vợ của ${t}` : `Chồng của ${t}`;
}

/**
 * Adjusts how an in-law calls their spouse's parents / siblings (e.g., Bố chồng, Mẹ chồng, Con dâu).
 */
function adjustInLawPerspective(
  callToRelative: string,
  relativeCallToInLaw: string,
  inLaw: Member,
  isInLawCalling: boolean
): { callToRel: string; relCallsInLaw: string } {
  const isWifeInLaw = inLaw.gender === 'female';
  let c1 = callToRelative;
  let c2 = relativeCallToInLaw;

  if (c1 === 'Bố') c1 = isWifeInLaw ? 'Bố chồng' : 'Bố vợ';
  if (c1 === 'Mẹ') c1 = isWifeInLaw ? 'Mẹ chồng' : 'Mẹ vợ';
  if (c2 === 'Con trai' || c2 === 'Con gái') c2 = isWifeInLaw ? 'Con dâu' : 'Con rể';
  if (c1 === 'Anh trai') c1 = isWifeInLaw ? 'Anh chồng' : 'Anh vợ';
  if (c1 === 'Chị gái') c1 = isWifeInLaw ? 'Chị chồng' : 'Chị vợ';
  if (c1 === 'Em trai') c1 = isWifeInLaw ? 'Em chồng' : 'Em vợ';
  if (c1 === 'Em gái') c1 = isWifeInLaw ? 'Em chồng' : 'Em vợ';

  if (!isInLawCalling) {
    // Also convert how sibling calls in-law (e.g. "Em trai" -> "Em dâu")
    c2 = transformToSpouseTitle(c2, inLaw.gender);
  }
  return { callToRel: c1, relCallsInLaw: c2 };
}

export function calculateKinship(
  members: Member[],
  memberAId: string,
  memberBId: string
): KinshipResult | null {
  const { byId, spousesOf } = buildLookup(members);
  const a = byId.get(memberAId);
  const b = byId.get(memberBId);
  if (!a || !b) return null;

  // Same person
  if (a.id === b.id) {
    return {
      personA: a,
      personB: b,
      aCallsB: 'Chính mình',
      bCallsA: 'Chính mình',
      summary: 'Hai lựa chọn đang là cùng một thành viên.',
      detailExplanation: `${a.full_name} thuộc Đời ${a.generation}.`,
      commonAncestor: a,
      generationDiff: 0,
      path: [{ member_id: a.id, full_name: a.full_name, generation: a.generation, relation_label: 'Cùng 1 người' }],
    };
  }

  // Direct husband & wife check
  const aSpouses = spousesOf.get(a.id) || [];
  if (aSpouses.some((s) => s.id === b.id)) {
    const aCallsB = b.gender === 'female' ? 'Vợ' : 'Chồng';
    const bCallsA = a.gender === 'female' ? 'Vợ' : 'Chồng';
    return {
      personA: a,
      personB: b,
      aCallsB,
      bCallsA,
      summary: 'Quan hệ Vợ — Chồng trực tiếp.',
      detailExplanation: `${a.full_name} và ${b.full_name} là vợ chồng cùng thuộc Đời ${a.generation}.`,
      commonAncestor: null,
      generationDiff: 0,
      path: [
        { member_id: a.id, full_name: a.full_name, generation: a.generation, relation_label: bCallsA },
        { member_id: b.id, full_name: b.full_name, generation: b.generation, relation_label: aCallsB },
      ],
    };
  }

  // Resolve bloodline anchor for A and B (if a person is married-in spouse, map through their bloodline spouse)
  const aIsMarriedIn = !isBloodline(a);
  const bIsMarriedIn = !isBloodline(b);

  const anchorA =
    aIsMarriedIn && aSpouses.find((s) => isBloodline(s))
      ? aSpouses.find((s) => isBloodline(s))!
      : a;
  const anchorB =
    bIsMarriedIn && (spousesOf.get(b.id) || []).find((s) => isBloodline(s))
      ? (spousesOf.get(b.id) || []).find((s) => isBloodline(s))!
      : b;

  // Special case: Parent & Child where parent is married-in spouse (e.g. mother married into clan)
  if (a.mother_id === b.id || a.father_id === b.id) {
    return {
      personA: a,
      personB: b,
      aCallsB: b.gender === 'male' ? 'Bố' : 'Mẹ',
      bCallsA: a.gender === 'male' ? 'Con trai' : 'Con gái',
      summary: 'Quan hệ Cha/Mẹ — Con ruột trực hệ.',
      detailExplanation: `${b.full_name} (Đời ${b.generation}) là ${b.gender === 'male' ? 'bố' : 'mẹ'} ruột của ${a.full_name} (Đời ${a.generation}).`,
      commonAncestor: b,
      generationDiff: a.generation - b.generation,
      path: [
        { member_id: a.id, full_name: a.full_name, generation: a.generation, relation_label: a.gender === 'male' ? 'Con trai' : 'Con gái' },
        { member_id: b.id, full_name: b.full_name, generation: b.generation, relation_label: b.gender === 'male' ? 'Bố' : 'Mẹ' },
      ],
    };
  }
  if (b.mother_id === a.id || b.father_id === a.id) {
    return {
      personA: a,
      personB: b,
      aCallsB: b.gender === 'male' ? 'Con trai' : 'Con gái',
      bCallsA: a.gender === 'male' ? 'Bố' : 'Mẹ',
      summary: 'Quan hệ Cha/Mẹ — Con ruột trực hệ.',
      detailExplanation: `${a.full_name} (Đời ${a.generation}) là ${a.gender === 'male' ? 'bố' : 'mẹ'} ruột của ${b.full_name} (Đời ${b.generation}).`,
      commonAncestor: a,
      generationDiff: a.generation - b.generation,
      path: [
        { member_id: a.id, full_name: a.full_name, generation: a.generation, relation_label: a.gender === 'male' ? 'Bố' : 'Mẹ' },
        { member_id: b.id, full_name: b.full_name, generation: b.generation, relation_label: b.gender === 'male' ? 'Con trai' : 'Con gái' },
      ],
    };
  }

  // Special case: Same anchor (co-spouses / vợ cả - vợ hai)
  if (anchorA.id === anchorB.id) {
    return {
      personA: a,
      personB: b,
      aCallsB: 'Chị / Em (cùng phu quân)',
      bCallsA: 'Chị / Em (cùng phu quân)',
      summary: `Cùng kết hôn với ${anchorA.full_name}.`,
      detailExplanation: `Cả hai đều có quan hệ hôn nhân với ${anchorA.full_name} (Đời ${anchorA.generation}).`,
      commonAncestor: anchorA,
      generationDiff: 0,
      path: [
        { member_id: a.id, full_name: a.full_name, generation: a.generation, relation_label: 'Vợ' },
        { member_id: anchorA.id, full_name: anchorA.full_name, generation: anchorA.generation, relation_label: 'Chồng' },
        { member_id: b.id, full_name: b.full_name, generation: b.generation, relation_label: 'Vợ' },
      ],
    };
  }

  const base = resolveBloodlineKinship(anchorA, anchorB, byId);
  let aCallsB = base.uCallsV;
  let bCallsA = base.vCallsU;
  const fullPath: KinshipStep[] = [...base.path];

  // Adjust when B is married-in (A is bloodline, B is spouse of anchorB)
  if (!aIsMarriedIn && bIsMarriedIn) {
    // Check if anchorB is direct ancestor of A (e.g., grandmother/great-grandmother)
    if (base.stepsV === 0 && base.stepsU > 0) {
      aCallsB = transformToSpouseTitle(base.uCallsV, b.gender);
      bCallsA = base.vCallsU;
    } else if (base.stepsU === 0 && base.stepsV === 1) {
      // A is father/mother of anchorB -> B is Con dâu / Con rể
      aCallsB = b.gender === 'female' ? 'Con dâu' : 'Con rể';
      bCallsA = b.gender === 'female'
        ? a.gender === 'male' ? 'Bố chồng' : 'Mẹ chồng'
        : a.gender === 'male' ? 'Bố vợ' : 'Mẹ vợ';
    } else {
      aCallsB = transformToSpouseTitle(base.uCallsV, b.gender);
      const adjusted = adjustInLawPerspective(base.vCallsU, base.uCallsV, b, true);
      bCallsA = adjusted.callToRel;
    }
    fullPath.push({
      member_id: b.id,
      full_name: b.full_name,
      generation: b.generation,
      relation_label: b.gender === 'female' ? `Vợ của ${anchorB.full_name}` : `Chồng của ${anchorB.full_name}`,
    });
  } else if (aIsMarriedIn && !bIsMarriedIn) {
    // A is married-in, B is bloodline
    if (base.stepsU === 0 && base.stepsV > 0) {
      bCallsA = transformToSpouseTitle(base.vCallsU, a.gender);
      aCallsB = base.uCallsV;
    } else if (base.stepsV === 0 && base.stepsU === 1) {
      bCallsA = a.gender === 'female' ? 'Con dâu' : 'Con rể';
      aCallsB = a.gender === 'female'
        ? b.gender === 'male' ? 'Bố chồng' : 'Mẹ chồng'
        : b.gender === 'male' ? 'Bố vợ' : 'Mẹ vợ';
    } else {
      bCallsA = transformToSpouseTitle(base.vCallsU, a.gender);
      const adjusted = adjustInLawPerspective(base.uCallsV, base.vCallsU, a, true);
      aCallsB = adjusted.callToRel;
    }
    fullPath.unshift({
      member_id: a.id,
      full_name: a.full_name,
      generation: a.generation,
      relation_label: a.gender === 'female' ? `Vợ của ${anchorA.full_name}` : `Chồng của ${anchorA.full_name}`,
    });
  } else if (aIsMarriedIn && bIsMarriedIn) {
    // Both married-in (e.g., Chị em dâu, Thím - Cháu dâu, Mẹ chồng - Con dâu)
    if (base.stepsU === 1 && base.stepsV === 1) {
      if (a.gender === 'female' && b.gender === 'female') {
        aCallsB = base.isUBranchSenior ? 'Em dâu' : 'Chị dâu';
        bCallsA = base.isUBranchSenior ? 'Chị dâu' : 'Em dâu';
      } else {
        aCallsB = transformToSpouseTitle(base.uCallsV, b.gender);
        bCallsA = transformToSpouseTitle(base.vCallsU, a.gender);
      }
    } else {
      aCallsB = transformToSpouseTitle(base.uCallsV, b.gender);
      bCallsA = transformToSpouseTitle(base.vCallsU, a.gender);
    }
    fullPath.unshift({
      member_id: a.id,
      full_name: a.full_name,
      generation: a.generation,
      relation_label: a.gender === 'female' ? `Vợ của ${anchorA.full_name}` : `Chồng của ${anchorA.full_name}`,
    });
    fullPath.push({
      member_id: b.id,
      full_name: b.full_name,
      generation: b.generation,
      relation_label: b.gender === 'female' ? `Vợ của ${anchorB.full_name}` : `Chồng của ${anchorB.full_name}`,
    });
  }

  const genDiff = a.generation - b.generation;
  const genNote =
    genDiff === 0
      ? `Cùng thế hệ (Đời ${a.generation})`
      : genDiff > 0
      ? `${b.full_name} ở vai trên hơn ${genDiff} đời (Đời ${b.generation} so với Đời ${a.generation})`
      : `${a.full_name} ở vai trên hơn ${Math.abs(genDiff)} đời (Đời ${a.generation} so với Đời ${b.generation})`;

  let branchNote = '';
  if (base.uBranchChild && base.vBranchChild && base.lca) {
    const seniorBranch = base.isUBranchSenior ? base.uBranchChild : base.vBranchChild;
    const juniorBranch = base.isUBranchSenior ? base.vBranchChild : base.uBranchChild;
    branchNote = ` Cùng gốc từ cụ ${base.lca.full_name} (Đời ${base.lca.generation}): nhánh cụ ${seniorBranch.full_name} (con thứ ${seniorBranch.child_order || 1}) ở vai trên so với nhánh cụ ${juniorBranch.full_name} (con thứ ${juniorBranch.child_order || 2}).`;
  } else if (base.lca) {
    branchNote = ` Quan hệ trực hệ qua ${base.lca.full_name} (Đời ${base.lca.generation}).`;
  }

  const inLawNote =
    aIsMarriedIn || bIsMarriedIn
      ? ' Đã quy đổi chuẩn theo quan hệ hôn nhân (Dâu / Rể).'
      : '';

  return {
    personA: a,
    personB: b,
    aCallsB,
    bCallsA,
    summary: `${a.full_name} gọi ${b.full_name} là "${aCallsB}" · ${b.full_name} gọi ${a.full_name} là "${bCallsA}"`,
    detailExplanation: `${genNote}.${branchNote}${inLawNote}`,
    commonAncestor: base.lca,
    generationDiff: genDiff,
    path: fullPath,
  };
}

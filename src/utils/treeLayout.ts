import type { Member } from '@shared/types';

export interface TreeFilterOptions {
  showXuatDinh: boolean;
  showSpouses: boolean;
  showDaughters: boolean;
  minGen: number;
  maxGen: number;
  branchFilter: string; // 'ALL' or specific branch_name
  statusFilter: 'all' | 'alive' | 'deceased' | 'martyr' | 'unverified';
}

export interface TreeUnitNode {
  id: string; // primary member id
  primary: Member;
  spouses: Member[];
  generation: number;
  x: number; // left coordinate
  y: number; // top coordinate
  width: number;
  height: number;
  centerX: number;
  childIds: string[]; // visible children unit IDs
  totalDirectChildren: number; // total children under this unit (before collapse)
  isCollapsed: boolean;
  isRoot: boolean;
}

export interface TreeConnector {
  id: string;
  parentId: string;
  childId: string;
  path: string; // SVG orthogonal path d
  isHighlighted: boolean;
}

export interface GenerationBand {
  generation: number;
  y: number;
  height: number;
  count: number;
}

export interface TreeLayoutResult {
  units: TreeUnitNode[];
  connectors: TreeConnector[];
  bands: GenerationBand[];
  canvasWidth: number;
  canvasHeight: number;
  bannerCenterX: number;
  bannerTop: number;
}

export const LAYOUT_CONSTANTS = {
  BANNER_HEIGHT: 158,
  TOP_PADDING: 32,
  SIDE_PADDING: 110,
  BOTTOM_PADDING: 110,
  ROW_HEIGHT: 196,
  SINGLE_CARD_WIDTH: 178,
  COUPLE_CARD_WIDTH: 214,
  ROOT_COUPLE_WIDTH: 274,
  CARD_HEIGHT_SINGLE: 114,
  CARD_HEIGHT_COUPLE: 142,
  CARD_HEIGHT_ROOT: 152,
  HORIZONTAL_GAP: 34,
  SUBTREE_GAP: 46,
};

function matchesStatusFilter(m: Member, filter: TreeFilterOptions['statusFilter']): boolean {
  if (filter === 'all') return true;
  if (filter === 'alive') return m.status === 'alive';
  if (filter === 'deceased') return m.status === 'deceased';
  if (filter === 'martyr') return Boolean(m.is_martyr);
  if (filter === 'unverified') return !m.verified;
  return true;
}

/**
 * Computes a clean, non-overlapping top-down orthogonal Vietnamese family tree layout.
 * - Pairs bloodline members with their married-in spouses into crisp Family Units
 * - Aligns every member strictly on their exact generation row (Đời 1, Đời 2, ...)
 * - Computes ancestor highlight paths when a member is selected
 */
export function computeFamilyTreeLayout(
  members: Member[],
  filters: TreeFilterOptions,
  collapsedIds: Set<string>,
  selectedMemberId: string | null
): TreeLayoutResult {
  if (members.length === 0) {
    return {
      units: [],
      connectors: [],
      bands: [],
      canvasWidth: 1100,
      canvasHeight: 500,
      bannerCenterX: 550,
      bannerTop: 24,
    };
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const isMarriedIn = (m: Member) => m.member_type === 'vo_dau' || m.member_type === 'chong_re';

  // Map primary bloodline member -> their married-in spouses
  const spousesByPrimary = new Map<string, Member[]>();
  const marriedInAssignedTo = new Map<string, string>();

  for (const m of members) {
    if (isMarriedIn(m) && m.spouse_id && byId.has(m.spouse_id)) {
      const partner = byId.get(m.spouse_id)!;
      if (!isMarriedIn(partner)) {
        const list = spousesByPrimary.get(partner.id) ?? [];
        list.push(m);
        spousesByPrimary.set(partner.id, list);
        marriedInAssignedTo.set(m.id, partner.id);
      }
    }
  }

  // Also check reverse links where bloodline member sets spouse_id pointing to married-in spouse
  for (const m of members) {
    if (!isMarriedIn(m) && m.spouse_id && byId.has(m.spouse_id)) {
      const sp = byId.get(m.spouse_id)!;
      if (isMarriedIn(sp) && !marriedInAssignedTo.has(sp.id)) {
        const list = spousesByPrimary.get(m.id) ?? [];
        list.push(sp);
        spousesByPrimary.set(m.id, list);
        marriedInAssignedTo.set(sp.id, m.id);
      }
    }
  }

  // Filter eligible primary members (exclude spouses attached to a primary card)
  const primaryMembers = members.filter((m) => {
    if (marriedInAssignedTo.has(m.id)) return false;
    if (m.generation < filters.minGen || m.generation > filters.maxGen) return false;
    if (m.member_type === 'xuat_dinh' && !filters.showXuatDinh) return false;
    if (m.member_type === 'con_gai' && !filters.showDaughters) return false;
    if (
      filters.branchFilter !== 'ALL' &&
      m.generation > 1 &&
      m.branch_name !== filters.branchFilter
    ) {
      return false;
    }
    // Check status filter on either primary or attached spouse
    const sps = spousesByPrimary.get(m.id) ?? [];
    if (filters.statusFilter !== 'all') {
      const selfMatch = matchesStatusFilter(m, filters.statusFilter);
      const spouseMatch = filters.showSpouses && sps.some((s) => matchesStatusFilter(s, filters.statusFilter));
      if (!selfMatch && !spouseMatch) return false;
    }
    return true;
  });

  const eligibleMap = new Map(primaryMembers.map((m) => [m.id, m]));

  // Build parent -> children adjacency among eligible primary units
  const childrenMap = new Map<string, Member[]>();
  const parentOf = new Map<string, string>();

  for (const m of primaryMembers) {
    let parentPrimaryId: string | null = null;
    if (m.father_id && eligibleMap.has(m.father_id)) {
      parentPrimaryId = m.father_id;
    } else if (m.mother_id && eligibleMap.has(m.mother_id)) {
      parentPrimaryId = m.mother_id;
    } else if (m.mother_id && marriedInAssignedTo.has(m.mother_id)) {
      const fatherViaMother = marriedInAssignedTo.get(m.mother_id)!;
      if (eligibleMap.has(fatherViaMother)) parentPrimaryId = fatherViaMother;
    } else if (m.father_id && marriedInAssignedTo.has(m.father_id)) {
      const motherViaFather = marriedInAssignedTo.get(m.father_id)!;
      if (eligibleMap.has(motherViaFather)) parentPrimaryId = motherViaFather;
    }

    if (parentPrimaryId && parentPrimaryId !== m.id) {
      const arr = childrenMap.get(parentPrimaryId) ?? [];
      arr.push(m);
      childrenMap.set(parentPrimaryId, arr);
      parentOf.set(m.id, parentPrimaryId);
    }
  }

  // Sort siblings left-to-right by child_order (eldest first -> left), then birth_date, then ID
  for (const arr of childrenMap.values()) {
    arr.sort((a, b) => {
      if (a.child_order !== b.child_order) return a.child_order - b.child_order;
      return (a.birth_date || '9999').localeCompare(b.birth_date || '9999') || a.id.localeCompare(b.id);
    });
  }

  // Identify roots (nodes with no visible parent)
  const roots = primaryMembers
    .filter((m) => !parentOf.has(m.id))
    .sort((a, b) => a.generation - b.generation || a.child_order - b.child_order || a.id.localeCompare(b.id));

  const minGenShown =
    primaryMembers.length > 0 ? Math.min(...primaryMembers.map((m) => m.generation)) : filters.minGen;

  // Compute node visual dimensions
  const getNodeSpouses = (m: Member): Member[] => {
    if (!filters.showSpouses) return [];
    return spousesByPrimary.get(m.id) ?? [];
  };

  const getNodeSize = (m: Member) => {
    const sps = getNodeSpouses(m);
    const isRootAncestor = m.generation === 1 && m.id === roots[0]?.id;
    if (isRootAncestor && sps.length > 0) {
      return { width: LAYOUT_CONSTANTS.ROOT_COUPLE_WIDTH, height: LAYOUT_CONSTANTS.CARD_HEIGHT_ROOT };
    }
    if (sps.length > 0) {
      return { width: LAYOUT_CONSTANTS.COUPLE_CARD_WIDTH, height: LAYOUT_CONSTANTS.CARD_HEIGHT_COUPLE };
    }
    return { width: LAYOUT_CONSTANTS.SINGLE_CARD_WIDTH, height: LAYOUT_CONSTANTS.CARD_HEIGHT_SINGLE };
  };

  // Bottom-up subtree width measurement (respecting collapsedIds)
  const subtreeWidth = new Map<string, number>();
  const measured = new Set<string>();

  const measure = (id: string): number => {
    if (measured.has(id)) return subtreeWidth.get(id) ?? LAYOUT_CONSTANTS.SINGLE_CARD_WIDTH;
    measured.add(id);
    const m = eligibleMap.get(id)!;
    const { width } = getNodeSize(m);
    const allChildren = childrenMap.get(id) ?? [];
    const visibleChildren = collapsedIds.has(id) ? [] : allChildren;

    if (visibleChildren.length === 0) {
      subtreeWidth.set(id, width);
      return width;
    }

    let childrenTotalWidth = 0;
    visibleChildren.forEach((child, idx) => {
      childrenTotalWidth += measure(child.id);
      if (idx > 0) childrenTotalWidth += LAYOUT_CONSTANTS.HORIZONTAL_GAP;
    });

    const total = Math.max(width, childrenTotalWidth);
    subtreeWidth.set(id, total);
    return total;
  };

  let forestWidth = 0;
  roots.forEach((r, idx) => {
    forestWidth += measure(r.id);
    if (idx > 0) forestWidth += LAYOUT_CONSTANTS.SUBTREE_GAP;
  });

  const canvasWidth = Math.max(1140, forestWidth + LAYOUT_CONSTANTS.SIDE_PADDING * 2);
  const startOffsetX = (canvasWidth - forestWidth) / 2;

  // Top-down coordinate assignment
  const units: TreeUnitNode[] = [];
  const unitById = new Map<string, TreeUnitNode>();
  const placed = new Set<string>();

  const assignPositions = (id: string, leftX: number) => {
    if (placed.has(id)) return;
    placed.add(id);

    const m = eligibleMap.get(id)!;
    const sps = getNodeSpouses(m);
    const { width, height } = getNodeSize(m);
    const totalW = subtreeWidth.get(id) ?? width;
    const allChildren = childrenMap.get(id) ?? [];
    const isCollapsed = collapsedIds.has(id);
    const visibleChildren = isCollapsed ? [] : allChildren;

    const x = leftX + (totalW - width) / 2;
    const y =
      LAYOUT_CONSTANTS.TOP_PADDING +
      LAYOUT_CONSTANTS.BANNER_HEIGHT +
      (m.generation - minGenShown) * LAYOUT_CONSTANTS.ROW_HEIGHT;

    const unit: TreeUnitNode = {
      id: m.id,
      primary: m,
      spouses: sps,
      generation: m.generation,
      x,
      y,
      width,
      height,
      centerX: x + width / 2,
      childIds: visibleChildren.map((c) => c.id),
      totalDirectChildren: allChildren.length,
      isCollapsed,
      isRoot: m.generation === 1 && m.id === roots[0]?.id,
    };

    units.push(unit);
    unitById.set(unit.id, unit);

    if (visibleChildren.length > 0) {
      let childrenBlockWidth = 0;
      visibleChildren.forEach((c, idx) => {
        childrenBlockWidth += subtreeWidth.get(c.id) ?? LAYOUT_CONSTANTS.SINGLE_CARD_WIDTH;
        if (idx > 0) childrenBlockWidth += LAYOUT_CONSTANTS.HORIZONTAL_GAP;
      });

      let cursorX = leftX + (totalW - childrenBlockWidth) / 2;
      for (const child of visibleChildren) {
        const cw = subtreeWidth.get(child.id) ?? LAYOUT_CONSTANTS.SINGLE_CARD_WIDTH;
        assignPositions(child.id, cursorX);
        cursorX += cw + LAYOUT_CONSTANTS.HORIZONTAL_GAP;
      }
    }
  };

  let rootCursorX = startOffsetX;
  for (const r of roots) {
    const rw = subtreeWidth.get(r.id) ?? LAYOUT_CONSTANTS.SINGLE_CARD_WIDTH;
    assignPositions(r.id, rootCursorX);
    rootCursorX += rw + LAYOUT_CONSTANTS.SUBTREE_GAP;
  }

  // Highlight ancestor chain of selected member
  const highlightedIds = new Set<string>();
  if (selectedMemberId) {
    let curr: string | undefined = marriedInAssignedTo.get(selectedMemberId) ?? selectedMemberId;
    while (curr && !highlightedIds.has(curr)) {
      highlightedIds.add(curr);
      curr = parentOf.get(curr);
    }
  }

  // Build crisp orthogonal SVG connector paths
  const connectors: TreeConnector[] = [];
  for (const unit of units) {
    if (unit.childIds.length === 0) continue;
    const startX = unit.centerX;
    const startY = unit.y + unit.height;

    for (const childId of unit.childIds) {
      const child = unitById.get(childId);
      if (!child) continue;
      const endX = child.centerX;
      const endY = child.y;
      const midY = startY + Math.min(28, Math.max(16, (endY - startY) * 0.45));

      const path = `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
      const isHighlighted = highlightedIds.has(unit.id) && highlightedIds.has(child.id);
      connectors.push({
        id: `${unit.id}->${child.id}`,
        parentId: unit.id,
        childId: child.id,
        path,
        isHighlighted,
      });
    }
  }

  // Compute generation guide bands
  const genCounts = new Map<number, number>();
  let maxGenRendered = minGenShown;
  for (const u of units) {
    if (u.generation > maxGenRendered) maxGenRendered = u.generation;
    genCounts.set(u.generation, (genCounts.get(u.generation) ?? 0) + 1 + u.spouses.length);
  }

  const bands: GenerationBand[] = [];
  for (let g = minGenShown; g <= maxGenRendered; g++) {
    bands.push({
      generation: g,
      y: LAYOUT_CONSTANTS.TOP_PADDING + LAYOUT_CONSTANTS.BANNER_HEIGHT + (g - minGenShown) * LAYOUT_CONSTANTS.ROW_HEIGHT,
      height: LAYOUT_CONSTANTS.ROW_HEIGHT,
      count: genCounts.get(g) ?? 0,
    });
  }

  const canvasHeight =
    LAYOUT_CONSTANTS.TOP_PADDING +
    LAYOUT_CONSTANTS.BANNER_HEIGHT +
    Math.max(1, maxGenRendered - minGenShown + 1) * LAYOUT_CONSTANTS.ROW_HEIGHT +
    LAYOUT_CONSTANTS.BOTTOM_PADDING;

  const rootUnit = roots[0] ? unitById.get(roots[0].id) : undefined;
  const bannerCenterX = rootUnit ? rootUnit.centerX : canvasWidth / 2;

  return {
    units,
    connectors,
    bands,
    canvasWidth,
    canvasHeight,
    bannerCenterX,
    bannerTop: 22,
  };
}

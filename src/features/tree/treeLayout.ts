import { endpoints, type Connection } from '../relationships/relationshipGraph';

export type TreePerson = {
  id: string;
  name: string;
  aliases: readonly string[];
  subtitle?: string;
  lifespan?: string;
};
export type TreeScope = 'family' | 'full' | 'ancestors' | 'descendants';
export type Point = { x: number; y: number };
export type Rectangle = Point & { width: number; height: number };
export type PositionedPerson = Rectangle & {
  person: TreePerson;
  generation: number;
  branchId?: string;
  branchIndex?: number;
  coupleUnitId?: string;
  partnerRole?: 'left' | 'right' | 'single';
};
export type TreeLine = {
  connection: Connection;
  bounds: Rectangle;
  path: string;
  organicPath: string;
  branchWeight: number;
  uncertain: boolean;
};
export type PartnerUnion = {
  id: string;
  aId: string;
  bId: string;
  x: number;
  y: number;
  former: boolean;
  uncertain: boolean;
  branchId?: string;
  branchIndex?: number;
  coupleBox: Rectangle;
  bounds: Rectangle;
};
export type WoodenLimb = {
  id: string;
  path: string;
  weight: number;
  generation: number;
  branchId?: string;
  branchIndex?: number;
  memberIds: readonly string[];
  dashed?: string;
  uncertain?: boolean;
  bounds: Rectangle;
};
export type LeafGlyph = {
  x: number;
  y: number;
  angle: number;
  scale: number;
  tone: 'deep' | 'mid' | 'bright' | 'gold';
};
export type CrownTwig = {
  id: string;
  path: string;
  weight: number;
  swayGroup: 0 | 1;
  branchId?: string;
  leaves: readonly LeafGlyph[];
  bounds: Rectangle;
};
export type TrunkBough = {
  id: string;
  path: string;
  weight: number;
  bounds: Rectangle;
};
export type CanopyCluster = {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone: 'deep' | 'mid' | 'bright';
  swayGroup: 0 | 1;
};
export type MajorBranch = {
  id: string;
  index: number;
  label: string;
  founderIds: readonly string[];
  memberIds: ReadonlySet<string>;
  anchor: Point;
};
export type GenerationArc = {
  generation: number;
  path: string;
  labelPoint: Point;
};
export type TreeTransform = Point & { scale: number };
export type Viewport = { width: number; height: number };

const cardWidth = 148;
const cardHeight = 68;
const coupleGap = 16;
const siblingUnitGap = 28;
const majorBranchGap = 86;
const generationRise = 164;
const margin = 52;
const trunkReserve = 176;
const maxCanvasWidth = 1940;

function round(n: number) {
  return Math.round(n * 10) / 10;
}

function usableParent(connection: Connection) {
  return (
    connection.category === 'parent' &&
    connection.provenance !== 'ai_suggested' &&
    connection.verification !== 'disputed'
  );
}

export function indexTree(
  people: readonly TreePerson[],
  connections: readonly Connection[],
) {
  const byId = new Map(people.map((person) => [person.id, person]));
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  const connected = connections.filter((connection) => {
    const [a, b] = endpoints(connection);
    return a !== b && byId.has(a) && byId.has(b);
  });

  for (const link of connected) {
    if (link.category !== 'parent' || !usableParent(link)) continue;
    const incoming = parents.get(link.child) ?? new Set<string>();
    const outgoing = children.get(link.parent) ?? new Set<string>();
    incoming.add(link.parent);
    outgoing.add(link.child);
    parents.set(link.child, incoming);
    children.set(link.parent, outgoing);
  }

  return { byId, parents, children, connections: connected };
}

export type TreeIndex = ReturnType<typeof indexTree>;

export function visiblePeople(
  tree: TreeIndex,
  scope: TreeScope,
  focus: string | undefined,
  collapsed: ReadonlySet<string>,
) {
  if (scope === 'family') {
    const visible = new Set<string>();
    if (focus && tree.byId.has(focus)) visible.add(focus);
    for (const [child, parents] of tree.parents) {
      if (child === focus) for (const parent of parents) visible.add(parent);
      if (focus && parents.has(focus)) visible.add(child);
    }
    for (const link of tree.connections) {
      if (
        link.category === 'partnership' &&
        (link.a === focus || link.b === focus)
      ) {
        visible.add(link.a);
        visible.add(link.b);
      }
      if (link.category === 'other' && (link.a === focus || link.b === focus)) {
        visible.add(link.a);
        visible.add(link.b);
      }
    }
    return visible;
  }
  const outgoing = scope === 'ancestors' ? tree.parents : tree.children;
  const incoming = scope === 'ancestors' ? tree.children : tree.parents;
  const full = scope === 'full';
  const starts = full
    ? [...tree.byId.keys()].filter((id) => !incoming.get(id)?.size)
    : focus
      ? [focus]
      : [];
  const visible = new Set<string>();
  function walk(entries: string[]) {
    for (let index = 0; index < entries.length; index++) {
      const id = entries[index];
      if (visible.has(id) || !tree.byId.has(id)) continue;
      visible.add(id);
      if (!collapsed.has(id)) entries.push(...(outgoing.get(id) ?? []));
    }
  }
  walk(starts);
  if (full) {
    const allReachable = new Set<string>();
    const queue = [...starts.filter((id) => !incoming.get(id)?.size)];
    for (let index = 0; index < queue.length; index++) {
      const id = queue[index];
      if (allReachable.has(id)) continue;
      allReachable.add(id);
      queue.push(...(outgoing.get(id) ?? []));
    }
    for (const id of tree.byId.keys()) {
      if (!allReachable.has(id)) walk([id]);
    }
  }
  return visible;
}

function generations(tree: TreeIndex) {
  const rank = new Map<string, number>();
  // Ignore only edges inside ancestry cycles for ranking. Their connections are
  // still drawn, while descendants of legacy cyclic data remain rankable.
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const component = new Map<string, number>();
  let nextIndex = 0;
  let nextComponent = 0;
  function visit(id: string) {
    index.set(id, nextIndex);
    low.set(id, nextIndex++);
    stack.push(id);
    onStack.add(id);
    for (const child of tree.children.get(id) ?? []) {
      if (!index.has(child)) {
        visit(child);
        low.set(id, Math.min(low.get(id)!, low.get(child)!));
      } else if (onStack.has(child)) {
        low.set(id, Math.min(low.get(id)!, index.get(child)!));
      }
    }
    if (low.get(id) === index.get(id)) {
      let member: string;
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.set(member, nextComponent);
      } while (member !== id);
      nextComponent++;
    }
  }
  for (const id of tree.byId.keys()) if (!index.has(id)) visit(id);
  const rankingParents = (id: string) =>
    [...(tree.parents.get(id) ?? [])].filter(
      (parent) => component.get(parent) !== component.get(id),
    );
  const inDegree = new Map(
    [...tree.byId.keys()].map((id) => [id, rankingParents(id).length]),
  );
  const queue = [...inDegree]
    .filter(([, count]) => count === 0)
    .map(([id]) => id);
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index];
    const current = rank.get(id) ?? 1;
    rank.set(id, current);
    for (const child of tree.children.get(id) ?? []) {
      if (component.get(id) === component.get(child)) continue;
      rank.set(child, Math.max(rank.get(child) ?? 1, current + 1));
      const remaining = (inDegree.get(child) ?? 0) - 1;
      inDegree.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }

  for (let pass = 0; pass < 2; pass++) {
    for (const id of tree.byId.keys()) {
      if ((tree.parents.get(id)?.size ?? 0) > 0 || !rank.has(id)) continue;
      const childRanks = [...(tree.children.get(id) ?? [])]
        .map((child) => rank.get(child))
        .filter((value): value is number => value !== undefined);
      if (childRanks.length) {
        const naturalRank = Math.min(...childRanks) - 1;
        if (naturalRank > (rank.get(id) ?? 1)) {
          rank.set(id, naturalRank);
        }
      }
    }

    for (const link of tree.connections) {
      if (link.category !== 'partnership') continue;
      for (const [self, spouse] of [
        [link.a, link.b],
        [link.b, link.a],
      ]) {
        if (
          (tree.parents.get(self)?.size ?? 0) === 0 &&
          (tree.children.get(self)?.size ?? 0) === 0 &&
          rank.has(spouse)
        ) {
          rank.set(self, Math.max(rank.get(self) ?? 1, rank.get(spouse)!));
        }
      }
    }
  }

  return rank;
}

type FamilyUnit = {
  id: string;
  members: TreePerson[];
  partnerLink?: Connection & { category: 'partnership' };
  generation: number;
  width: number;
  height: number;
  parentUnit?: FamilyUnit;
  children: FamilyUnit[];
  subtreeSpan: number;
  centerX: number;
  y: number;
  branchId?: string;
  branchIndex?: number;
};

function segmentHitsCard(p1: Point, p2: Point, box: Rectangle): boolean {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  return (
    minX <= box.x + box.width - 1 &&
    maxX >= box.x + 1 &&
    minY <= box.y + box.height - 1 &&
    maxY >= box.y + 1
  );
}

function polylineHitsNonEndpoints(
  pts: readonly Point[],
  allBoxes: readonly PositionedPerson[],
  ignoreIds: ReadonlySet<string>,
): boolean {
  for (let i = 1; i < pts.length; i++) {
    for (const node of allBoxes) {
      if (ignoreIds.has(node.person.id)) continue;
      if (segmentHitsCard(pts[i - 1], pts[i], node)) return true;
    }
  }
  return false;
}

function buildSafePolylinePath(
  a: PositionedPerson,
  b: PositionedPerson,
  link: Connection,
  offset: number,
  allNodes: readonly PositionedPerson[],
  diagramWidth: number,
): Point[] {
  const ignore = new Set([a.person.id, b.person.id]);
  const ax = round(a.x + a.width / 2 + offset);
  const bx = round(b.x + b.width / 2 + offset);

  if (link.category === 'parent' && a.y > b.y) {
    const start: Point = { x: ax, y: a.y };
    const end: Point = { x: bx, y: b.y + b.height };
    const midY = round((start.y + end.y) / 2 - offset);
    const directCandidates: Point[][] = [
      [start, { x: ax, y: midY }, { x: bx, y: midY }, end],
      [
        start,
        { x: ax, y: round(start.y - 18 - offset) },
        { x: round(b.x - 16 - offset), y: round(start.y - 18 - offset) },
        { x: round(b.x - 16 - offset), y: round(end.y + 18 + offset) },
        { x: bx, y: round(end.y + 18 + offset) },
        end,
      ],
      [
        start,
        { x: ax, y: round(start.y - 18 - offset) },
        {
          x: round(b.x + b.width + 16 + offset),
          y: round(start.y - 18 - offset),
        },
        {
          x: round(b.x + b.width + 16 + offset),
          y: round(end.y + 18 + offset),
        },
        { x: bx, y: round(end.y + 18 + offset) },
        end,
      ],
      [
        start,
        { x: ax, y: round(start.y - 16 - offset) },
        { x: round(14 + offset), y: round(start.y - 16 - offset) },
        { x: round(14 + offset), y: round(end.y + 16 + offset) },
        { x: bx, y: round(end.y + 16 + offset) },
        end,
      ],
      [
        start,
        { x: ax, y: round(start.y - 16 - offset) },
        {
          x: round(diagramWidth - 14 - offset),
          y: round(start.y - 16 - offset),
        },
        { x: round(diagramWidth - 14 - offset), y: round(end.y + 16 + offset) },
        { x: bx, y: round(end.y + 16 + offset) },
        end,
      ],
    ];
    for (const candidate of directCandidates) {
      if (!polylineHitsNonEndpoints(candidate, allNodes, ignore)) {
        return candidate;
      }
    }
    return directCandidates[3];
  }

  const start: Point = { x: ax, y: a.y + a.height };
  const end: Point = { x: bx, y: b.y + b.height };
  const laneY = round(Math.max(start.y, end.y) + 18 + offset);
  const sameRow: Point[] = [
    start,
    { x: ax, y: laneY },
    { x: bx, y: laneY },
    end,
  ];
  if (!polylineHitsNonEndpoints(sameRow, allNodes, ignore)) return sameRow;
  return [
    start,
    { x: ax, y: round(start.y + 16 + offset) },
    { x: round(14 + offset), y: round(start.y + 16 + offset) },
    { x: round(14 + offset), y: round(end.y + 16 + offset) },
    { x: bx, y: round(end.y + 16 + offset) },
    end,
  ];
}

function cubicBounds(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  pad = 12,
): Rectangle {
  const xs = [p0.x, p1.x, p2.x, p3.x];
  const ys = [p0.y, p1.y, p2.y, p3.y];
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) + pad - minX,
    height: Math.max(...ys) + pad - minY,
  };
}

function makeTwigWithLeaves(
  id: string,
  start: Point,
  angleRad: number,
  length: number,
  curveBend: number,
  weight: number,
  swayGroup: 0 | 1,
  branchId?: string,
): CrownTwig {
  const end: Point = {
    x: round(start.x + Math.cos(angleRad) * length),
    y: round(start.y + Math.sin(angleRad) * length),
  };
  const perpAngle = angleRad + Math.PI / 2;
  const c1: Point = {
    x: round(
      start.x +
        Math.cos(angleRad) * (length * 0.36) +
        Math.cos(perpAngle) * curveBend,
    ),
    y: round(
      start.y +
        Math.sin(angleRad) * (length * 0.36) +
        Math.sin(perpAngle) * curveBend,
    ),
  };
  const c2: Point = {
    x: round(
      start.x +
        Math.cos(angleRad) * (length * 0.72) +
        Math.cos(perpAngle) * (curveBend * 0.55),
    ),
    y: round(
      start.y +
        Math.sin(angleRad) * (length * 0.72) +
        Math.sin(perpAngle) * (curveBend * 0.55),
    ),
  };

  const path = `M${start.x},${start.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${end.x},${end.y}`;
  const tones: readonly LeafGlyph['tone'][] = [
    'deep',
    'mid',
    'bright',
    'mid',
    'gold',
    'bright',
    'deep',
  ];
  const leaves: LeafGlyph[] = [];
  const steps = [0.28, 0.46, 0.62, 0.78, 0.92, 1.0];
  steps.forEach((t, idx) => {
    const mt = 1 - t;
    const bx =
      mt ** 3 * start.x +
      3 * mt ** 2 * t * c1.x +
      3 * mt * t ** 2 * c2.x +
      t ** 3 * end.x;
    const by =
      mt ** 3 * start.y +
      3 * mt ** 2 * t * c1.y +
      3 * mt * t ** 2 * c2.y +
      t ** 3 * end.y;
    const side = idx % 2 === 0 ? 1 : -1;
    const leafAngleDeg =
      ((angleRad + (t === 1.0 ? 0 : side * 0.68)) * 180) / Math.PI;
    leaves.push({
      x: round(bx),
      y: round(by),
      angle: round(leafAngleDeg),
      scale: round(t === 1.0 ? 1.05 : 0.78 + (idx % 3) * 0.14),
      tone: tones[idx % tones.length],
    });
  });

  return {
    id,
    path,
    weight,
    swayGroup,
    branchId,
    leaves,
    bounds: cubicBounds(start, c1, c2, end, 28),
  };
}

export type TreeOrder = Record<string, string[]>;

export function layoutTree(
  tree: TreeIndex,
  included: ReadonlySet<string>,
  order?: TreeOrder,
) {
  const rank = generations(tree);
  const byGeneration = new Map<number, TreePerson[]>();
  for (const id of included) {
    const person = tree.byId.get(id);
    if (!person) continue;
    const generation = rank.get(id) ?? 1;
    const list = byGeneration.get(generation) ?? [];
    list.push(person);
    byGeneration.set(generation, list);
  }

  // Index same-generation partnerships for building Couple Family Units.
  const partnerLinksByPerson = new Map<
    string,
    (Connection & { category: 'partnership' })[]
  >();
  for (const link of tree.connections) {
    if (
      link.category !== 'partnership' ||
      !included.has(link.a) ||
      !included.has(link.b)
    )
      continue;
    if ((rank.get(link.a) ?? 1) !== (rank.get(link.b) ?? 1)) continue;
    for (const id of [link.a, link.b]) {
      const list = partnerLinksByPerson.get(id) ?? [];
      list.push(link);
      partnerLinksByPerson.set(id, list);
    }
  }

  const units: FamilyUnit[] = [];
  const unitByPerson = new Map<string, FamilyUnit>();
  const sortedGenerations = [...byGeneration.keys()].sort((a, b) => a - b);

  for (const generation of sortedGenerations) {
    const members = [...(byGeneration.get(generation) ?? [])].sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
    const paired = new Set<string>();

    for (const person of members) {
      if (paired.has(person.id)) continue;
      const candidateLinks = (partnerLinksByPerson.get(person.id) ?? []).filter(
        (link) => {
          const other = link.a === person.id ? link.b : link.a;
          if (paired.has(other)) return false;
          const ownChildren = tree.children.get(person.id) ?? new Set<string>();
          const partnerChildren = tree.children.get(other) ?? new Set<string>();
          // A shared plaque has one branch origin. Only use it when that
          // origin accurately represents both recorded parents of each child.
          return (
            [...ownChildren].every((id) => partnerChildren.has(id)) &&
            [...partnerChildren].every((id) => ownChildren.has(id))
          );
        },
      );

      // Prefer current partner who shares children with `person`
      candidateLinks.sort((l1, l2) => {
        const p1 = l1.a === person.id ? l1.b : l1.a;
        const p2 = l2.a === person.id ? l2.b : l2.a;
        const c1 = [...(tree.children.get(person.id) ?? [])].filter((c) =>
          tree.children.get(p1)?.has(c),
        ).length;
        const c2 = [...(tree.children.get(person.id) ?? [])].filter((c) =>
          tree.children.get(p2)?.has(c),
        ).length;
        if (c1 !== c2) return c2 - c1;
        if (l1.status !== l2.status) return l1.status === 'current' ? -1 : 1;
        return p1.localeCompare(p2);
      });

      const chosenLink = candidateLinks[0];
      const partnerId = chosenLink
        ? chosenLink.a === person.id
          ? chosenLink.b
          : chosenLink.a
        : undefined;
      const partnerPerson = partnerId ? tree.byId.get(partnerId) : undefined;

      if (chosenLink && partnerPerson) {
        paired.add(person.id);
        paired.add(partnerPerson.id);
        // Put bloodline child first if only one has parents in the tree
        const aHasParents = [...(tree.parents.get(person.id) ?? [])].some((p) =>
          included.has(p),
        );
        const bHasParents = [
          ...(tree.parents.get(partnerPerson.id) ?? []),
        ].some((p) => included.has(p));
        const orderedPair =
          !aHasParents && bHasParents
            ? [partnerPerson, person]
            : [person, partnerPerson];
        const unit: FamilyUnit = {
          id: `unit-${orderedPair[0].id}-${orderedPair[1].id}`,
          members: orderedPair,
          partnerLink: chosenLink,
          generation,
          width: cardWidth * 2 + coupleGap,
          height: cardHeight,
          children: [],
          subtreeSpan: cardWidth * 2 + coupleGap,
          centerX: 0,
          y: 0,
        };
        units.push(unit);
        unitByPerson.set(orderedPair[0].id, unit);
        unitByPerson.set(orderedPair[1].id, unit);
      } else {
        paired.add(person.id);
        const unit: FamilyUnit = {
          id: `unit-${person.id}`,
          members: [person],
          generation,
          width: cardWidth,
          height: cardHeight,
          children: [],
          subtreeSpan: cardWidth,
          centerX: 0,
          y: 0,
        };
        units.push(unit);
        unitByPerson.set(person.id, unit);
      }
    }
  }

  // Link each FamilyUnit to its primary parent FamilyUnit to form clean non-crossing subtrees.
  for (const unit of units) {
    const parentScore = new Map<FamilyUnit, number>();
    for (const member of unit.members) {
      for (const parentId of tree.parents.get(member.id) ?? []) {
        if (!included.has(parentId)) continue;
        const pUnit = unitByPerson.get(parentId);
        if (!pUnit || pUnit === unit || pUnit.generation >= unit.generation)
          continue;
        parentScore.set(pUnit, (parentScore.get(pUnit) ?? 0) + 10);
      }
    }
    if (parentScore.size) {
      const best = [...parentScore.entries()].sort(
        ([u1, s1], [u2, s2]) =>
          s2 - s1 ||
          u2.generation - u1.generation ||
          u1.id.localeCompare(u2.id),
      )[0][0];
      unit.parentUnit = best;
      best.children.push(unit);
    }
  }

  const moveGroups = new Map<
    string,
    { key: string; ids: string[]; id: string }
  >();
  function applyOrder(key: string, group: FamilyUnit[]) {
    const saved = new Map(order?.[key]?.map((id, index) => [id, index]));
    group.sort(
      (a, b) => (saved.get(a.id) ?? Infinity) - (saved.get(b.id) ?? Infinity),
    );
    const ids = group.map((unit) => unit.id);
    for (const unit of group) {
      for (const person of unit.members) {
        moveGroups.set(person.id, { key, ids, id: unit.id });
      }
    }
  }

  // Sort children deterministically within each parent unit
  for (const unit of units) {
    unit.children.sort(
      (a, b) =>
        a.members[0].name.localeCompare(b.members[0].name) ||
        a.id.localeCompare(b.id),
    );
  }

  for (const unit of units) applyOrder(unit.id, unit.children);

  // Partition root units into connected lineage trees vs isolated rootless units.
  const rootUnits = units.filter((u) => !u.parentUnit);
  function countDescendants(u: FamilyUnit): number {
    return (
      u.members.length +
      u.children.reduce((sum, c) => sum + countDescendants(c), 0)
    );
  }
  const treeRoots = rootUnits
    .filter((u) => u.children.length > 0)
    .sort((a, b) => countDescendants(b) - countDescendants(a));
  const isolatedUnits = rootUnits.filter((u) => u.children.length === 0);

  // If there are no multi-generation trees at all, treat the first few roots as trunk founders
  // only when total isolated count is small; otherwise lay out a clean compact grove.
  const primaryRoot = treeRoots[0];
  applyOrder('roots', treeRoots);
  applyOrder('isolated', isolatedUnits);

  // Walk up any single-child trunk stem to find where the primary tree first forks into Major Branches!
  let splitRoot = primaryRoot;
  while (splitRoot && splitRoot.children.length === 1) {
    splitRoot = splitRoot.children[0];
  }

  // Assign Major Branch IDs & indices ('Клони') to the children of `splitRoot` (plus any secondary treeRoots).
  const majorBranchDefs: {
    id: string;
    index: number;
    label: string;
    rootUnit: FamilyUnit;
    members: Set<string>;
  }[] = [];

  function tagSubtreeBranch(
    u: FamilyUnit,
    branchId: string,
    branchIndex: number,
    accumulator: Set<string>,
  ) {
    u.branchId = branchId;
    u.branchIndex = branchIndex;
    for (const m of u.members) accumulator.add(m.id);
    for (const c of u.children)
      tagSubtreeBranch(c, branchId, branchIndex, accumulator);
  }

  function registerMajorBranch(branchUnit: FamilyUnit) {
    const idx = majorBranchDefs.length;
    const bId = `branch-${branchUnit.id}`;
    const memberSet = new Set<string>();
    tagSubtreeBranch(branchUnit, bId, idx, memberSet);
    majorBranchDefs.push({
      id: bId,
      index: idx,
      label: branchUnit.members[0].name.split(/\s+/)[0] || `Branch ${idx + 1}`,
      rootUnit: branchUnit,
      members: memberSet,
    });
  }

  if (splitRoot && splitRoot.children.length >= 2) {
    for (const branchUnit of splitRoot.children) {
      registerMajorBranch(branchUnit);
    }
    for (const secondaryRoot of treeRoots.slice(1)) {
      registerMajorBranch(secondaryRoot);
    }
  } else if (treeRoots.length >= 2) {
    for (const rUnit of treeRoots) {
      registerMajorBranch(rUnit);
    }
  }

  // Compute bottom-up tidy subtree spans so distinct branches NEVER cross!
  function computeSpan(u: FamilyUnit): number {
    if (!u.children.length) {
      u.subtreeSpan = u.width;
      return u.subtreeSpan;
    }
    const gap = u === splitRoot ? majorBranchGap : siblingUnitGap;
    const childrenSpan =
      u.children.reduce((sum, c) => sum + computeSpan(c), 0) +
      gap * (u.children.length - 1);
    u.subtreeSpan = Math.max(u.width, childrenSpan);
    return u.subtreeSpan;
  }
  for (const r of treeRoots) computeSpan(r);

  // Assign natural tidy X centers recursively.
  function assignTidyX(u: FamilyUnit, leftEdge: number) {
    if (!u.children.length) {
      u.centerX = leftEdge + u.subtreeSpan / 2;
      return;
    }
    const gap = u === splitRoot ? majorBranchGap : siblingUnitGap;
    const totalChildrenWidth =
      u.children.reduce((sum, c) => sum + c.subtreeSpan, 0) +
      gap * (u.children.length - 1);
    let cursor = leftEdge + (u.subtreeSpan - totalChildrenWidth) / 2;
    for (const child of u.children) {
      assignTidyX(child, cursor);
      cursor += child.subtreeSpan + gap;
    }
    u.centerX =
      (u.children[0].centerX + u.children[u.children.length - 1].centerX) / 2;
  }

  let forestCursor = margin;
  for (const r of treeRoots) {
    assignTidyX(r, forestCursor);
    forestCursor += r.subtreeSpan + majorBranchGap;
  }

  // Check whether any single generation exceeds `maxCanvasWidth` (e.g., 128-node synthetic stress test).
  const connectedUnits = units.filter(
    (u) => u.children.length > 0 || Boolean(u.parentUnit),
  );
  const unitsByGen = new Map<number, FamilyUnit[]>();
  for (const u of connectedUnits.length ? connectedUnits : units) {
    const list = unitsByGen.get(u.generation) ?? [];
    list.push(u);
    unitsByGen.set(u.generation, list);
  }

  const maxGen = Math.max(1, ...sortedGenerations);
  const naturalTreeSpan = treeRoots.length
    ? forestCursor - majorBranchGap + margin
    : 0;
  // Wrapping a connected generation into multiple rows separates parents from
  // their children and makes unrelated limbs cross. Keep each lineage in its
  // own horizontal span; the canvas already supports panning and zooming.
  const needsCompactWrap = !treeRoots.length;

  let diagramWidth = 0;
  let diagramHeight = 0;
  let trunkX = 0;
  let crownHalfWidth = 360;

  if (!needsCompactWrap) {
    // PURE ARCHED OAK CROWN BRANCHING MODE (for real human family trees!)
    // Pull lower generations smoothly inward toward their parent trunk so branches fan outward at natural oak angles!
    const rootAnchorX = primaryRoot ? primaryRoot.centerX : naturalTreeSpan / 2;
    const splitGen = splitRoot?.generation ?? 1;

    for (const gen of sortedGenerations) {
      const genUnits = (unitsByGen.get(gen) ?? [])
        .slice()
        .sort((a, b) => a.centerX - b.centerX);
      if (!genUnits.length) continue;

      if (gen > splitGen && maxGen > splitGen) {
        const t = (gen - splitGen) / Math.max(1, maxGen - splitGen);
        const fanScale = 0.62 + 0.38 * t;
        for (const u of genUnits) {
          if (u.parentUnit && primaryRoot && isDescendantOf(u, primaryRoot)) {
            u.centerX = rootAnchorX + (u.centerX - rootAnchorX) * fanScale;
          }
        }
        // Resolve any close neighbors symmetrically while preserving branch order
        resolveRowSpacing(genUnits, rootAnchorX, splitRoot);
      }
    }

    // Order left/right spouse inside each couple so the bloodline child faces its incoming branch cleanly!
    for (const u of connectedUnits) {
      if (u.members.length === 2 && u.parentUnit) {
        const [m0, m1] = u.members;
        const m0FromParent = u.parentUnit.members.some((pm) =>
          tree.children.get(pm.id)?.has(m0.id),
        );
        const m1FromParent = u.parentUnit.members.some((pm) =>
          tree.children.get(pm.id)?.has(m1.id),
        );
        if (m0FromParent && !m1FromParent && u.centerX < rootAnchorX - 20) {
          // On left limbs, put bloodline child on the inner (right) side closer to trunk, spouse on outer left!
          u.members = [m1, m0];
        } else if (
          m1FromParent &&
          !m0FromParent &&
          u.centerX >= rootAnchorX - 20
        ) {
          u.members = [m1, m0];
        }
      }
    }

    // If there are also isolated unlinked people, place them neatly below/beside without exceeding maxCanvasWidth
    const placedUnits = [...connectedUnits];
    const minUnitLeft = Math.min(
      ...placedUnits.map((u) => u.centerX - u.width / 2),
    );
    const shiftX = margin - minUnitLeft;
    for (const u of placedUnits) u.centerX += shiftX;

    const connectedRight = Math.max(
      ...placedUnits.map((u) => u.centerX + u.width / 2),
    );
    diagramWidth = Math.max(
      cardWidth + 2 * margin,
      Math.ceil(connectedRight + margin),
    );
    trunkX = primaryRoot ? round(primaryRoot.centerX) : round(diagramWidth / 2);
    crownHalfWidth = Math.max(
      260,
      ...placedUnits.map((u) => Math.abs(u.centerX - trunkX)),
    );

    // Compute Arched Oak Dome Y coordinates (highest at crown apex, gently curving down on outer left/right wings!)
    const domeTop = margin + 44;
    for (const u of placedUnits) {
      const normX = Math.min(
        1,
        Math.abs(u.centerX - trunkX) / Math.max(300, crownHalfWidth),
      );
      const generationAboveRoot = u.generation - 1;
      const maxAboveRoot = Math.max(1, maxGen - 1);
      // Founder at trunk has 0 arch drop; upper limbs arch smoothly up to 74px on outer wings
      const archFactor =
        generationAboveRoot === 0
          ? 0
          : Math.min(1, generationAboveRoot / Math.max(1, maxAboveRoot * 0.6));
      const archDrop = round(normX ** 1.85 * 74 * archFactor);
      u.y = domeTop + (maxGen - u.generation) * generationRise + archDrop;
    }

    let lowestCardBottom = Math.max(...placedUnits.map((u) => u.y + u.height));

    // Place any isolated units in a neat row at the base grove
    if (isolatedUnits.length) {
      const maxRowWidth = Math.max(diagramWidth - 2 * margin, 900);
      let cursorX = margin;
      let cursorY = lowestCardBottom + 48;
      let maxRight = diagramWidth - margin;
      for (const iso of isolatedUnits) {
        if (cursorX + iso.width > margin + maxRowWidth && cursorX > margin) {
          cursorX = margin;
          cursorY += cardHeight + 34;
        }
        iso.centerX = cursorX + iso.width / 2;
        iso.y = cursorY;
        cursorX += iso.width + siblingUnitGap;
        maxRight = Math.max(maxRight, cursorX - siblingUnitGap);
        lowestCardBottom = Math.max(lowestCardBottom, iso.y + iso.height);
      }
      diagramWidth = Math.ceil(maxRight + margin);
    }

    diagramHeight = Math.ceil(lowestCardBottom + trunkReserve + margin);
  } else {
    // COMPACT WRAPPED CROWN MODE (handles 89-root & 128-node stress tests within width < 2000!)
    const usableInnerWidth = maxCanvasWidth - 2 * margin;
    const wrappedTiers: { gen: number; units: FamilyUnit[] }[] = [];
    for (const gen of [...sortedGenerations].reverse()) {
      const genUnits = isolatedUnits.filter((u) => u.generation === gen);
      let currentRow: FamilyUnit[] = [];
      let currentWidth = 0;
      for (const u of genUnits) {
        const needed = currentRow.length
          ? currentWidth + siblingUnitGap + u.width
          : u.width;
        if (needed > usableInnerWidth && currentRow.length > 0) {
          wrappedTiers.push({ gen, units: currentRow });
          currentRow = [u];
          currentWidth = u.width;
        } else {
          currentRow.push(u);
          currentWidth = needed;
        }
      }
      if (currentRow.length) wrappedTiers.push({ gen, units: currentRow });
    }

    const widestRowSpan = Math.max(
      cardWidth,
      ...wrappedTiers.map(
        (tier) =>
          tier.units.reduce((sum, u) => sum + u.width, 0) +
          siblingUnitGap * Math.max(0, tier.units.length - 1),
      ),
    );
    diagramWidth = Math.min(maxCanvasWidth, widestRowSpan + 2 * margin);
    trunkX = round(diagramWidth / 2);

    let cursorY = margin + 20;
    let prevGen = wrappedTiers[0]?.gen ?? 1;
    for (const tier of wrappedTiers) {
      if (tier.gen !== prevGen) {
        cursorY += 32;
        prevGen = tier.gen;
      }
      const rowSpan =
        tier.units.reduce((sum, u) => sum + u.width, 0) +
        siblingUnitGap * Math.max(0, tier.units.length - 1);
      let startX = round((diagramWidth - rowSpan) / 2);
      for (const u of tier.units) {
        u.centerX = startX + u.width / 2;
        u.y = cursorY;
        startX += u.width + siblingUnitGap;
      }
      cursorY += cardHeight + 56;
    }
    diagramHeight = Math.ceil(cursorY + trunkReserve);
  }

  // Materialize individual PositionedPerson cards and PartnerUnion '+' clasps.
  const positions = new Map<string, PositionedPerson>();
  const unions: PartnerUnion[] = [];
  const unionByUnitId = new Map<string, PartnerUnion>();

  for (const u of units) {
    if (u.members.length === 2) {
      const [leftPerson, rightPerson] = u.members;
      const leftX = round(u.centerX - u.width / 2);
      const rightX = round(leftX + cardWidth + coupleGap);
      const pLeft: PositionedPerson = {
        person: leftPerson,
        generation: u.generation,
        x: leftX,
        y: round(u.y),
        width: cardWidth,
        height: cardHeight,
        branchId: u.branchId,
        branchIndex: u.branchIndex,
        coupleUnitId: u.id,
        partnerRole: 'left',
      };
      const pRight: PositionedPerson = {
        person: rightPerson,
        generation: u.generation,
        x: rightX,
        y: round(u.y),
        width: cardWidth,
        height: cardHeight,
        branchId: u.branchId,
        branchIndex: u.branchIndex,
        coupleUnitId: u.id,
        partnerRole: 'right',
      };
      positions.set(leftPerson.id, pLeft);
      positions.set(rightPerson.id, pRight);

      const ux = round(leftX + cardWidth + coupleGap / 2);
      const uy = round(u.y + cardHeight / 2);
      const uncertain = Boolean(
        u.partnerLink &&
        (u.partnerLink.provenance === 'ai_suggested' ||
          u.partnerLink.verification === 'disputed'),
      );
      const union: PartnerUnion = {
        id: u.partnerLink?.id ?? u.id,
        aId: leftPerson.id,
        bId: rightPerson.id,
        x: ux,
        y: uy,
        former: u.partnerLink?.status === 'former',
        uncertain,
        branchId: u.branchId,
        branchIndex: u.branchIndex,
        coupleBox: {
          x: leftX - 5,
          y: round(u.y) - 5,
          width: u.width + 10,
          height: cardHeight + 10,
        },
        bounds: {
          x: leftX - 8,
          y: round(u.y) - 8,
          width: u.width + 16,
          height: cardHeight + 16,
        },
      };
      unions.push(union);
      unionByUnitId.set(u.id, union);
    } else if (u.members.length === 1) {
      const person = u.members[0];
      const pNode: PositionedPerson = {
        person,
        generation: u.generation,
        x: round(u.centerX - cardWidth / 2),
        y: round(u.y),
        width: cardWidth,
        height: cardHeight,
        branchId: u.branchId,
        branchIndex: u.branchIndex,
        coupleUnitId: u.id,
        partnerRole: 'single',
      };
      positions.set(person.id, pNode);
    }
  }

  // Build spatial Y-band rows sorted top-to-bottom and left-to-right so:
  // 1) `rows[0][0]` is the topmost descendant,
  // 2) `rows.flat()` is cleanly ordered top-to-bottom for Accessible List view,
  // 3) `inView(rows, bounds)` culls accurately even when branches sit along curved dome arcs!
  const allPositioned = [...positions.values()].sort(
    (a, b) => a.y - b.y || a.x - b.x,
  );
  const rows: PositionedPerson[][] = [];
  for (const node of allPositioned) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(node.y - lastRow[0].y) <= 28) {
      lastRow.push(node);
    } else {
      rows.push([node]);
    }
  }
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
  }

  // Build 1-to-1 `lines` array for connection metadata, list summaries, and collision-free polyline tests.
  const lines: TreeLine[] = [];
  const pairCounts = new Map<string, number>();
  for (const connection of tree.connections) {
    const [first, second] = endpoints(connection);
    const a = positions.get(first);
    const b = positions.get(second);
    if (!a || !b) continue;
    const pairKey = JSON.stringify([first, second].sort());
    const count = pairCounts.get(pairKey) ?? 0;
    const offset = (count % 4) * 4;
    pairCounts.set(pairKey, count + 1);

    const pts = buildSafePolylinePath(
      a,
      b,
      connection,
      offset,
      allPositioned,
      diagramWidth,
    );
    const minX = Math.min(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const uncertain =
      connection.provenance === 'ai_suggested' ||
      connection.verification === 'disputed';

    const sx = round(a.x + a.width / 2);
    const sy = a.y > b.y ? a.y : a.y + a.height;
    const tx = round(b.x + b.width / 2);
    const ty = a.y > b.y ? b.y + b.height : b.y;
    const cy1 = round(sy + (ty - sy) * 0.45);
    const cy2 = round(sy + (ty - sy) * 0.58);
    const organicPath = `M${sx},${sy} C${sx},${cy1} ${tx},${cy2} ${tx},${ty}`;
    const progress =
      maxGen > 1
        ? (Math.min(a.generation, b.generation) - 1) / (maxGen - 1)
        : 0;

    lines.push({
      connection,
      bounds: {
        x: Math.min(minX, sx, tx) - 8,
        y: Math.min(minY, sy, ty) - 8,
        width:
          Math.max(...pts.map((p) => p.x), sx, tx) +
          8 -
          (Math.min(minX, sx, tx) - 8),
        height:
          Math.max(...pts.map((p) => p.y), sy, ty) +
          8 -
          (Math.min(minY, sy, ty) - 8),
      },
      path: pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' '),
      organicPath,
      branchWeight:
        connection.category === 'partnership'
          ? 3.2
          : round(11.5 - progress * 6.5),
      uncertain,
    });
  }

  // Build DEDUPLICATED FORKED WOODEN TREE LIMBS (`woodenLimbs`) & ORNAMENTAL LEAFY CROWN TWIGS (`crownTwigs`)!
  const woodenLimbs: WoodenLimb[] = [];
  const crownTwigs: CrownTwig[] = [];
  const coveredParentChild = new Set<string>();

  for (const parentUnit of units) {
    if (!parentUnit.children.length) continue;
    const parentUnion = unionByUnitId.get(parentUnit.id);
    const origin: Point = parentUnion
      ? { x: parentUnion.x, y: round(parentUnit.y - 4) }
      : { x: round(parentUnit.centerX), y: round(parentUnit.y) };

    const progress =
      maxGen > 1 ? (parentUnit.generation - 1) / Math.max(1, maxGen - 1) : 0;
    const baseWeight = round(13.5 - progress * 7.2);

    // Determine target landing point on each child unit (landing right on the bloodline child!)
    const targets = parentUnit.children.map((childUnit) => {
      const bloodChild =
        childUnit.members.find((m) =>
          parentUnit.members.some((pm) => tree.children.get(pm.id)?.has(m.id)),
        ) ?? childUnit.members[0];
      const childPos = positions.get(bloodChild.id)!;
      for (const pm of parentUnit.members) {
        for (const cm of childUnit.members) {
          if (tree.children.get(pm.id)?.has(cm.id)) {
            coveredParentChild.add(`${pm.id}->${cm.id}`);
          }
        }
      }
      return {
        childUnit,
        bloodChildId: bloodChild.id,
        point: {
          x: round(childPos.x + childPos.width / 2),
          y: round(childPos.y + childPos.height),
        },
      };
    });

    if (targets.length === 1) {
      const t = targets[0];
      const dy = t.point.y - origin.y;
      const dx = t.point.x - origin.x;
      const c1: Point = {
        x: round(origin.x + dx * 0.16),
        y: round(origin.y + dy * 0.46),
      };
      const c2: Point = {
        x: round(t.point.x - dx * 0.12),
        y: round(origin.y + dy * 0.62),
      };
      woodenLimbs.push({
        id: `limb-${parentUnit.id}-${t.childUnit.id}`,
        path: `M${origin.x},${origin.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${t.point.x},${t.point.y}`,
        weight: baseWeight,
        generation: parentUnit.generation,
        branchId: t.childUnit.branchId ?? parentUnit.branchId,
        branchIndex: t.childUnit.branchIndex ?? parentUnit.branchIndex,
        memberIds: [...parentUnit.members.map((m) => m.id), t.bloodChildId],
        bounds: cubicBounds(origin, c1, c2, t.point, 16),
      });
    } else {
      // Multi-child organic Y-fork: ONE sturdy stem rises to `forkPt`, then splits smoothly into each child bough!
      const avgChildX =
        targets.reduce((sum, t) => sum + t.point.x, 0) / targets.length;
      const lowestTargetY = Math.max(...targets.map((t) => t.point.y));
      const rise = Math.max(24, origin.y - lowestTargetY);
      const forkPt: Point = {
        x: round(origin.x + (avgChildX - origin.x) * 0.18),
        y: round(origin.y - Math.min(44, rise * 0.34)),
      };
      const stemMid: Point = {
        x: round((origin.x + forkPt.x) / 2),
        y: round((origin.y + forkPt.y) / 2),
      };

      woodenLimbs.push({
        id: `stem-${parentUnit.id}`,
        path: `M${origin.x},${origin.y} Q${origin.x},${stemMid.y} ${forkPt.x},${forkPt.y}`,
        weight: round(baseWeight * 1.16),
        generation: parentUnit.generation,
        branchId: parentUnit.branchId,
        branchIndex: parentUnit.branchIndex,
        memberIds: [
          ...parentUnit.members.map((m) => m.id),
          ...targets.map((t) => t.bloodChildId),
        ],
        bounds: cubicBounds(origin, stemMid, stemMid, forkPt, 18),
      });

      const boughWeight = round(Math.max(4.2, baseWeight * 0.86));
      targets.forEach((t, idx) => {
        const dx = t.point.x - forkPt.x;
        const dy = t.point.y - forkPt.y;
        // Outward sweeping oak-limb curve (branches bow slightly outward before rising into the plaque!)
        const c1: Point = {
          x: round(forkPt.x + dx * 0.56),
          y: round(forkPt.y + dy * 0.24),
        };
        const c2: Point = {
          x: round(t.point.x - dx * 0.08),
          y: round(forkPt.y + dy * 0.68),
        };
        woodenLimbs.push({
          id: `bough-${parentUnit.id}-${t.childUnit.id}`,
          path: `M${forkPt.x},${forkPt.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${t.point.x},${t.point.y}`,
          weight: boughWeight,
          generation: parentUnit.generation,
          branchId: t.childUnit.branchId ?? parentUnit.branchId,
          branchIndex: t.childUnit.branchIndex ?? parentUnit.branchIndex,
          memberIds: [...parentUnit.members.map((m) => m.id), t.bloodChildId],
          bounds: cubicBounds(forkPt, c1, c2, t.point, 16),
        });

        // Sprout decorative leafy twigs off outer boughs so the tree has a lush botanical crown!
        if (!needsCompactWrap && (idx === 0 || idx === targets.length - 1)) {
          const midLimb: Point = {
            x: round(forkPt.x + dx * 0.52),
            y: round(forkPt.y + dy * 0.44),
          };
          const outwardDir = dx < -10 ? -1 : dx > 10 ? 1 : idx === 0 ? -1 : 1;
          const twigAngle = outwardDir < 0 ? -Math.PI * 0.82 : -Math.PI * 0.18;
          crownTwigs.push(
            makeTwigWithLeaves(
              `fork-twig-${parentUnit.id}-${idx}`,
              midLimb,
              twigAngle,
              76,
              outwardDir * 12,
              round(Math.max(2.6, boughWeight * 0.45)),
              (idx % 2) as 0 | 1,
              t.childUnit.branchId ?? parentUnit.branchId,
            ),
          );
        }
      });
    }
  }

  // Add secondary/step/disputed/cross-partner connections not covered by the primary wooden limbs.
  for (const link of tree.connections) {
    if (link.category === 'partnership') {
      const a = positions.get(link.a);
      const b = positions.get(link.b);
      if (!a || !b) continue;
      // Skip if already rendered as an adjoining Couple Unit '+' medallion
      if (a.coupleUnitId && a.coupleUnitId === b.coupleUnitId) continue;
      const p0 = { x: round(a.x + a.width / 2), y: round(a.y + a.height / 2) };
      const p3 = { x: round(b.x + b.width / 2), y: round(b.y + b.height / 2) };
      const archY = round(Math.max(p0.y, p3.y) + 34);
      const c1 = { x: p0.x, y: archY };
      const c2 = { x: p3.x, y: archY };
      woodenLimbs.push({
        id: `extra-partner-${link.id}`,
        path: `M${p0.x},${p0.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p3.x},${p3.y}`,
        weight: 3,
        generation: a.generation,
        memberIds: [link.a, link.b],
        dashed: '6 5',
        uncertain:
          link.provenance === 'ai_suggested' ||
          link.verification === 'disputed',
        bounds: cubicBounds(p0, c1, c2, p3, 12),
      });
      continue;
    }

    if (link.category === 'parent') {
      if (
        coveredParentChild.has(`${link.parent}->${link.child}`) &&
        link.kind !== 'step' &&
        link.provenance !== 'ai_suggested' &&
        link.verification !== 'disputed'
      ) {
        continue;
      }
      const pNode = positions.get(link.parent);
      const cNode = positions.get(link.child);
      if (!pNode || !cNode) continue;
      const p0 = {
        x: round(pNode.x + pNode.width / 2),
        y: pNode.y > cNode.y ? pNode.y : pNode.y + pNode.height,
      };
      const p3 = {
        x: round(cNode.x + cNode.width / 2),
        y: pNode.y > cNode.y ? cNode.y + cNode.height : cNode.y,
      };
      const c1 = { x: p0.x, y: round(p0.y + (p3.y - p0.y) * 0.45) };
      const c2 = { x: p3.x, y: round(p0.y + (p3.y - p0.y) * 0.6) };
      const uncertain =
        link.provenance === 'ai_suggested' || link.verification === 'disputed';
      woodenLimbs.push({
        id: `extra-parent-${link.id}`,
        path: `M${p0.x},${p0.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p3.x},${p3.y}`,
        weight: link.kind === 'step' || uncertain ? 3.2 : 5.2,
        generation: pNode.generation,
        branchId: cNode.branchId ?? pNode.branchId,
        branchIndex: cNode.branchIndex ?? pNode.branchIndex,
        memberIds: [link.parent, link.child],
        dashed: uncertain ? '4 6' : link.kind === 'step' ? '8 5' : undefined,
        uncertain,
        bounds: cubicBounds(p0, c1, c2, p3, 12),
      });
    } else if (link.category === 'other') {
      const a = positions.get(link.a);
      const b = positions.get(link.b);
      if (!a || !b) continue;
      const p0 = { x: round(a.x + a.width / 2), y: round(a.y) };
      const p3 = { x: round(b.x + b.width / 2), y: round(b.y) };
      const topY = round(Math.min(p0.y, p3.y) - 26);
      const c1 = { x: p0.x, y: topY };
      const c2 = { x: p3.x, y: topY };
      woodenLimbs.push({
        id: `other-${link.id}`,
        path: `M${p0.x},${p0.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${p3.x},${p3.y}`,
        weight: 2.6,
        generation: a.generation,
        memberIds: [link.a, link.b],
        dashed: '7 5',
        uncertain:
          link.provenance === 'ai_suggested' ||
          link.verification === 'disputed',
        bounds: cubicBounds(p0, c1, c2, p3, 12),
      });
    }
  }

  // Sprout leafy crown twigs above leaf/outer units (creating the rich botanical oak canopy like 'Семейство Геновски'!)
  if (!needsCompactWrap) {
    units.slice(0, 48).forEach((u, idx) => {
      if (u.children.length === 0) {
        const topCenter: Point = {
          x: round(u.centerX),
          y: round(u.y + 4),
        };
        const relX = (u.centerX - trunkX) / Math.max(260, crownHalfWidth);
        const baseUpAngle = -Math.PI / 2 + relX * 0.52;
        crownTwigs.push(
          makeTwigWithLeaves(
            `crown-tip-a-${u.id}`,
            { x: round(topCenter.x - 18), y: topCenter.y },
            baseUpAngle - 0.34,
            68,
            -10,
            3.2,
            (idx % 2) as 0 | 1,
            u.branchId,
          ),
          makeTwigWithLeaves(
            `crown-tip-b-${u.id}`,
            { x: round(topCenter.x + 18), y: topCenter.y },
            baseUpAngle + 0.34,
            64,
            10,
            3.0,
            ((idx + 1) % 2) as 0 | 1,
            u.branchId,
          ),
        );
      }
      // Side foliage twigs on the outermost left and right units of each generation
      const genPeers = unitsByGen.get(u.generation) ?? [];
      if (genPeers.length >= 1) {
        const leftMost = genPeers.reduce((m, cur) =>
          cur.centerX < m.centerX ? cur : m,
        );
        const rightMost = genPeers.reduce((m, cur) =>
          cur.centerX > m.centerX ? cur : m,
        );
        if (u === leftMost) {
          crownTwigs.push(
            makeTwigWithLeaves(
              `flank-left-${u.id}`,
              {
                x: round(u.centerX - u.width / 2 + 6),
                y: round(u.y + u.height * 0.5),
              },
              -Math.PI * 0.88,
              74,
              -12,
              3.4,
              0,
              u.branchId,
            ),
          );
        }
        if (u === rightMost) {
          crownTwigs.push(
            makeTwigWithLeaves(
              `flank-right-${u.id}`,
              {
                x: round(u.centerX + u.width / 2 - 6),
                y: round(u.y + u.height * 0.5),
              },
              -Math.PI * 0.12,
              74,
              12,
              3.4,
              1,
              u.branchId,
            ),
          );
        }
      }
    });
  }

  // Trunk base & primary root-boughs connecting the oak trunk up to the founding root units
  const groundY = diagramHeight - 28;
  const trunkAnchorUnits = treeRoots.length
    ? treeRoots
    : rootUnits.slice(0, 12);
  const lowestAnchorBottom = trunkAnchorUnits.length
    ? Math.max(...trunkAnchorUnits.map((u) => u.y + u.height))
    : diagramHeight - trunkReserve;
  const trunkSplitY = Math.min(groundY - 64, lowestAnchorBottom + 36);

  const trunkBoughs: TrunkBough[] = trunkAnchorUnits.flatMap((u) =>
    u.members.map((member) => {
      const pos = positions.get(member.id)!;
      const targetX = round(pos.x + pos.width / 2);
      const targetY = round(pos.y + pos.height);
      const dx = targetX - trunkX;
      const startX = round(trunkX + Math.max(-22, Math.min(22, dx * 0.14)));
      const c1: Point = {
        x: round(startX + dx * 0.34),
        y: round(trunkSplitY - (trunkSplitY - targetY) * 0.46),
      };
      const c2: Point = {
        x: round(targetX - dx * 0.12),
        y: round(targetY + Math.max(18, (trunkSplitY - targetY) * 0.34)),
      };
      return {
        id: `trunk-bough-${member.id}`,
        path: `M${startX},${round(trunkSplitY)} C${c1.x},${c1.y} ${c2.x},${c2.y} ${targetX},${targetY}`,
        weight: u === primaryRoot ? 14.5 : 10.5,
        bounds: cubicBounds(
          { x: startX, y: round(trunkSplitY) },
          c1,
          c2,
          { x: targetX, y: targetY },
          18,
        ),
      };
    }),
  );

  // Soft canopy clouds framing each family unit
  const canopy: CanopyCluster[] = units.slice(0, 90).map((u, idx) => ({
    id: `canopy-${u.id}`,
    cx: round(u.centerX),
    cy: round(u.y + u.height / 2 - 6),
    rx: round(u.width * 0.72 + 44),
    ry: round(72 + (idx % 2) * 14),
    tone: idx % 3 === 0 ? 'deep' : idx % 3 === 1 ? 'mid' : 'bright',
    swayGroup: (idx % 2) as 0 | 1,
  }));

  // Subtle curved Generation Guide Arcs ('Пок. 1', 'Пок. 2'...) across the canopy
  const generationArcs: GenerationArc[] = [];
  if (!needsCompactWrap && sortedGenerations.length > 1) {
    for (const gen of sortedGenerations) {
      const genUnits = unitsByGen.get(gen) ?? [];
      if (!genUnits.length) continue;
      const centerUnits = [...genUnits].sort(
        (a, b) => Math.abs(a.centerX - trunkX) - Math.abs(b.centerX - trunkX),
      );
      const apexY = round(centerUnits[0].y + cardHeight / 2);
      const leftX = margin - 10;
      const rightX = diagramWidth - margin + 10;
      const wingDrop = gen === 1 ? 14 : 68;
      const path = `M${leftX},${apexY + wingDrop} Q${trunkX},${apexY - wingDrop * 0.35} ${rightX},${apexY + wingDrop}`;
      generationArcs.push({
        generation: gen,
        path,
        labelPoint: { x: leftX + 6, y: apexY + wingDrop - 8 },
      });
    }
  }

  const branches: MajorBranch[] = majorBranchDefs.map((b) => ({
    id: b.id,
    index: b.index,
    label: b.label,
    founderIds: b.rootUnit.members.map((m) => m.id),
    memberIds: b.members,
    anchor: {
      x: round(b.rootUnit.centerX),
      y: round(b.rootUnit.y + b.rootUnit.height / 2),
    },
  }));

  return {
    moveGroups,
    positions,
    rows,
    lines,
    unions,
    woodenLimbs,
    crownTwigs,
    branches,
    generationArcs,
    trunk: {
      x: trunkX,
      groundY,
      splitY: round(trunkSplitY),
      boughs: trunkBoughs,
    },
    canopy,
    width: diagramWidth,
    height: diagramHeight,
  };
}

function isDescendantOf(unit: FamilyUnit, ancestor: FamilyUnit): boolean {
  let cur: FamilyUnit | undefined = unit;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parentUnit;
  }
  return false;
}

function resolveRowSpacing(
  genUnits: FamilyUnit[],
  anchorX: number,
  splitRoot: FamilyUnit | undefined,
) {
  if (genUnits.length <= 1) return;
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let i = 1; i < genUnits.length; i++) {
      const left = genUnits[i - 1];
      const right = genUnits[i];
      const differentMajorBranch =
        Boolean(splitRoot) &&
        left.branchId !== right.branchId &&
        Boolean(left.branchId || right.branchId);
      const minGap = differentMajorBranch ? majorBranchGap : siblingUnitGap;
      const requiredDist = (left.width + right.width) / 2 + minGap;
      const actualDist = right.centerX - left.centerX;
      if (actualDist < requiredDist) {
        const push = (requiredDist - actualDist) / 2;
        left.centerX -= push;
        right.centerX += push;
        changed = true;
      }
    }
    if (!changed) break;
  }
  // Re-center gently around anchorX if drift occurred
  const mid = (genUnits[0].centerX + genUnits[genUnits.length - 1].centerX) / 2;
  const drift = (mid - anchorX) * 0.15;
  for (const u of genUnits) u.centerX -= drift;
}

export function viewBounds(
  viewport: Viewport,
  transform: TreeTransform,
  overscan = 60,
): Rectangle {
  const extra = overscan / transform.scale;
  return {
    x: -transform.x / transform.scale - extra,
    y: -transform.y / transform.scale - extra,
    width: viewport.width / transform.scale + 2 * extra,
    height: viewport.height / transform.scale + 2 * extra,
  };
}

export function overlaps(a: Rectangle, b: Rectangle) {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function inView(rows: readonly PositionedPerson[][], bounds: Rectangle) {
  const visible: PositionedPerson[] = [];
  for (const row of rows) {
    if (!row.length) continue;
    // Because rows band nodes within 28px of row[0].y, allow a 36px vertical band cushion
    if (
      row[0].y - 36 > bounds.y + bounds.height ||
      row[0].y + row[0].height + 36 < bounds.y
    )
      continue;
    let low = 0;
    let high = row.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (row[mid].x + row[mid].width < bounds.x) low = mid + 1;
      else high = mid;
    }
    for (
      let index = low;
      index < row.length && row[index].x <= bounds.x + bounds.width;
      index++
    ) {
      if (overlaps(row[index], bounds)) visible.push(row[index]);
    }
  }
  return visible;
}

export function zoomAt(
  transform: TreeTransform,
  factor: number,
  anchor: Point,
): TreeTransform {
  const scale = Math.min(2.5, Math.max(0.06, transform.scale * factor));
  const ratio = scale / transform.scale;
  return {
    scale,
    x: anchor.x - (anchor.x - transform.x) * ratio,
    y: anchor.y - (anchor.y - transform.y) * ratio,
  };
}

export function centerOn(
  transform: TreeTransform,
  viewport: Viewport,
  point: Point,
): TreeTransform {
  return {
    scale: transform.scale,
    x: viewport.width / 2 - point.x * transform.scale,
    y: viewport.height / 2 - point.y * transform.scale,
  };
}

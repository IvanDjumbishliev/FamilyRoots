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
export type TreeTransform = Point & { scale: number };
export type Viewport = { width: number; height: number };

const cardWidth = 168;
const cardHeight = 72;
const columnStep = 220;
const rowStep = 156;
const margin = 44;
const trunkReserve = 148;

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
    // Keep isolated cyclic components from older/imported data navigable.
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
  const inDegree = new Map(
    [...tree.byId.keys()].map((id) => [id, tree.parents.get(id)?.size ?? 0]),
  );
  const queue = [...inDegree]
    .filter(([, count]) => count === 0)
    .map(([id]) => id);
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index];
    const current = rank.get(id) ?? 1;
    rank.set(id, current);
    for (const child of tree.children.get(id) ?? []) {
      rank.set(child, Math.max(rank.get(child) ?? 1, current + 1));
      const remaining = (inDegree.get(child) ?? 0) - 1;
      inDegree.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }

  // Align married-in co-parents (who have no recorded parents of their own)
  // directly one generation below their oldest child so couples share a limb.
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

  // Align childless rootless spouses to their partner's generation.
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

  return rank;
}

function pathFor(
  a: PositionedPerson,
  b: PositionedPerson,
  link: Connection,
  offset: number,
): Point[] {
  const from = a.x + a.width / 2 + offset;
  const to = b.x + b.width / 2 + offset;
  if (link.category === 'parent' && a.y < b.y) {
    const sourceY = a.y + a.height;
    const topLane = sourceY + 22 + offset;
    const bottomLane = b.y - 20 - offset;
    const channel = b.x - 16 - offset;
    return a.x === b.x && b.y - a.y === rowStep
      ? [
          { x: from, y: sourceY },
          { x: to, y: b.y },
        ]
      : [
          { x: from, y: sourceY },
          { x: from, y: topLane },
          { x: channel, y: topLane },
          { x: channel, y: bottomLane },
          { x: to, y: bottomLane },
          { x: to, y: b.y },
        ];
  }
  const lane = (link.category === 'partnership' ? 18 : 30) + offset;
  if (a.y === b.y) {
    return [
      { x: from, y: a.y },
      { x: from, y: a.y - lane },
      { x: to, y: b.y - lane },
      { x: to, y: b.y },
    ];
  }
  const channel = b.x - 30 - offset;
  return [
    { x: from, y: a.y },
    { x: from, y: a.y - lane },
    { x: channel, y: a.y - lane },
    { x: channel, y: b.y - lane },
    { x: to, y: b.y - lane },
    { x: to, y: b.y },
  ];
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

function buildOrganicBranchPath(
  parentNode: PositionedPerson,
  childNode: PositionedPerson,
  link: Connection,
  offset: number,
  unionPoint?: Point,
): { d: string; bounds: Rectangle } {
  if (link.category === 'partnership') {
    const left = parentNode.x <= childNode.x ? parentNode : childNode;
    const right = parentNode.x <= childNode.x ? childNode : parentNode;
    if (
      Math.abs(left.y - right.y) < 6 &&
      right.x - (left.x + left.width) < columnStep
    ) {
      const startX = left.x + left.width;
      const startY = left.y + left.height / 2;
      const endX = right.x;
      const endY = right.y + right.height / 2;
      const midX = (startX + endX) / 2;
      const archY = Math.min(startY, endY) - 6 - offset * 0.5;
      const d = `M${round(startX)},${round(startY)} Q${round(midX)},${round(archY)} ${round(endX)},${round(endY)}`;
      const minX = Math.min(startX, endX);
      const minY = Math.min(startY, endY, archY);
      return {
        d,
        bounds: {
          x: minX,
          y: minY,
          width: Math.max(1, Math.max(startX, endX) - minX),
          height: Math.max(1, Math.max(startY, endY) - minY),
        },
      };
    }
    const sx = parentNode.x + parentNode.width / 2;
    const sy = parentNode.y + parentNode.height / 2;
    const tx = childNode.x + childNode.width / 2;
    const ty = childNode.y + childNode.height / 2;
    const bow = 36 + offset * 2;
    const cy1 = Math.max(sy, ty) + bow;
    const d = `M${round(sx)},${round(sy)} C${round(sx)},${round(cy1)} ${round(tx)},${round(cy1)} ${round(tx)},${round(ty)}`;
    const minX = Math.min(sx, tx);
    const minY = Math.min(sy, ty);
    return {
      d,
      bounds: {
        x: minX,
        y: minY,
        width: Math.abs(tx - sx) + 8,
        height: Math.max(sy, ty, cy1) - minY + 8,
      },
    };
  }

  // Ancestors sit below descendants (parentNode.y > childNode.y after inversion)
  const growsUp = parentNode.y > childNode.y;
  const startX = unionPoint
    ? unionPoint.x
    : parentNode.x + parentNode.width / 2 + offset * 0.6;
  const startY = unionPoint
    ? unionPoint.y
    : growsUp
      ? parentNode.y
      : parentNode.y + parentNode.height;
  const endX = childNode.x + childNode.width / 2 + offset * 0.6;
  const endY = growsUp ? childNode.y + childNode.height : childNode.y;

  const dy = endY - startY;
  const dx = endX - startX;
  const curveBow = Math.sign(dx || 1) * Math.min(22, Math.abs(dx) * 0.08);
  const c1x = startX + curveBow;
  const c1y = startY + dy * 0.48;
  const c2x = endX - curveBow;
  const c2y = startY + dy * 0.56;

  const d = `M${round(startX)},${round(startY)} C${round(c1x)},${round(c1y)} ${round(c2x)},${round(c2y)} ${round(endX)},${round(endY)}`;
  const xs = [startX, c1x, c2x, endX];
  const ys = [startY, c1y, c2y, endY];
  const minX = Math.min(...xs) - 8;
  const minY = Math.min(...ys) - 8;
  return {
    d,
    bounds: {
      x: minX,
      y: minY,
      width: Math.max(...xs) + 8 - minX,
      height: Math.max(...ys) + 8 - minY,
    },
  };
}

export function layoutTree(tree: TreeIndex, included: ReadonlySet<string>) {
  const rank = generations(tree);
  const groups = new Map<number, TreePerson[]>();
  for (const id of included) {
    const person = tree.byId.get(id);
    if (!person) continue;
    const generation = rank.get(id) ?? 1;
    const row = groups.get(generation) ?? [];
    row.push(person);
    groups.set(generation, row);
  }

  const partners = new Map<string, string[]>();
  for (const link of tree.connections) {
    if (
      link.category !== 'partnership' ||
      !included.has(link.a) ||
      !included.has(link.b)
    )
      continue;
    if ((rank.get(link.a) ?? 1) !== (rank.get(link.b) ?? 1)) continue;
    for (const [a, b] of [
      [link.a, link.b],
      [link.b, link.a],
    ]) {
      const peers = partners.get(a) ?? [];
      peers.push(b);
      partners.set(a, peers);
    }
  }

  const maxColumns = 8;
  const columns = Math.min(
    maxColumns,
    Math.max(1, ...[...groups.values()].map((members) => members.length)),
  );
  const diagramWidth = 2 * margin + (columns - 1) * columnStep + cardWidth;
  const positions = new Map<string, PositionedPerson>();
  const rows: PositionedPerson[][] = [];
  const placement = [...groups].sort(([a], [b]) => a - b);
  const maxGeneration = Math.max(1, ...placement.map(([gen]) => gen));
  let generationTop = margin + trunkReserve;
  let diagramBottom = generationTop;

  placement.forEach(([generation, members]) => {
    function directParentCenter(id: string) {
      const previous = [...(tree.parents.get(id) ?? [])]
        .map((parent) => positions.get(parent)?.x)
        .filter((value): value is number => value !== undefined);
      return previous.length
        ? previous.reduce((sum, x) => sum + x, 0) / previous.length
        : Number.MAX_SAFE_INTEGER;
    }
    function parentCenter(id: string) {
      const direct = directParentCenter(id);
      if (Number.isFinite(direct)) return direct;
      for (const peer of partners.get(id) ?? []) {
        const peerCenter = directParentCenter(peer);
        if (Number.isFinite(peerCenter)) return peerCenter + 1;
      }
      return direct;
    }
    const centers = new Map(
      members.map((person) => [person.id, parentCenter(person.id)]),
    );
    members.sort((a, b) => {
      const aCenter = centers.get(a.id) ?? 0;
      const bCenter = centers.get(b.id) ?? 0;
      const aligned =
        Number.isFinite(aCenter) && Number.isFinite(bCenter)
          ? aCenter - bCenter
          : Number.isFinite(aCenter)
            ? -1
            : Number.isFinite(bCenter)
              ? 1
              : 0;
      return (
        aligned || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
      );
    });

    const ordered: TreePerson[] = [];
    const seen = new Set<string>();
    for (const member of members) {
      const queue = [member.id];
      for (let index = 0; index < queue.length; index++) {
        const id = queue[index];
        const person = tree.byId.get(id);
        if (seen.has(id) || !person) continue;
        seen.add(id);
        ordered.push(person);
        queue.push(...(partners.get(id) ?? []));
      }
    }

    const totalWrappedRows = Math.max(
      1,
      Math.ceil(ordered.length / maxColumns),
    );
    for (let wrapIndex = 0; wrapIndex < totalWrappedRows; wrapIndex++) {
      const slice = ordered.slice(
        wrapIndex * maxColumns,
        (wrapIndex + 1) * maxColumns,
      );
      const rowSpanWidth = (slice.length - 1) * columnStep + cardWidth;
      const rowStartX = Math.round((diagramWidth - rowSpanWidth) / 2);
      const placedRow = slice.map((person, colInSlice) => {
        const positioned: PositionedPerson = {
          person,
          generation,
          x: rowStartX + colInSlice * columnStep,
          y: generationTop + wrapIndex * rowStep,
          width: cardWidth,
          height: cardHeight,
        };
        positions.set(person.id, positioned);
        return positioned;
      });
      rows.push(placedRow);
    }

    diagramBottom =
      generationTop + (totalWrappedRows - 1) * rowStep + cardHeight;
    generationTop += totalWrappedRows * rowStep + rowStep;
  });

  const rawLines: {
    connection: Connection;
    bounds: Rectangle;
    path: string;
    uncertain: boolean;
  }[] = [];
  const pairs = new Map<string, number>();
  for (const connection of tree.connections) {
    const [first, second] = endpoints(connection);
    const a = positions.get(first);
    const b = positions.get(second);
    if (!a || !b) continue;
    const pair = JSON.stringify([first, second].sort());
    const occurrence = pairs.get(pair) ?? 0;
    const offset = (occurrence % 4) * 4;
    pairs.set(pair, occurrence + 1);
    const points = pathFor(a, b, connection, offset);
    const x = Math.min(...points.map((point) => point.x));
    const y = Math.min(...points.map((point) => point.y));
    rawLines.push({
      connection,
      bounds: {
        x,
        y,
        width: Math.max(...points.map((point) => point.x)) - x,
        height: Math.max(...points.map((point) => point.y)) - y,
      },
      path: points
        .map(
          (point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`,
        )
        .join(' '),
      uncertain:
        connection.provenance === 'ai_suggested' ||
        connection.verification === 'disputed',
    });
  }

  // Place the oldest generation at the roots and descendants growing upward.
  const diagramHeight = diagramBottom + margin;
  for (const person of positions.values()) {
    person.y = diagramHeight - person.y - person.height;
  }
  rows.reverse();

  // Compute adjacent partner '+' union clasps in final upward coordinates.
  const unions: PartnerUnion[] = [];
  const unionByPair = new Map<string, PartnerUnion>();
  for (const connection of tree.connections) {
    if (connection.category !== 'partnership') continue;
    const a = positions.get(connection.a);
    const b = positions.get(connection.b);
    if (!a || !b) continue;
    const left = a.x <= b.x ? a : b;
    const right = a.x <= b.x ? b : a;
    if (
      Math.abs(left.y - right.y) < 8 &&
      right.x - (left.x + left.width) <= columnStep
    ) {
      const ux = (left.x + left.width + right.x) / 2;
      const uy = left.y + left.height / 2;
      const uncertain =
        connection.provenance === 'ai_suggested' ||
        connection.verification === 'disputed';
      const key = [connection.a, connection.b].sort().join('::');
      if (!unionByPair.has(key)) {
        const union: PartnerUnion = {
          id: connection.id,
          aId: left.person.id,
          bId: right.person.id,
          x: ux,
          y: uy,
          former: connection.status === 'former',
          uncertain,
          bounds: { x: ux - 18, y: uy - 18, width: 36, height: 36 },
        };
        unions.push(union);
        unionByPair.set(key, union);
      }
    }
  }

  // Build final TreeLine records with both collision-tested path and organic curved boughs.
  const organicPairs = new Map<string, number>();
  const lines: TreeLine[] = rawLines.map((raw) => {
    const invertedY = diagramHeight - raw.bounds.y - raw.bounds.height;
    const invertedPath = raw.path.replace(
      /([ML])(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g,
      (_, command: string, x: string, y: string) =>
        `${command}${x},${diagramHeight - Number(y)}`,
    );
    const [first, second] = endpoints(raw.connection);
    const a = positions.get(first)!;
    const b = positions.get(second)!;
    const pair = JSON.stringify([first, second].sort());
    const occurrence = organicPairs.get(pair) ?? 0;
    const offset = (occurrence % 4) * 4;
    organicPairs.set(pair, occurrence + 1);

    // If a child has two partnered parents with a union medallion, sprout from the union clasp!
    let unionAnchor: Point | undefined;
    if (
      raw.connection.category === 'parent' &&
      raw.connection.kind === 'biological' &&
      !raw.uncertain
    ) {
      const childParents = [...(tree.parents.get(raw.connection.child) ?? [])];
      for (const otherParent of childParents) {
        if (otherParent === raw.connection.parent) continue;
        const key = [raw.connection.parent, otherParent].sort().join('::');
        const union = unionByPair.get(key);
        if (union) {
          unionAnchor = { x: union.x, y: union.y - 11 };
          break;
        }
      }
    }

    const organic = buildOrganicBranchPath(
      a,
      b,
      raw.connection,
      offset,
      unionAnchor,
    );
    const gen = Math.min(a.generation, b.generation);
    const progress = maxGeneration > 1 ? (gen - 1) / (maxGeneration - 1) : 0;
    const branchWeight =
      raw.connection.category === 'partnership'
        ? 3.2
        : round(8.6 - progress * 4.4);

    return {
      connection: raw.connection,
      bounds: {
        x: Math.min(raw.bounds.x, organic.bounds.x),
        y: Math.min(invertedY, organic.bounds.y),
        width:
          Math.max(
            raw.bounds.x + raw.bounds.width,
            organic.bounds.x + organic.bounds.width,
          ) - Math.min(raw.bounds.x, organic.bounds.x),
        height:
          Math.max(
            invertedY + raw.bounds.height,
            organic.bounds.y + organic.bounds.height,
          ) - Math.min(invertedY, organic.bounds.y),
      },
      path: invertedPath,
      organicPath: organic.d,
      branchWeight,
      uncertain: raw.uncertain,
    };
  });

  // Compute primary trunk anchor and supporting root-boughs reaching the founding nodes.
  const lowestNodes = [...positions.values()].filter(
    (node) => !tree.parents.get(node.person.id)?.size || node.generation === 1,
  );
  const anchorTargets = lowestNodes.length
    ? lowestNodes
    : [...positions.values()];
  const trunkX = anchorTargets.length
    ? round(
        anchorTargets.reduce((sum, node) => sum + node.x + node.width / 2, 0) /
          anchorTargets.length,
      )
    : round(diagramWidth / 2);
  const groundY = diagramHeight - 24;
  const lowestCardBottom = anchorTargets.length
    ? Math.max(...anchorTargets.map((node) => node.y + node.height))
    : diagramHeight - trunkReserve;
  const trunkSplitY = Math.min(groundY - 46, lowestCardBottom + 34);

  const trunkBoughs: TrunkBough[] = anchorTargets
    .filter((node) => node.y + node.height >= lowestCardBottom - rowStep * 1.4)
    .slice(0, 16)
    .map((node) => {
      const targetX = node.x + node.width / 2;
      const targetY = node.y + node.height;
      const dx = targetX - trunkX;
      const startX = trunkX + Math.max(-18, Math.min(18, dx * 0.08));
      const c1x = startX + dx * 0.25;
      const c1y = trunkSplitY - (trunkSplitY - targetY) * 0.45;
      const c2x = targetX - dx * 0.14;
      const c2y = targetY + Math.max(24, (trunkSplitY - targetY) * 0.35);
      const d = `M${round(startX)},${round(trunkSplitY)} C${round(c1x)},${round(c1y)} ${round(c2x)},${round(c2y)} ${round(targetX)},${round(targetY)}`;
      const minX = Math.min(startX, c1x, c2x, targetX) - 12;
      const minY = Math.min(trunkSplitY, c1y, c2y, targetY) - 12;
      return {
        id: `trunk-${node.person.id}`,
        path: d,
        weight: 10.5,
        bounds: {
          x: minX,
          y: minY,
          width: Math.max(startX, c1x, c2x, targetX) + 12 - minX,
          height: Math.max(trunkSplitY, c1y, c2y, targetY) + 12 - minY,
        },
      };
    });

  // Organic background canopy clusters cradling the generations like living oak foliage.
  const canopy: CanopyCluster[] = [];
  rows.forEach((row, rowIndex) => {
    if (!row.length) return;
    const minX = row[0].x;
    const maxX = row[row.length - 1].x + row[row.length - 1].width;
    const centerY = row[0].y + row[0].height / 2;
    const span = maxX - minX;
    const clusterCount = Math.max(2, Math.min(5, Math.ceil(span / 320) + 1));
    for (let i = 0; i < clusterCount; i++) {
      const t = clusterCount === 1 ? 0.5 : i / (clusterCount - 1);
      const cx = round(minX + 30 + t * Math.max(40, span - 60));
      const cy = round(centerY + (i % 2 === 0 ? -14 : 10));
      canopy.push({
        id: `canopy-${rowIndex}-${i}`,
        cx,
        cy,
        rx: round(145 + ((rowIndex + i) % 3) * 28),
        ry: round(78 + ((rowIndex + i) % 2) * 18),
        tone: i % 3 === 0 ? 'deep' : i % 3 === 1 ? 'mid' : 'bright',
        swayGroup: ((rowIndex + i) % 2) as 0 | 1,
      });
    }
  });

  return {
    positions,
    rows,
    lines,
    unions,
    trunk: {
      x: trunkX,
      groundY,
      splitY: trunkSplitY,
      boughs: trunkBoughs,
    },
    canopy,
    width: diagramWidth,
    height: diagramHeight,
  };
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
    if (
      !row.length ||
      row[0].y > bounds.y + bounds.height ||
      row[0].y + row[0].height < bounds.y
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
    )
      visible.push(row[index]);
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

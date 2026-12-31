import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Connection } from '../relationships/relationshipGraph';
import {
  centerOn,
  indexTree,
  inView,
  layoutTree,
  overlaps,
  viewBounds,
  visiblePeople,
  zoomAt,
  type TreePerson,
} from './treeLayout';

const people = (...ids: string[]): TreePerson[] =>
  ids.map((id) => ({ id, name: id, aliases: [] }));
const edge = (
  parent: string,
  child: string,
  kind: 'biological' | 'adoptive' | 'step' = 'biological',
): Connection => ({
  id: parent + child + kind,
  category: 'parent',
  parent,
  child,
  kind,
  verification: 'verified',
  provenance: 'documented',
  notes: null,
});
const partner = (a: string, b: string): Connection => ({
  id: a + b,
  category: 'partnership',
  a,
  b,
  kind: 'marriage',
  status: 'former',
  verification: 'unverified',
  provenance: 'user_reported',
  notes: null,
  startedOn: null,
  endedOn: null,
  startPrecision: 'unknown',
  endPrecision: 'unknown',
  startApproximate: false,
  endApproximate: false,
});

test('shared branches stay visible through another parent and scopes follow the selected person', () => {
  const graph = indexTree(people('A', 'B', 'C', 'D', 'E', 'F'), [
    edge('A', 'B'),
    edge('A', 'C', 'adoptive'),
    edge('C', 'D'),
    edge('B', 'D', 'step'),
    edge('F', 'C'),
    partner('B', 'C'),
  ]);
  assert.deepEqual(
    [...visiblePeople(graph, 'ancestors', 'D', new Set())].sort(),
    ['A', 'B', 'C', 'D', 'F'],
  );
  assert.deepEqual(
    [...visiblePeople(graph, 'descendants', 'B', new Set())].sort(),
    ['B', 'D'],
  );
  assert.deepEqual(
    [...visiblePeople(graph, 'full', undefined, new Set(['B']))].sort(),
    ['A', 'B', 'C', 'D', 'E', 'F'],
  );
  assert.deepEqual(
    [...visiblePeople(graph, 'full', undefined, new Set(['B', 'C']))].sort(),
    ['A', 'B', 'C', 'E', 'F'],
  );
});

test('immediate family view includes direct parents, children and partners', () => {
  const graph = indexTree(
    people('parent', 'focus', 'child', 'partner', 'cousin'),
    [
      edge('parent', 'focus'),
      edge('focus', 'child'),
      partner('focus', 'partner'),
      edge('cousin', 'parent'),
    ],
  );
  assert.deepEqual(
    [...visiblePeople(graph, 'family', 'focus', new Set())].sort(),
    ['child', 'focus', 'parent', 'partner'],
  );
});

test('placement of more than 100 people has separate cards and culls offscreen nodes', () => {
  const ids = Array.from({ length: 128 }, (_, index) => String(index));
  const graph = indexTree(
    people(...ids),
    ids.slice(1).map((id, index) => edge(String(Math.floor(index / 3)), id)),
  );
  const layout = layoutTree(graph, new Set(ids));
  const positions = [...layout.positions.values()];
  assert.equal(positions.length, 128);
  assert.equal(layout.lines.length, 127);
  for (const id of ids.slice(1)) {
    const parent = layout.positions.get(
      String(Math.floor((Number(id) - 1) / 3)),
    )!;
    const child = layout.positions.get(id)!;
    assert.equal(child.generation, parent.generation + 1);
    assert.ok(child.y < parent.y, 'children appear above their parents');
  }
  assert.ok(
    positions.every((a, index) =>
      positions.slice(index + 1).every((b) => !overlaps(a, b)),
    ),
  );
  const visible = inView(
    layout.rows,
    viewBounds({ width: 390, height: 440 }, { x: 0, y: 0, scale: 1 }),
  );
  assert.ok(visible.length < positions.length / 2);
});

test('a cycle does not flatten subsequent generations', () => {
  const graph = indexTree(people('A', 'B', 'C', 'D'), [
    edge('A', 'B'),
    edge('B', 'A'),
    edge('B', 'C'),
    edge('C', 'D'),
  ]);
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.equal(layout.positions.get('C')!.generation, 2);
  assert.equal(layout.positions.get('D')!.generation, 3);
  assert.equal(layout.lines.length, 4);
});

test('a partner is not visually treated as an unrecorded parent', () => {
  const graph = indexTree(people('A', 'B', 'C'), [
    partner('A', 'B'),
    edge('A', 'C'),
  ]);
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.notEqual(
    layout.positions.get('A')!.coupleUnitId,
    layout.positions.get('B')!.coupleUnitId,
  );
  assert.ok(
    layout.woodenLimbs.some(
      (limb) =>
        limb.memberIds.includes('A') &&
        limb.memberIds.includes('C') &&
        !limb.memberIds.includes('B'),
    ),
  );
});

test('wide connected trees retain their full bounds when an isolated person is present', () => {
  const children = Array.from({ length: 20 }, (_, i) => `child${i}`);
  const graph = indexTree(
    people('root', 'isolated', ...children),
    children.map((id) => edge('root', id)),
  );
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.ok(
    [...layout.positions.values()].every(
      (node) => node.x + node.width <= layout.width,
    ),
  );
});

test('an 89-person root generation wraps into navigable rows', () => {
  const graph = indexTree(
    people(...Array.from({ length: 89 }, (_, index) => String(index))),
    [],
  );
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.equal(layout.positions.size, 89);
  assert.ok(layout.width < 2000);
  assert.ok(layout.height > 1000);
  assert.ok(
    [...layout.positions.values()].every((person) => person.x < layout.width),
  );
});

test('gutter routing avoids cards when a parent link spans several rows', () => {
  const graph = indexTree(people('A', 'B', 'C', 'D', 'E'), [
    edge('A', 'B'),
    edge('B', 'C'),
    edge('C', 'D'),
    edge('A', 'D'),
    partner('A', 'E'),
  ]);
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  for (const { path, connection } of layout.lines) {
    const points = [...path.matchAll(/[ML](-?\d+),(-?\d+)/g)].map((match) => [
      Number(match[1]),
      Number(match[2]),
    ]);
    const endpoints =
      connection.category === 'parent'
        ? [connection.parent, connection.child]
        : [connection.a, connection.b];
    for (let index = 1; index < points.length; index++) {
      const [x1, y1] = points[index - 1];
      const [x2, y2] = points[index];
      for (const node of layout.positions.values()) {
        if (endpoints.includes(node.person.id)) continue;
        assert.equal(
          overlaps(
            {
              x: Math.min(x1, x2),
              y: Math.min(y1, y2),
              width: Math.abs(x1 - x2),
              height: Math.abs(y1 - y2),
            },
            {
              x: node.x + 1,
              y: node.y + 1,
              width: node.width - 2,
              height: node.height - 2,
            },
          ),
          false,
        );
      }
    }
  }
});

test('zoom preserves the world point beneath the pointer and centering is exact', () => {
  const initial = { x: -80, y: 65, scale: 0.8 };
  const anchor = { x: 150, y: 120 };
  const next = zoomAt(initial, 1.25, anchor);
  assert.equal(next.scale, 1);
  assert.equal(
    (anchor.x - next.x) / next.scale,
    (anchor.x - initial.x) / initial.scale,
  );
  assert.equal(
    (anchor.y - next.y) / next.scale,
    (anchor.y - initial.y) / initial.scale,
  );
  assert.deepEqual(
    centerOn(next, { width: 400, height: 300 }, { x: 600, y: 500 }),
    { x: -400, y: -350, scale: 1 },
  );
});

test('legacy cycles and suggested links stay renderable without becoming traversal edges', () => {
  const dangling: Connection = {
    ...edge('A', 'C'),
    provenance: 'ai_suggested',
    verification: 'unverified',
  };
  const graph = indexTree(people('A', 'B', 'C'), [
    edge('A', 'B'),
    edge('B', 'A'),
    dangling,
  ]);
  const layout = layoutTree(
    graph,
    visiblePeople(graph, 'full', undefined, new Set()),
  );
  assert.equal(layout.positions.size, 3);
  assert.equal(layout.lines.length, 3);
  assert.equal(layout.lines.filter((line) => line.uncertain).length, 1);
  assert.deepEqual(
    [...visiblePeople(graph, 'descendants', 'A', new Set())],
    ['A', 'B'],
  );
});

test('places ancestors below descendants, builds organic tree boughs and partner unions', () => {
  const graph = indexTree(people('mother', 'father', 'child'), [
    edge('mother', 'child'),
    edge('father', 'child'),
    partner('mother', 'father'),
  ]);
  const layout = layoutTree(graph, new Set(['mother', 'father', 'child']));
  const ancestor = layout.positions.get('mother')!;
  const child = layout.positions.get('child')!;
  assert.ok(ancestor.y > child.y);
  assert.ok(layout.rows[0][0].person.id === 'child');
  assert.equal(layout.unions.length, 1);
  assert.ok(layout.trunk.boughs.length >= 2);
  assert.ok(layout.canopy.length >= 2);
  const parentLine = layout.lines.find(
    (line) =>
      line.connection.category === 'parent' &&
      line.connection.parent === 'mother',
  )!;
  assert.ok(parentLine.organicPath.includes('C'));
  const points = [
    ...parentLine.path.matchAll(/[ML](-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g),
  ];
  assert.equal(Number(points[0][2]), ancestor.y);
  assert.equal(Number(points.at(-1)![2]), child.y + child.height);
});

test('aligns married-in spouses without recorded parents to their partner generation', () => {
  const graph = indexTree(
    people('grandpa', 'grandma', 'son', 'marriedInWife', 'grandchild'),
    [
      edge('grandpa', 'son'),
      edge('grandma', 'son'),
      partner('grandpa', 'grandma'),
      edge('son', 'grandchild'),
      edge('marriedInWife', 'grandchild'),
      partner('son', 'marriedInWife'),
    ],
  );
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  const son = layout.positions.get('son')!;
  const wife = layout.positions.get('marriedInWife')!;
  const grandpa = layout.positions.get('grandpa')!;
  assert.equal(son.generation, 2);
  assert.equal(wife.generation, 2);
  assert.equal(son.y, wife.y);
  assert.ok(grandpa.y > wife.y);
  assert.equal(layout.unions.length, 2);
});

test('separates sibling lineages into distinct non-crossing major branches with forked limbs', () => {
  const graph = indexTree(
    people(
      'founderA',
      'founderB',
      'leftChild',
      'leftSpouse',
      'centerChild',
      'rightChild',
      'leftGrand1',
      'leftGrand2',
      'centerGrand',
      'rightGrand',
    ),
    [
      partner('founderA', 'founderB'),
      edge('founderA', 'leftChild'),
      edge('founderB', 'leftChild'),
      edge('founderA', 'centerChild'),
      edge('founderB', 'centerChild'),
      edge('founderA', 'rightChild'),
      edge('founderB', 'rightChild'),
      partner('leftChild', 'leftSpouse'),
      edge('leftChild', 'leftGrand1'),
      edge('leftSpouse', 'leftGrand1'),
      edge('leftChild', 'leftGrand2'),
      edge('leftSpouse', 'leftGrand2'),
      edge('centerChild', 'centerGrand'),
      edge('rightChild', 'rightGrand'),
    ],
  );
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.equal(layout.branches.length, 3);
  const byBranch = new Map(layout.branches.map((b) => [b.label, b]));
  const leftBranch = [...byBranch.values()].find((b) =>
    b.memberIds.has('leftGrand1'),
  )!;
  const rightBranch = [...byBranch.values()].find((b) =>
    b.memberIds.has('rightGrand'),
  )!;
  assert.notEqual(leftBranch.id, rightBranch.id);
  const lg1 = layout.positions.get('leftGrand1')!;
  const lg2 = layout.positions.get('leftGrand2')!;
  const cg = layout.positions.get('centerGrand')!;
  const rg = layout.positions.get('rightGrand')!;
  // Subtree horizontal sectors stay disjoint (no branch interleaving)
  const leftMaxX = Math.max(lg1.x, lg2.x);
  const leftMinX = Math.min(lg1.x, lg2.x);
  assert.ok(
    leftMaxX < cg.x || leftMinX > cg.x,
    'left branch grandchildren stay grouped on their own limb',
  );
  // Dome arch puts outer wings slightly lower than the central apex of the same generation
  assert.ok(Math.max(lg1.y, rg.y) >= cg.y);
  // Deduplicated forked wooden limbs avoid double father+mother X-crossing lines
  assert.ok(layout.woodenLimbs.length < layout.lines.length);
  assert.ok(layout.crownTwigs.length > 0);
});

test('includes secondary connected trees in major branches alongside a forked primary tree', () => {
  const graph = indexTree(
    people('root', 'childA', 'childB', 'otherRoot', 'otherChild'),
    [
      edge('root', 'childA'),
      edge('root', 'childB'),
      edge('otherRoot', 'otherChild'),
    ],
  );
  const layout = layoutTree(graph, new Set(graph.byId.keys()));
  assert.equal(layout.branches.length, 3);
  const secondaryBranch = layout.branches.find((b) =>
    b.memberIds.has('otherRoot'),
  );
  assert.ok(secondaryBranch);
  assert.ok(secondaryBranch.memberIds.has('otherChild'));
  assert.equal(
    layout.positions.get('otherChild')?.branchId,
    secondaryBranch.id,
  );
});

test('manual order moves sibling branches with descendants while preserving generations', () => {
  const graph = indexTree(people('root', 'a', 'b', 'aa', 'bb'), [
    edge('root', 'a'),
    edge('root', 'b'),
    edge('a', 'aa'),
    edge('b', 'bb'),
  ]);
  const included = new Set(graph.byId.keys());
  const before = layoutTree(graph, included);
  const group = before.moveGroups.get('a')!;
  const after = layoutTree(graph, included, {
    [group.key]: [...group.ids].reverse(),
  });
  assert.ok(after.positions.get('b')!.x < after.positions.get('a')!.x);
  assert.ok(after.positions.get('bb')!.x < after.positions.get('aa')!.x);
  assert.equal(
    after.positions.get('aa')!.generation,
    before.positions.get('aa')!.generation,
  );
  assert.equal(after.lines.length, before.lines.length);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { photoTransfer } from './model';

test('preserves same-name relatives, uncertain details and source references', () => {
  const data = photoTransfer(
    {
      people: [
        { id: 1, name: 'Димитър', photos: [1, 2] },
        { id: 2, name: 'Мария', photos: [1] },
        { id: 3, name: 'Димитър', photos: [2] },
      ],
      links: [
        { from: 1, to: 2, type: 'partner', photos: [1] },
        { from: 2, to: 1, type: 'partner', photos: [2] },
        { from: 1, to: 3, type: 'parent', photos: [2] },
      ],
      notices: [],
    },
    [{ name: 'chart.png' }, { name: 'closeup.png' }],
    'batch',
  );
  assert.deepEqual(
    data.people.map(({ ref, name, status }) => [ref, name, status]),
    [
      ['@P1@', 'Димитър', 'unknown'],
      ['@P2@', 'Мария', 'unknown'],
      ['@P3@', 'Димитър', 'unknown'],
    ],
  );
  assert.equal(data.people[0].birth.date, null);
  assert.deepEqual(
    data.parents.map(({ parent, child, kind }) => [parent, child, kind]),
    [['@P1@', '@P3@', 'other']],
  );
  assert.equal(data.partners.length, 1);
  assert.equal(data.partners[0].kind, 'other');
  assert.equal(data.sources.length, 1);
  assert.deepEqual(data.partners[0].citations, [
    { source: '@S1@', page: '1, 2', notes: '' },
  ]);
});

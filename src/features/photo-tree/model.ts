import { emptyDate, type Transfer } from '../gedcom/model';

export type PhotoDraft = {
  people: { id: number; name: string; photos: number[] }[];
  links: {
    from: number;
    to: number;
    type: 'parent' | 'partner';
    photos: number[];
  }[];
  notices: string[];
};

export const photoPersonRef = (id: number) => `@P${id}@`;

export function photoTransfer(
  draft: PhotoDraft,
  files: { name: string }[],
  batch: string,
): Transfer {
  const source = {
    ref: '@S1@',
    title: `Family tree drawing · ${batch} · ${files.map(({ name }, i) => `${i + 1}. ${name.slice(0, 42)}`).join(' · ')}`,
    url: '',
    notes: '',
  };
  const citations = (photos: number[]) => [
    {
      source: source.ref,
      page: [...new Set(photos)].sort((a, b) => a - b).join(', '),
      notes: '',
    },
  ];
  const transfer: Transfer = {
    people: draft.people.map((person) => ({
      ref: photoPersonRef(person.id),
      name: person.name,
      given: '',
      surname: '',
      aliases: [],
      status: 'unknown',
      birth: emptyDate,
      death: emptyDate,
      birthPlace: '',
      deathPlace: '',
      notes: '',
      citations: citations(person.photos),
    })),
    parents: [],
    partners: [],
    events: [],
    sources: [source],
  };
  const links = new Map<string, PhotoDraft['links'][number]>();
  for (const link of draft.links) {
    const [from, to] =
      link.type === 'partner' && link.from > link.to
        ? [link.to, link.from]
        : [link.from, link.to];
    const key = `${link.type}:${from}:${to}`;
    links.set(key, {
      ...link,
      from,
      to,
      photos: [...(links.get(key)?.photos ?? []), ...link.photos],
    });
  }
  for (const link of links.values()) {
    const from = photoPersonRef(link.from);
    const to = photoPersonRef(link.to);
    const common = {
      kind: 'other',
      notes: '',
      citations: citations(link.photos),
    };
    if (link.type === 'parent') {
      transfer.parents.push({ parent: from, child: to, ...common });
    } else {
      transfer.partners.push({
        a: from,
        b: to,
        ...common,
        status: 'unknown',
        start: emptyDate,
        end: emptyDate,
      });
    }
  }
  return transfer;
}

import { Link } from 'expo-router';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { LinkPressable } from '@/components/LinkPressable';
import { Type } from '@/components/Type';
import { useTheme } from '@/hooks/useTheme';

import type { TreeIndex } from './treeLayout';

const size = 340;
const center = size / 2;
const innerRadius = 48;
const ringWidth = 48;
const maxGenerations = 4;

function point(radius: number, angle: number) {
  return {
    x: center + radius * Math.cos(angle),
    y: center + radius * Math.sin(angle),
  };
}

function sectorPath(inner: number, outer: number, start: number, end: number) {
  const a = point(outer, start);
  const b = point(outer, end);
  const c = point(inner, end);
  const d = point(inner, start);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y} Z`;
}

export function FanChart({
  tree,
  focus,
  onSelect,
}: {
  tree: TreeIndex;
  focus?: string;
  onSelect: (id: string) => void;
}) {
  const { theme } = useTheme();
  if (!focus) return null;

  const centerPerson = tree.byId.get(focus);
  if (!centerPerson) return null;
  const wedges: {
    id: string;
    generation: number;
    start: number;
    end: number;
  }[] = [];
  let frontier = [{ id: focus, start: -Math.PI / 2, end: Math.PI / 2 }];
  const visited = new Set([focus]);

  for (let generation = 1; generation <= maxGenerations; generation++) {
    const next: typeof frontier = [];
    for (const branch of frontier) {
      const parents = [...(tree.parents.get(branch.id) ?? [])].filter(
        (id) => !visited.has(id),
      );
      parents.forEach((id, index) => {
        const start =
          branch.start +
          ((branch.end - branch.start) * index) / Math.max(1, parents.length);
        const end =
          branch.start +
          ((branch.end - branch.start) * (index + 1)) /
            Math.max(1, parents.length);
        visited.add(id);
        next.push({ id, start, end });
        wedges.push({ id, generation, start, end });
      });
    }
    frontier = next;
    if (!frontier.length) break;
  }

  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Svg
        width="100%"
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        accessibilityLabel="Ancestor fan chart"
      >
        {wedges.map((wedge) => {
          const inner = innerRadius + (wedge.generation - 1) * ringWidth;
          const outer = inner + ringWidth - 3;
          return (
            <Path
              key={wedge.id}
              d={sectorPath(
                inner,
                outer,
                wedge.start + 0.015,
                wedge.end - 0.015,
              )}
              fill={
                wedge.generation % 2
                  ? theme.colors.primary
                  : theme.colors.accent
              }
              fillOpacity={0.16 + wedge.generation * 0.06}
              stroke={theme.colors.surface}
              strokeWidth={2}
            />
          );
        })}
        <Path
          d={`M ${center} ${center - innerRadius + 5} A ${innerRadius - 5} ${innerRadius - 5} 0 1 1 ${center - 0.1} ${center - innerRadius + 5}`}
          fill="none"
          stroke={theme.colors.primary}
          strokeWidth={2}
        />
      </Svg>
      <View
        style={{
          position: 'absolute',
          top: center - 25,
          width: 90,
          alignItems: 'center',
        }}
      >
        <Type variant="label" numberOfLines={2} style={{ textAlign: 'center' }}>
          {centerPerson.name}
        </Type>
      </View>
      <View style={{ alignSelf: 'stretch', gap: 6 }}>
        {wedges.map((wedge) => {
          const person = tree.byId.get(wedge.id);
          if (!person) return null;
          return (
            <Link
              key={wedge.id}
              href={{
                pathname: '/family-tree/[personId]',
                params: { personId: wedge.id },
              }}
              asChild
              onPress={() => onSelect(wedge.id)}
            >
              <LinkPressable
                accessibilityRole="link"
                accessibilityLabel={`Open profile for ${person.name}, generation ${wedge.generation}`}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 8,
                  backgroundColor: theme.colors.subtle,
                }}
              >
                <Type numberOfLines={1} style={{ flex: 1 }}>
                  {person.name}
                </Type>
                <Type tone="muted" variant="detail">
                  Generation {wedge.generation}
                </Type>
              </LinkPressable>
            </Link>
          );
        })}
        {!wedges.length && (
          <Type tone="muted">
            No linked ancestors yet. Add parents to grow this fan chart.
          </Type>
        )}
      </View>
    </View>
  );
}

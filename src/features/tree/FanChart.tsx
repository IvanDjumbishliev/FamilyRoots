import { Link } from 'expo-router';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';

import { Button } from '@/components/Button';
import { LinkPressable } from '@/components/LinkPressable';
import { Type } from '@/components/Type';
import { useTheme } from '@/hooks/useTheme';

import type { TreeIndex } from './treeLayout';

const size = 420;
const center = size / 2;
const innerRadius = 56;
const ringWidth = 42;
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
  const { colors, botanical } = theme;
  if (!focus) return null;

  const centerPerson = tree.byId.get(focus);
  if (!centerPerson) return null;
  const wedges: {
    id: string;
    generation: number;
    start: number;
    end: number;
  }[] = [];
  // Top canopy fan (-195 deg to +15 deg -> centered pointing upward like a tree crown!)
  const startSpan = -Math.PI * 1.06;
  const endSpan = Math.PI * 0.06;
  let frontier = [{ id: focus, start: startSpan, end: endSpan }];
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
    <View style={{ alignItems: 'center', gap: 16 }}>
      <View
        style={{
          width: '100%',
          maxWidth: 440,
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
        }}
      >
        <Svg
          width="100%"
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          accessibilityLabel="Ancestor tree-ring fan chart"
        >
          {/* Decorative concentric oak tree-ring grain */}
          {[1, 2, 3, 4].map((ring) => (
            <Circle
              key={`grain-${ring}`}
              cx={center}
              cy={center + 34}
              r={innerRadius + ring * ringWidth - 2}
              fill="none"
              stroke={botanical.barkLight}
              strokeDasharray="3 6"
              strokeWidth={1}
              opacity={0.25}
            />
          ))}

          {/* Supporting oak trunk base under the heartwood center */}
          <Path
            d={`M ${center - 14} ${center + 72} C ${center - 16} ${center + 108}, ${center - 28} ${center + 134}, ${center - 62} ${center + 152} L ${center + 62} ${center + 152} C ${center + 28} ${center + 134}, ${center + 16} ${center + 108}, ${center + 14} ${center + 72} Z`}
            fill={botanical.barkMid}
            opacity={0.85}
          />
          <Path
            d={`M ${center - 3} ${center + 78} C ${center - 4} ${center + 108}, ${center - 8} ${center + 130}, ${center - 20} ${center + 148} M ${center + 5} ${center + 78} C ${center + 6} ${center + 108}, ${center + 12} ${center + 130}, ${center + 24} ${center + 148}`}
            stroke={botanical.barkLight}
            strokeWidth={1.6}
            fill="none"
            opacity={0.65}
          />

          <G transform="translate(0 34)">
            {wedges.map((wedge) => {
              const inner = innerRadius + (wedge.generation - 1) * ringWidth;
              const outer = inner + ringWidth - 3;
              const midAngle = (wedge.start + wedge.end) / 2;
              const midRadius = (inner + outer) / 2;
              const labelPt = point(midRadius, midAngle);
              const person = tree.byId.get(wedge.id);
              const ringFill =
                wedge.generation === 1
                  ? botanical.barkMid
                  : wedge.generation === 2
                    ? botanical.leafDeep
                    : wedge.generation === 3
                      ? botanical.leafMid
                      : botanical.leafBright;
              const firstToken = person?.name.trim().split(/\s+/)[0] ?? '';
              const shortName =
                firstToken.length > 10
                  ? `${firstToken.slice(0, 9)}…`
                  : firstToken;

              return (
                <G key={wedge.id}>
                  <Path
                    d={sectorPath(
                      inner,
                      outer,
                      wedge.start + 0.016,
                      wedge.end - 0.016,
                    )}
                    fill={ringFill}
                    fillOpacity={0.9}
                    stroke={colors.surface}
                    strokeWidth={2}
                  />
                  {wedge.end - wedge.start > 0.34 && shortName && (
                    <SvgText
                      x={labelPt.x}
                      y={labelPt.y + 3}
                      fill="#FFFFFF"
                      stroke={ringFill}
                      strokeWidth={2.5}
                      fontSize={10}
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {shortName}
                    </SvgText>
                  )}
                </G>
              );
            })}

            {/* Central heartwood locket */}
            <Circle
              cx={center}
              cy={center}
              r={innerRadius - 4}
              fill={colors.surface}
              stroke={botanical.sapGold}
              strokeWidth={3}
            />
            <Circle
              cx={center}
              cy={center}
              r={innerRadius - 10}
              fill="none"
              stroke={botanical.barkLight}
              strokeWidth={1}
              opacity={0.45}
            />
          </G>
        </Svg>

        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: center + 12,
            width: 86,
            alignItems: 'center',
          }}
        >
          <Type
            variant="label"
            numberOfLines={2}
            style={{
              textAlign: 'center',
              fontSize: 12.5,
              lineHeight: 16,
              fontFamily: theme.typography.heading.fontFamily,
            }}
          >
            {centerPerson.name}
          </Type>
        </View>
      </View>

      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        {wedges.map((wedge) => {
          const person = tree.byId.get(wedge.id);
          if (!person) return null;
          return (
            <View
              key={wedge.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <Link
                href={{
                  pathname: '/family-tree/[personId]',
                  params: { personId: wedge.id },
                }}
                asChild
              >
                <LinkPressable
                  accessibilityRole="link"
                  accessibilityLabel={`Open profile for ${person.name}, generation ${wedge.generation}`}
                  style={{ flex: 1, minWidth: 0, gap: 2 }}
                >
                  <Type
                    variant="label"
                    numberOfLines={1}
                    style={{ fontFamily: theme.typography.heading.fontFamily }}
                  >
                    {person.name}
                  </Type>
                  <Type tone="muted" variant="detail">
                    Ring {wedge.generation} · Ancestor
                    {person.lifespan ? ` · ${person.lifespan}` : ''}
                  </Type>
                </LinkPressable>
              </Link>
              <Button
                label="Focus ring"
                variant="secondary"
                compact
                onPress={() => onSelect(wedge.id)}
              />
            </View>
          );
        })}
        {!wedges.length && (
          <Type tone="muted">
            No linked ancestors yet. Link parents to watch concentric tree rings
            form around {centerPerson.name}.
          </Type>
        )}
      </View>
    </View>
  );
}

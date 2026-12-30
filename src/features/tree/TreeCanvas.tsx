import { Link } from 'expo-router';
import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { LinkPressable } from '@/components/LinkPressable';
import { Type } from '@/components/Type';
import { useTheme } from '@/hooks/useTheme';

import { TreeGestureSurface } from './TreeGestureSurface';
import {
  inView,
  overlaps,
  viewBounds,
  type TreeTransform,
  type Viewport,
  type layoutTree,
} from './treeLayout';

export function TreeCanvas({
  layout,
  viewport,
  transform,
  selected,
  collapsed,
  onSelect,
  onChange,
}: {
  layout: ReturnType<typeof layoutTree>;
  viewport: Viewport;
  transform: TreeTransform;
  selected?: string;
  collapsed: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onChange: (transform: TreeTransform) => void;
}) {
  const { theme } = useTheme();
  const bounds = viewBounds(viewport, transform);
  const visible = inView(layout.rows, bounds);
  const actualBounds = viewBounds(viewport, transform, 0);
  const { colors } = theme;
  const scale = transform.scale;

  return (
    <TreeGestureSurface
      {...viewport}
      surfaceColor={colors.subtle}
      transform={transform}
      onChange={onChange}
    >
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        <Svg width={viewport.width} height={viewport.height} aria-hidden>
          <G
            transform={`translate(${transform.x} ${transform.y}) scale(${scale})`}
          >
            {layout.rows.length > 0 && (
              <G opacity={0.8}>
                <Path
                  d={`M ${layout.width / 2 - 25} ${layout.height - 185} C ${layout.width / 2 - 20} ${layout.height - 125}, ${layout.width / 2 - 35} ${layout.height - 65}, ${layout.width / 2 - 85} ${layout.height - 25} M ${layout.width / 2 + 25} ${layout.height - 185} C ${layout.width / 2 + 20} ${layout.height - 125}, ${layout.width / 2 + 35} ${layout.height - 65}, ${layout.width / 2 + 85} ${layout.height - 25}`}
                  fill="none"
                  stroke={colors.inputBorder}
                  strokeWidth={8}
                  strokeLinecap="round"
                />
                <Path
                  d={`M ${layout.width / 2} ${layout.height - 110} C ${layout.width / 2} ${layout.height - 65}, ${layout.width / 2 - 10} ${layout.height - 42}, ${layout.width / 2 - 30} ${layout.height - 20} M ${layout.width / 2} ${layout.height - 75} C ${layout.width / 2 + 8} ${layout.height - 50}, ${layout.width / 2 + 18} ${layout.height - 35}, ${layout.width / 2 + 38} ${layout.height - 20}`}
                  fill="none"
                  stroke={colors.inputBorder}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              </G>
            )}
            {layout.lines
              .filter((line) => overlaps(line.bounds, bounds))
              .map(({ connection, path, uncertain }) => (
                <Path
                  key={`${connection.category}-${connection.id}`}
                  d={path}
                  fill="none"
                  stroke={
                    connection.category === 'partnership'
                      ? colors.accent
                      : colors.primary
                  }
                  strokeWidth={
                    connection.category === 'partnership' ? 2.6 : 2.4
                  }
                  strokeDasharray={
                    uncertain
                      ? '3 5'
                      : connection.category === 'other' ||
                          (connection.category === 'parent' &&
                            connection.kind === 'step')
                        ? '8 4'
                        : undefined
                  }
                  opacity={uncertain ? 0.65 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
          </G>
        </Svg>
      </View>
      {visible.map(({ person, generation, x, y, width, height }) => {
        const active = selected === person.id;
        const fold = collapsed.has(person.id);
        const onScreen = overlaps(actualBounds, { x, y, width, height });
        return (
          <Link
            key={person.id}
            href={{
              pathname: '/family-tree/[personId]',
              params: { personId: person.id },
            }}
            asChild
            onPress={() => onSelect(person.id)}
          >
            <LinkPressable
              accessibilityRole="link"
              accessibilityLabel={`Open profile for ${person.name}, generation ${generation}`}
              accessibilityState={{ selected: active }}
              focusable={onScreen}
              tabIndex={onScreen ? 0 : -1}
              aria-hidden={!onScreen}
              accessibilityElementsHidden={!onScreen}
              importantForAccessibility={
                onScreen ? 'auto' : 'no-hide-descendants'
              }
              style={{
                position: 'absolute',
                left: x * scale + transform.x,
                top: y * scale + transform.y,
                width: width * scale,
                height: height * scale,
                backgroundColor: colors.surface,
                borderRadius: 36 * scale,
                borderWidth: active ? 2 : 1,
                borderColor: active ? colors.primary : colors.inputBorder,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 8 * scale,
                overflow: 'hidden',
              }}
            >
              {scale >= 0.22 && (
                <Type
                  variant="label"
                  numberOfLines={2}
                  style={{
                    fontSize: Math.max(7, 15 * scale),
                    lineHeight: Math.max(9, 19 * scale),
                    textAlign: 'center',
                  }}
                >
                  {person.name}
                </Type>
              )}
              {scale >= 0.45 && (
                <Type
                  tone="muted"
                  numberOfLines={1}
                  style={{
                    fontSize: Math.max(7, 11 * scale),
                    lineHeight: Math.max(9, 15 * scale),
                    textAlign: 'center',
                  }}
                >
                  {fold
                    ? 'Branch collapsed'
                    : (person.subtitle ?? `Generation ${generation}`)}
                </Type>
              )}
            </LinkPressable>
          </Link>
        );
      })}
    </TreeGestureSurface>
  );
}

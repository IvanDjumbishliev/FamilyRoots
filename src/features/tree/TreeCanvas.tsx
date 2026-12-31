import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { LinkPressable } from '@/components/LinkPressable';
import { useReducedMotion } from '@/components/LivingCanopy';
import { Type } from '@/components/Type';
import { endpoints } from '@/features/relationships/relationshipGraph';
import { useTheme } from '@/hooks/useTheme';

import { TreeGestureSurface } from './TreeGestureSurface';
import {
  inView,
  overlaps,
  viewBounds,
  type CanopyCluster,
  type PositionedPerson,
  type Rectangle,
  type TreeTransform,
  type Viewport,
  type layoutTree,
} from './treeLayout';

const SwayingWorldCanopy = memo(function SwayingWorldCanopy({
  canopy,
  visibleNodes,
  bounds,
  trunkX,
  trunkSplitY,
  groundY,
  reduced,
}: {
  canopy: readonly CanopyCluster[];
  visibleNodes: readonly PositionedPerson[];
  bounds: Rectangle;
  trunkX: number;
  trunkSplitY: number;
  groundY: number;
  reduced: boolean;
}) {
  const { theme } = useTheme();
  const { botanical } = theme;
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (reduced) {
      setPhase(0);
      return;
    }
    let tick = 0;
    const timer = setInterval(() => {
      tick = (tick + 1) % 120;
      setPhase((tick / 120) * Math.PI * 2);
    }, 75);
    return () => clearInterval(timer);
  }, [reduced]);

  const swayA = reduced ? 0 : Math.sin(phase) * 5.5;
  const swayB = reduced ? 0 : Math.cos(phase * 0.85 + 0.8) * 6.5;
  const angleA = reduced ? 0 : Math.sin(phase) * 2.6;
  const angleB = reduced ? 0 : -Math.sin(phase + 0.9) * 3.1;

  const visibleCanopy = useMemo(
    () =>
      canopy.filter((cluster) =>
        overlaps(bounds, {
          x: cluster.cx - cluster.rx,
          y: cluster.cy - cluster.ry,
          width: cluster.rx * 2,
          height: cluster.ry * 2,
        }),
      ),
    [bounds, canopy],
  );

  return (
    <>
      {visibleCanopy.map((cluster) => {
        const dx = cluster.swayGroup === 0 ? swayA : swayB;
        const dy = cluster.swayGroup === 0 ? swayB * 0.3 : swayA * 0.3;
        const fill =
          cluster.tone === 'deep'
            ? botanical.leafDeep
            : cluster.tone === 'mid'
              ? botanical.leafMid
              : botanical.leafBright;
        return (
          <G
            key={cluster.id}
            transform={`translate(${dx.toFixed(2)} ${dy.toFixed(2)})`}
          >
            <Ellipse
              cx={cluster.cx}
              cy={cluster.cy}
              rx={cluster.rx}
              ry={cluster.ry}
              fill={fill}
              opacity={0.11}
            />
            <Ellipse
              cx={cluster.cx - cluster.rx * 0.34}
              cy={cluster.cy + 10}
              rx={cluster.rx * 0.68}
              ry={cluster.ry * 0.72}
              fill={botanical.leafBright}
              opacity={0.09}
            />
            <Ellipse
              cx={cluster.cx + cluster.rx * 0.36}
              cy={cluster.cy + 8}
              rx={cluster.rx * 0.64}
              ry={cluster.ry * 0.68}
              fill={botanical.leafMid}
              opacity={0.09}
            />
          </G>
        );
      })}

      {/* Sprouting swaying side-branches emerging from the living trunk */}
      <G
        transform={`translate(${trunkX - 30} ${trunkSplitY + 14}) rotate(${angleA.toFixed(2)})`}
      >
        <Path
          d="M 0 0 C -34 -12, -68 -28, -104 -52"
          stroke={botanical.barkMid}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M -52 -21 C -64 -40, -82 -52, -102 -58"
          stroke={botanical.barkLight}
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M -104 -52 C -122 -50, -132 -62, -124 -75 C -108 -72, -101 -62, -104 -52 Z"
          fill={botanical.leafMid}
        />
        <Path
          d="M -78 -36 C -94 -28, -106 -36, -102 -50 C -88 -50, -79 -44, -78 -36 Z"
          fill={botanical.leafBright}
        />
        <Path
          d="M -102 -58 C -110 -74, -100 -88, -86 -85 C -86 -72, -93 -62, -102 -58 Z"
          fill={botanical.sapGold}
          opacity={0.85}
        />
      </G>

      <G
        transform={`translate(${trunkX + 30} ${trunkSplitY + 12}) rotate(${angleB.toFixed(2)})`}
      >
        <Path
          d="M 0 0 C 36 -14, 72 -30, 108 -54"
          stroke={botanical.barkMid}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 56 -24 C 72 -42, 88 -54, 108 -60"
          stroke={botanical.barkLight}
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 108 -54 C 126 -52, 136 -65, 127 -78 C 112 -74, 104 -64, 108 -54 Z"
          fill={botanical.leafMid}
        />
        <Path
          d="M 80 -38 C 96 -30, 108 -38, 104 -52 C 90 -52, 82 -46, 80 -38 Z"
          fill={botanical.leafBright}
        />
        <Path
          d="M 108 -60 C 116 -76, 106 -90, 92 -86 C 92 -73, 99 -64, 108 -60 Z"
          fill={botanical.sapGold}
          opacity={0.85}
        />
      </G>

      {/* Swaying moss & fern shoots along the roots */}
      <G
        transform={`translate(${trunkX - 96} ${groundY - 6}) rotate(${(angleB * 0.8).toFixed(2)})`}
      >
        <Path
          d="M 0 0 C -10 -16, -6 -30, 4 -38 C 10 -24, 6 -10, 0 0 Z"
          fill={botanical.leafMid}
          opacity={0.75}
        />
        <Path
          d="M 8 2 C 6 -12, 16 -24, 26 -26 C 24 -13, 16 -3, 8 2 Z"
          fill={botanical.leafBright}
          opacity={0.75}
        />
      </G>
      <G
        transform={`translate(${trunkX + 94} ${groundY - 6}) rotate(${(angleA * 0.8).toFixed(2)})`}
      >
        <Path
          d="M 0 0 C 10 -16, 6 -30, -4 -38 C -10 -24, -6 -10, 0 0 Z"
          fill={botanical.leafMid}
          opacity={0.75}
        />
        <Path
          d="M -8 2 C -6 -12, -16 -24, -26 -26 C -24 -13, -16 -3, -8 2 Z"
          fill={botanical.leafBright}
          opacity={0.75}
        />
      </G>

      {/* Delicate swaying leaf sprigs cradling visible family medallions */}
      {visibleNodes.slice(0, 48).map((node, index) => {
        const leftSide = index % 2 === 0;
        const anchorX = leftSide ? node.x + 12 : node.x + node.width - 12;
        const anchorY = node.y + 8;
        const rot = leftSide ? angleA : angleB;
        const dir = leftSide ? -1 : 1;
        return (
          <G
            key={`sprig-${node.person.id}`}
            transform={`translate(${anchorX} ${anchorY}) rotate(${rot.toFixed(2)})`}
          >
            <Path
              d={`M 0 0 C ${dir * 10} -10, ${dir * 22} -14, ${dir * 30} -8 C ${dir * 22} 0, ${dir * 10} 2, 0 0 Z`}
              fill={index % 3 === 0 ? botanical.leafBright : botanical.leafMid}
              opacity={0.82}
            />
            <Path
              d={`M ${dir * 4} -4 C ${dir * 4} -16, ${dir * 13} -24, ${dir * 21} -21 C ${dir * 19} -11, ${dir * 11} -5, ${dir * 4} -4 Z`}
              fill={index % 4 === 0 ? botanical.sapGold : botanical.leafDeep}
              opacity={0.74}
            />
          </G>
        );
      })}
    </>
  );
});

const FrameWindBranches = memo(function FrameWindBranches({
  reduced,
}: {
  reduced: boolean;
}) {
  const { theme } = useTheme();
  const { botanical } = theme;
  const sway = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      sway.setValue(0);
      drift.setValue(0);
      return;
    }
    const useNative = Platform.OS !== 'web';
    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(sway, {
          toValue: -1,
          duration: 4600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 6800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 6800,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: useNative,
        }),
      ]),
    );
    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [drift, reduced, sway]);

  const leftRotate = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-2.5deg', '2.8deg'],
  });
  const rightRotate = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['2.6deg', '-2.4deg'],
  });
  const leafX = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 26],
  });
  const leafY = drift.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });
  const leafRot = drift.interpolate({
    inputRange: [0, 1],
    outputRange: ['-12deg', '16deg'],
  });

  return (
    <View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View
        style={{
          position: 'absolute',
          top: -8,
          left: -14,
          opacity: 0.42,
          transform: [{ rotate: leftRotate }],
        }}
      >
        <Svg width={170} height={110} viewBox="0 0 170 110">
          <Path
            d="M-8 8 C 36 20, 76 38, 124 72"
            stroke={botanical.barkMid}
            strokeWidth={3.8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M58 31 C 74 18, 96 16, 114 25"
            stroke={botanical.barkLight}
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M124 72 C 140 70, 150 80, 143 92 C 130 90, 122 81, 124 72 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M94 52 C 108 44, 121 50, 118 63 C 105 63, 96 58, 94 52 Z"
            fill={botanical.leafBright}
          />
          <Path
            d="M114 25 C 128 19, 139 26, 134 38 C 122 37, 115 31, 114 25 Z"
            fill={botanical.sapGold}
            opacity={0.85}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={{
          position: 'absolute',
          top: -10,
          right: -14,
          opacity: 0.42,
          transform: [{ rotate: rightRotate }],
        }}
      >
        <Svg width={180} height={116} viewBox="0 0 180 116">
          <Path
            d="M188 10 C 142 22, 100 42, 52 78"
            stroke={botanical.barkMid}
            strokeWidth={3.8}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M52 78 C 36 76, 26 86, 33 98 C 46 96, 54 87, 52 78 Z"
            fill={botanical.leafMid}
          />
          <Path
            d="M86 54 C 72 46, 60 52, 63 65 C 76 65, 84 60, 86 54 Z"
            fill={botanical.leafBright}
          />
        </Svg>
      </Animated.View>

      <Animated.View
        style={{
          position: 'absolute',
          top: 68,
          left: 112,
          opacity: 0.45,
          transform: [
            { translateX: leafX },
            { translateY: leafY },
            { rotate: leafRot },
          ],
        }}
      >
        <Svg width={24} height={24} viewBox="0 0 24 24">
          <Path
            d="M4 18 C 5 9, 13 4, 20 6 C 19 14, 12 19, 4 18 Z"
            fill={botanical.sapGold}
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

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
  const reduced = useReducedMotion();
  const bounds = viewBounds(viewport, transform, 120);
  const visible = inView(layout.rows, bounds);
  const actualBounds = viewBounds(viewport, transform, 0);
  const { colors, botanical } = theme;
  const scale = transform.scale;

  const highlightedRelatives = useMemo(() => {
    const related = new Set<string>();
    if (!selected) return related;
    related.add(selected);
    for (const line of layout.lines) {
      const [a, b] = endpoints(line.connection);
      if (a === selected || b === selected) {
        related.add(a);
        related.add(b);
      }
    }
    return related;
  }, [layout.lines, selected]);

  const { x: tx, groundY, splitY, boughs } = layout.trunk;
  const trunkHeight = Math.max(54, groundY - splitY);

  return (
    <TreeGestureSurface
      {...viewport}
      surfaceColor={botanical.canopySky}
      transform={transform}
      onChange={onChange}
    >
      <FrameWindBranches reduced={reduced} />
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
        <Svg width={viewport.width} height={viewport.height} aria-hidden>
          <G
            transform={`translate(${transform.x} ${transform.y}) scale(${scale})`}
          >
            {/* Swaying canopy foliage clouds & living trunk/node leaf shoots */}
            <SwayingWorldCanopy
              canopy={layout.canopy}
              visibleNodes={visible}
              bounds={bounds}
              trunkX={tx}
              trunkSplitY={splitY}
              groundY={groundY}
              reduced={reduced}
            />

            {/* Earthen moss mound & deep spreading oak roots */}
            {layout.rows.length > 0 && (
              <G>
                <Ellipse
                  cx={tx}
                  cy={groundY + 14}
                  rx={245}
                  ry={28}
                  fill={botanical.earthMoss}
                  opacity={0.22}
                />
                <Ellipse
                  cx={tx}
                  cy={groundY + 18}
                  rx={165}
                  ry={16}
                  fill={botanical.earthSoil}
                  opacity={0.28}
                />

                {/* Sculpted filled oak trunk flaring into roots */}
                <Path
                  d={`M ${tx - 26} ${splitY} C ${tx - 28} ${splitY + trunkHeight * 0.45}, ${tx - 44} ${groundY - 22}, ${tx - 128} ${groundY + 10} C ${tx - 82} ${groundY + 8}, ${tx - 48} ${groundY - 2}, ${tx - 32} ${groundY + 14} C ${tx - 18} ${groundY + 4}, ${tx - 8} ${groundY + 6}, ${tx} ${groundY + 18} C ${tx + 10} ${groundY + 6}, ${tx + 20} ${groundY + 4}, ${tx + 34} ${groundY + 14} C ${tx + 50} ${groundY - 2}, ${tx + 84} ${groundY + 8}, ${tx + 130} ${groundY + 10} C ${tx + 44} ${groundY - 22}, ${tx + 28} ${splitY + trunkHeight * 0.45}, ${tx + 26} ${splitY} Z`}
                  fill={botanical.barkMid}
                  stroke={botanical.barkDark}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                />

                {/* Spreading deep root tendrils */}
                <Path
                  d={`M ${tx - 78} ${groundY - 1} C ${tx - 120} ${groundY + 10}, ${tx - 162} ${groundY + 18}, ${tx - 204} ${groundY + 22} M ${tx + 78} ${groundY - 1} C ${tx + 120} ${groundY + 10}, ${tx + 162} ${groundY + 18}, ${tx + 204} ${groundY + 22} M ${tx - 24} ${groundY + 8} C ${tx - 44} ${groundY + 20}, ${tx - 68} ${groundY + 26}, ${tx - 96} ${groundY + 30} M ${tx + 24} ${groundY + 8} C ${tx + 44} ${groundY + 20}, ${tx + 68} ${groundY + 26}, ${tx + 96} ${groundY + 30}`}
                  fill="none"
                  stroke={botanical.barkDark}
                  strokeWidth={4.2}
                  strokeLinecap="round"
                  opacity={0.78}
                />

                {/* Bark grain ridges & heartwood knot */}
                <Path
                  d={`M ${tx - 11} ${splitY + 6} C ${tx - 13} ${splitY + trunkHeight * 0.45}, ${tx - 18} ${groundY - 18}, ${tx - 38} ${groundY + 4} M ${tx + 10} ${splitY + 8} C ${tx + 12} ${splitY + trunkHeight * 0.48}, ${tx + 18} ${groundY - 18}, ${tx + 38} ${groundY + 4} M ${tx} ${splitY + 12} C ${tx - 2} ${splitY + trunkHeight * 0.52}, ${tx + 2} ${groundY - 22}, ${tx} ${groundY + 8}`}
                  fill="none"
                  stroke={botanical.barkLight}
                  strokeWidth={2}
                  strokeLinecap="round"
                  opacity={0.62}
                />
                <Ellipse
                  cx={tx + 4}
                  cy={splitY + trunkHeight * 0.46}
                  rx={5.5}
                  ry={8.5}
                  fill={botanical.barkDark}
                  stroke={botanical.barkLight}
                  strokeWidth={1.2}
                  opacity={0.75}
                />

                {/* Primary structural boughs rising from trunk to founding ancestors */}
                {boughs
                  .filter((bough) => overlaps(bough.bounds, bounds))
                  .map((bough) => (
                    <G key={bough.id}>
                      <Path
                        d={bough.path}
                        fill="none"
                        stroke={botanical.barkMid}
                        strokeWidth={bough.weight}
                        strokeLinecap="round"
                      />
                      <Path
                        d={bough.path}
                        fill="none"
                        stroke={botanical.barkLight}
                        strokeWidth={bough.weight * 0.34}
                        strokeLinecap="round"
                        opacity={0.65}
                      />
                    </G>
                  ))}
              </G>
            )}

            {/* Organic curved wooden family branches & glowing lineage sap */}
            {layout.lines
              .filter((line) => overlaps(line.bounds, bounds))
              .map(({ connection, organicPath, branchWeight, uncertain }) => {
                const [a, b] = endpoints(connection);
                const isDirectLineage =
                  Boolean(selected) && (a === selected || b === selected);
                const isPartner = connection.category === 'partnership';
                const dashed = uncertain
                  ? '4 6'
                  : connection.category === 'other' ||
                      (connection.category === 'parent' &&
                        connection.kind === 'step')
                    ? '9 5'
                    : undefined;

                return (
                  <G key={`${connection.category}-${connection.id}`}>
                    {isDirectLineage && (
                      <Path
                        d={organicPath}
                        fill="none"
                        stroke={botanical.sapGold}
                        strokeWidth={branchWeight + 7}
                        opacity={0.32}
                        strokeLinecap="round"
                      />
                    )}
                    <Path
                      d={organicPath}
                      fill="none"
                      stroke={
                        isPartner
                          ? botanical.sapGold
                          : isDirectLineage
                            ? botanical.barkDark
                            : botanical.barkMid
                      }
                      strokeWidth={branchWeight}
                      strokeDasharray={dashed}
                      opacity={uncertain ? 0.68 : 0.96}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {!dashed && (
                      <Path
                        d={organicPath}
                        fill="none"
                        stroke={
                          isDirectLineage
                            ? botanical.sapGold
                            : isPartner
                              ? colors.surface
                              : botanical.barkLight
                        }
                        strokeWidth={Math.max(1.3, branchWeight * 0.34)}
                        opacity={isDirectLineage ? 0.92 : 0.58}
                        strokeLinecap="round"
                      />
                    )}
                  </G>
                );
              })}

            {/* Hand-drawn style '+' partner union medallions */}
            {layout.unions
              .filter((union) => overlaps(union.bounds, bounds))
              .map((union) => {
                const activeUnion =
                  selected === union.aId || selected === union.bId;
                return (
                  <G key={`union-${union.id}`}>
                    <Circle
                      cx={union.x}
                      cy={union.y}
                      r={activeUnion ? 14 : 11.5}
                      fill={colors.surface}
                      stroke={botanical.sapGold}
                      strokeWidth={activeUnion ? 2.6 : 2}
                      strokeDasharray={union.former ? '3 3' : undefined}
                    />
                    <Path
                      d={`M ${union.x - 4.5} ${union.y} H ${union.x + 4.5} M ${union.x} ${union.y - 4.5} V ${union.y + 4.5}`}
                      stroke={colors.accent}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  </G>
                );
              })}
          </G>
        </Svg>
      </View>

      {/* Oval leaf-cradled botanical medallions for relatives */}
      {visible.map(({ person, generation, x, y, width, height }) => {
        const active = selected === person.id;
        const related = !active && highlightedRelatives.has(person.id);
        const fold = collapsed.has(person.id);
        const onScreen = overlaps(actualBounds, { x, y, width, height });
        const radius = (height * scale) / 2;

        return (
          <LinkPressable
            key={person.id}
            accessibilityRole="button"
            accessibilityLabel={`Select ${person.name}, generation ${generation}`}
            onPress={() => onSelect(person.id)}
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
              backgroundColor: active ? colors.surface : colors.background,
              borderRadius: radius,
              borderWidth: active
                ? Math.max(2, 2.6 * scale)
                : related
                  ? Math.max(1.5, 1.8 * scale)
                  : Math.max(1, 1.4 * scale),
              borderColor: active
                ? botanical.sapGold
                : related
                  ? colors.primary
                  : botanical.barkLight,
              ...(Platform.OS === 'web'
                ? {
                    boxShadow: active
                      ? `0px 0px 0px ${Math.max(2, 4 * scale)}px ${botanical.sapGlow}, 0px 8px 20px rgba(23, 43, 33, 0.18)`
                      : '0px 4px 12px rgba(36, 28, 18, 0.10)',
                  }
                : {}),
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 8 * scale,
              paddingHorizontal: 10 * scale,
              overflow: 'hidden',
            }}
          >
            {scale >= 0.34 && (
              <View
                style={{
                  width: 34 * scale,
                  height: 34 * scale,
                  minWidth: 14,
                  minHeight: 14,
                  borderRadius: 999,
                  borderWidth: Math.max(1, 1.3 * scale),
                  borderColor: active ? botanical.sapGold : colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active ? colors.primary : botanical.leafTint,
                }}
              >
                <Type
                  variant="label"
                  style={{
                    color: active ? colors.onPrimary : colors.primary,
                    fontFamily: theme.typography.heading.fontFamily,
                    fontSize: Math.max(7, 13 * scale),
                  }}
                >
                  {person.name.trim().charAt(0).toLocaleUpperCase()}
                </Type>
              </View>
            )}
            {scale >= 0.22 && (
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  alignItems: scale < 0.34 ? 'center' : 'flex-start',
                }}
              >
                <Type
                  variant="label"
                  numberOfLines={2}
                  style={{
                    fontFamily: theme.typography.heading.fontFamily,
                    fontSize: Math.max(7, 14.5 * scale),
                    lineHeight: Math.max(9, 18 * scale),
                    textAlign: scale < 0.34 ? 'center' : 'left',
                  }}
                >
                  {person.name}
                </Type>
                {scale >= 0.45 && (
                  <Type
                    tone={fold ? 'accent' : 'muted'}
                    numberOfLines={1}
                    style={{
                      fontSize: Math.max(7, 10.8 * scale),
                      lineHeight: Math.max(9, 14 * scale),
                      textAlign: scale < 0.34 ? 'center' : 'left',
                    }}
                  >
                    {fold
                      ? 'Branch folded · tap to select'
                      : person.lifespan ||
                        person.subtitle ||
                        `Gen ${generation}`}
                  </Type>
                )}
              </View>
            )}
          </LinkPressable>
        );
      })}
    </TreeGestureSurface>
  );
}

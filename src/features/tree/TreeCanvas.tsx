import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Path,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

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
  type CrownTwig,
  type Rectangle,
  type TreeTransform,
  type Viewport,
  type layoutTree,
} from './treeLayout';

export const BRANCH_PALETTE = [
  '#1F5C44', // Forest Emerald
  '#B46922', // Amber Heartwood
  '#934535', // Rosewood Bark
  '#4B6D2B', // Olive Moss
  '#285869', // Slate Pine
  '#99741D', // Golden Ochre
] as const;

export function branchAccentColor(
  branchIndex: number | undefined,
): string | undefined {
  if (branchIndex === undefined) return undefined;
  return BRANCH_PALETTE[branchIndex % BRANCH_PALETTE.length];
}

const SwayingWorldCanopy = memo(function SwayingWorldCanopy({
  canopy,
  crownTwigs,
  bounds,
  trunkX,
  trunkSplitY,
  groundY,
  focusedBranchId,
  reduced,
}: {
  canopy: readonly CanopyCluster[];
  crownTwigs: readonly CrownTwig[];
  bounds: Rectangle;
  trunkX: number;
  trunkSplitY: number;
  groundY: number;
  focusedBranchId?: string;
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
    }, 80);
    return () => clearInterval(timer);
  }, [reduced]);

  const swayA = reduced ? 0 : Math.sin(phase) * 4.5;
  const swayB = reduced ? 0 : Math.cos(phase * 0.85 + 0.8) * 5.2;
  const angleA = reduced ? 0 : Math.sin(phase) * 2.2;
  const angleB = reduced ? 0 : -Math.sin(phase + 0.9) * 2.6;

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

  const visibleTwigs = useMemo(
    () => crownTwigs.filter((twig) => overlaps(twig.bounds, bounds)),
    [bounds, crownTwigs],
  );

  return (
    <>
      {/* Soft atmospheric canopy foliage halo behind the oak crown */}
      {visibleCanopy.map((cluster) => {
        const dx = cluster.swayGroup === 0 ? swayA : swayB;
        const dy = cluster.swayGroup === 0 ? swayB * 0.25 : swayA * 0.25;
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
              opacity={0.09}
            />
            <Ellipse
              cx={cluster.cx - cluster.rx * 0.32}
              cy={cluster.cy + 8}
              rx={cluster.rx * 0.65}
              ry={cluster.ry * 0.68}
              fill={botanical.leafBright}
              opacity={0.07}
            />
          </G>
        );
      })}

      {/* Illustrated botanical leafy crown twigs (inspired by 'Семейство Геновски') */}
      {visibleTwigs.map((twig) => {
        const dimmed =
          Boolean(focusedBranchId) &&
          Boolean(twig.branchId) &&
          twig.branchId !== focusedBranchId;
        const dx = twig.swayGroup === 0 ? swayA * 0.55 : swayB * 0.55;
        const dy = twig.swayGroup === 0 ? swayB * 0.2 : swayA * 0.2;
        return (
          <G
            key={twig.id}
            opacity={dimmed ? 0.22 : 0.88}
            transform={`translate(${dx.toFixed(2)} ${dy.toFixed(2)})`}
          >
            <Path
              d={twig.path}
              fill="none"
              stroke={botanical.barkDark}
              strokeWidth={twig.weight}
              strokeLinecap="round"
            />
            {twig.leaves.map((leaf, idx) => {
              const leafFill =
                leaf.tone === 'deep'
                  ? botanical.leafDeep
                  : leaf.tone === 'mid'
                    ? botanical.leafMid
                    : leaf.tone === 'gold'
                      ? botanical.sapGold
                      : botanical.leafBright;
              return (
                <G
                  key={`${twig.id}-lf-${idx}`}
                  transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.angle}) scale(${leaf.scale})`}
                >
                  <Path
                    d="M 0 0 C 7 -6.5, 17 -6.5, 24 0 C 17 6.5, 7 6.5, 0 0 Z"
                    fill={leafFill}
                  />
                  <Path
                    d="M 2 0 L 18 0"
                    stroke={botanical.barkLight}
                    strokeWidth={0.9}
                    opacity={0.55}
                    strokeLinecap="round"
                  />
                </G>
              );
            })}
          </G>
        );
      })}

      {/* Sprouting swaying side-branches emerging from the main oak trunk */}
      <G
        transform={`translate(${trunkX - 32} ${trunkSplitY + 18}) rotate(${angleA.toFixed(2)})`}
      >
        <Path
          d="M 0 0 C -36 -14, -72 -32, -112 -58"
          stroke={botanical.barkMid}
          strokeWidth={5.2}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M -54 -23 C -68 -42, -86 -54, -108 -62"
          stroke={botanical.barkLight}
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M -112 -58 C -130 -56, -140 -68, -132 -81 C -116 -78, -109 -68, -112 -58 Z"
          fill={botanical.leafDeep}
        />
        <Path
          d="M -82 -38 C -98 -30, -110 -38, -106 -52 C -92 -52, -83 -46, -82 -38 Z"
          fill={botanical.leafBright}
        />
        <Path
          d="M -108 -62 C -116 -78, -106 -92, -92 -89 C -92 -76, -99 -66, -108 -62 Z"
          fill={botanical.sapGold}
          opacity={0.85}
        />
      </G>

      <G
        transform={`translate(${trunkX + 32} ${trunkSplitY + 16}) rotate(${angleB.toFixed(2)})`}
      >
        <Path
          d="M 0 0 C 38 -16, 74 -32, 114 -58"
          stroke={botanical.barkMid}
          strokeWidth={5.2}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 58 -25 C 74 -44, 90 -56, 112 -62"
          stroke={botanical.barkLight}
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
        <Path
          d="M 114 -58 C 132 -56, 142 -69, 133 -82 C 118 -78, 110 -68, 114 -58 Z"
          fill={botanical.leafDeep}
        />
        <Path
          d="M 84 -40 C 100 -32, 112 -40, 108 -54 C 94 -54, 86 -48, 84 -40 Z"
          fill={botanical.leafBright}
        />
        <Path
          d="M 112 -62 C 120 -78, 110 -92, 96 -88 C 96 -75, 103 -66, 112 -62 Z"
          fill={botanical.sapGold}
          opacity={0.85}
        />
      </G>

      {/* Swaying grass & moss shoots along the roots (like user's hand-drawn grass!) */}
      {[-130, -92, -52, 54, 96, 134].map((offsetX, i) => (
        <G
          key={`grass-${offsetX}`}
          transform={`translate(${trunkX + offsetX} ${groundY + 2}) rotate(${((i % 2 === 0 ? angleA : angleB) * 0.9).toFixed(2)})`}
        >
          <Path
            d="M 0 0 C -6 -14, -4 -26, 3 -34 C 8 -22, 5 -9, 0 0 Z"
            fill={i % 2 === 0 ? botanical.leafMid : botanical.leafBright}
            opacity={0.72}
          />
          <Path
            d="M 7 2 C 6 -10, 14 -20, 22 -23 C 20 -11, 13 -2, 7 2 Z"
            fill={botanical.leafBright}
            opacity={0.66}
          />
        </G>
      ))}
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

  useEffect(() => {
    if (reduced) {
      sway.setValue(0);
      return;
    }
    const useNative = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          toValue: 1,
          duration: 4400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
        Animated.timing(sway, {
          toValue: -1,
          duration: 4800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: useNative,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, sway]);

  const leftRotate = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-2.2deg', '2.5deg'],
  });
  const rightRotate = sway.interpolate({
    inputRange: [-1, 1],
    outputRange: ['2.4deg', '-2.2deg'],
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
          opacity: 0.36,
          transform: [{ rotate: leftRotate }],
        }}
      >
        <Svg width={165} height={105} viewBox="0 0 170 110">
          <Path
            d="M-8 8 C 36 20, 76 38, 124 72"
            stroke={botanical.barkMid}
            strokeWidth={3.8}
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
        </Svg>
      </Animated.View>

      <Animated.View
        style={{
          position: 'absolute',
          top: -10,
          right: -14,
          opacity: 0.36,
          transform: [{ rotate: rightRotate }],
        }}
      >
        <Svg width={175} height={110} viewBox="0 0 180 116">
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
    </View>
  );
});

export function TreeCanvas({
  layout,
  viewport,
  transform,
  selected,
  focusedBranchId,
  collapsed,
  treeName,
  onSelect,
  onChange,
}: {
  layout: ReturnType<typeof layoutTree>;
  viewport: Viewport;
  transform: TreeTransform;
  selected?: string;
  focusedBranchId?: string;
  collapsed: ReadonlySet<string>;
  treeName?: string;
  onSelect: (id: string) => void;
  onChange: (transform: TreeTransform) => void;
}) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const bounds = viewBounds(viewport, transform, 150);
  const visible = inView(layout.rows, bounds);
  const actualBounds = viewBounds(viewport, transform, 0);
  const { colors, botanical } = theme;
  const scale = transform.scale;

  const selectedPos = selected ? layout.positions.get(selected) : undefined;
  const activeBranchId = focusedBranchId ?? selectedPos?.branchId;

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
  const trunkHeight = Math.max(64, groundY - splitY);
  const cleanTitle = treeName?.trim();
  const scrollX = tx + 175;
  const scrollY = groundY - 76;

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
            {/* Curved Generation Guide Arcs ('Gen 1', 'Gen 2', 'Gen 3'...) */}
            {layout.generationArcs.map((arc) => (
              <G key={`gen-arc-${arc.generation}`} opacity={0.34}>
                <Path
                  d={arc.path}
                  fill="none"
                  stroke={botanical.barkLight}
                  strokeWidth={1.2}
                  strokeDasharray="4 8"
                />
                {scale >= 0.28 && (
                  <SvgText
                    x={arc.labelPoint.x}
                    y={arc.labelPoint.y}
                    fill={colors.muted}
                    fontSize={11}
                    fontWeight="700"
                  >
                    {arc.generation === 1
                      ? 'Gen 1 · Roots'
                      : `Gen ${arc.generation}`}
                  </SvgText>
                )}
              </G>
            ))}

            {/* Swaying canopy clouds & lush botanical leafy crown twigs */}
            <SwayingWorldCanopy
              canopy={layout.canopy}
              crownTwigs={layout.crownTwigs}
              bounds={bounds}
              trunkX={tx}
              trunkSplitY={splitY}
              groundY={groundY}
              focusedBranchId={focusedBranchId}
              reduced={reduced}
            />

            {/* Earthen moss mound, deep roots, sculpted oak trunk & Family Scroll Cartouche */}
            {layout.rows.length > 0 && (
              <G>
                <Ellipse
                  cx={tx}
                  cy={groundY + 14}
                  rx={275}
                  ry={30}
                  fill={botanical.earthMoss}
                  opacity={0.22}
                />
                <Ellipse
                  cx={tx}
                  cy={groundY + 18}
                  rx={185}
                  ry={17}
                  fill={botanical.earthSoil}
                  opacity={0.3}
                />

                {/* Sculpted filled oak trunk flaring into spreading roots */}
                <Path
                  d={`M ${tx - 32} ${splitY} C ${tx - 34} ${splitY + trunkHeight * 0.45}, ${tx - 54} ${groundY - 24}, ${tx - 152} ${groundY + 12} C ${tx - 98} ${groundY + 9}, ${tx - 58} ${groundY - 3}, ${tx - 38} ${groundY + 15} C ${tx - 22} ${groundY + 4}, ${tx - 10} ${groundY + 6}, ${tx} ${groundY + 20} C ${tx + 12} ${groundY + 6}, ${tx + 24} ${groundY + 4}, ${tx + 40} ${groundY + 15} C ${tx + 60} ${groundY - 3}, ${tx + 100} ${groundY + 9}, ${tx + 154} ${groundY + 12} C ${tx + 54} ${groundY - 24}, ${tx + 34} ${splitY + trunkHeight * 0.45}, ${tx + 32} ${splitY} Z`}
                  fill={botanical.barkMid}
                  stroke={botanical.barkDark}
                  strokeWidth={2.4}
                  strokeLinejoin="round"
                />

                {/* Deep root tendrils */}
                <Path
                  d={`M ${tx - 92} ${groundY - 1} C ${tx - 140} ${groundY + 11}, ${tx - 186} ${groundY + 19}, ${tx - 232} ${groundY + 24} M ${tx + 92} ${groundY - 1} C ${tx + 140} ${groundY + 11}, ${tx + 186} ${groundY + 19}, ${tx + 232} ${groundY + 24} M ${tx - 28} ${groundY + 9} C ${tx - 52} ${groundY + 22}, ${tx - 78} ${groundY + 28}, ${tx - 110} ${groundY + 32} M ${tx + 28} ${groundY + 9} C ${tx + 52} ${groundY + 22}, ${tx + 78} ${groundY + 28}, ${tx + 110} ${groundY + 32}`}
                  fill="none"
                  stroke={botanical.barkDark}
                  strokeWidth={4.5}
                  strokeLinecap="round"
                  opacity={0.8}
                />

                {/* Bark grain ridges & heartwood knot */}
                <Path
                  d={`M ${tx - 13} ${splitY + 6} C ${tx - 15} ${splitY + trunkHeight * 0.45}, ${tx - 22} ${groundY - 18}, ${tx - 46} ${groundY + 4} M ${tx + 12} ${splitY + 8} C ${tx + 14} ${splitY + trunkHeight * 0.48}, ${tx + 22} ${groundY - 18}, ${tx + 46} ${groundY + 4} M ${tx} ${splitY + 12} C ${tx - 2} ${splitY + trunkHeight * 0.52}, ${tx + 2} ${groundY - 22}, ${tx} ${groundY + 10}`}
                  fill="none"
                  stroke={botanical.barkLight}
                  strokeWidth={2.1}
                  strokeLinecap="round"
                  opacity={0.64}
                />
                <Ellipse
                  cx={tx + 5}
                  cy={splitY + trunkHeight * 0.48}
                  rx={6}
                  ry={9.5}
                  fill={botanical.barkDark}
                  stroke={botanical.barkLight}
                  strokeWidth={1.3}
                  opacity={0.78}
                />

                {/* Primary cradle boughs supporting the founding couple atop the trunk */}
                {boughs
                  .filter((bough) => overlaps(bough.bounds, bounds))
                  .map((bough) => (
                    <G key={bough.id}>
                      <Path
                        d={bough.path}
                        fill="none"
                        stroke={botanical.barkDark}
                        strokeWidth={bough.weight + 2.4}
                        strokeLinecap="round"
                      />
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
                        strokeWidth={bough.weight * 0.32}
                        strokeLinecap="round"
                        opacity={0.65}
                      />
                    </G>
                  ))}

                {/* Heirloom Parchment Scroll Cartouche beside the trunk (like 'Семейство Геновски') */}
                {Boolean(cleanTitle) && (
                  <G opacity={0.95}>
                    <Rect
                      x={scrollX - 8}
                      y={scrollY - 6}
                      width={12}
                      height={74}
                      rx={6}
                      fill={botanical.barkLight}
                      stroke={botanical.barkDark}
                      strokeWidth={1.6}
                    />
                    <Rect
                      x={scrollX + 244}
                      y={scrollY - 6}
                      width={12}
                      height={74}
                      rx={6}
                      fill={botanical.barkLight}
                      stroke={botanical.barkDark}
                      strokeWidth={1.6}
                    />
                    <Rect
                      x={scrollX}
                      y={scrollY}
                      width={248}
                      height={62}
                      rx={6}
                      fill={colors.surface}
                      stroke={botanical.barkMid}
                      strokeWidth={1.8}
                    />
                    <Path
                      d={`M ${scrollX + 10} ${scrollY + 8} H ${scrollX + 238} M ${scrollX + 10} ${scrollY + 54} H ${scrollX + 238}`}
                      stroke={botanical.sapGold}
                      strokeWidth={1}
                      opacity={0.65}
                    />
                    <SvgText
                      x={scrollX + 124}
                      y={scrollY + 25}
                      fill={colors.accent}
                      fontSize={9.5}
                      fontWeight="700"
                      letterSpacing={1.2}
                      textAnchor="middle"
                    >
                      FAMILY LINEAGE
                    </SvgText>
                    <SvgText
                      x={scrollX + 124}
                      y={scrollY + 44}
                      fill={colors.text}
                      fontSize={13}
                      fontWeight="700"
                      fontFamily="Georgia, serif"
                      textAnchor="middle"
                    >
                      {cleanTitle && cleanTitle.length > 32
                        ? `${cleanTitle.slice(0, 31)}…`
                        : cleanTitle}
                    </SvgText>
                  </G>
                )}
              </G>
            )}

            {/* Deduplicated Forked Wooden Limbs ('Дърво по клони' — zero crossing wires!) */}
            {layout.woodenLimbs
              .filter((limb) => overlaps(limb.bounds, bounds))
              .map((limb) => {
                const isDirectSelected =
                  Boolean(selected) && limb.memberIds.includes(selected!);
                const inFocusedBranch =
                  Boolean(activeBranchId) && limb.branchId === activeBranchId;
                const dimmed =
                  Boolean(focusedBranchId) &&
                  Boolean(limb.branchId) &&
                  limb.branchId !== focusedBranchId;
                const branchTint = branchAccentColor(limb.branchIndex);

                return (
                  <G
                    key={limb.id}
                    opacity={dimmed ? 0.24 : limb.uncertain ? 0.68 : 1}
                  >
                    {(isDirectSelected ||
                      (Boolean(focusedBranchId) && inFocusedBranch)) && (
                      <Path
                        d={limb.path}
                        fill="none"
                        stroke={branchTint ?? botanical.sapGold}
                        strokeWidth={limb.weight + 8}
                        opacity={0.26}
                        strokeLinecap="round"
                      />
                    )}
                    {!limb.dashed && (
                      <Path
                        d={limb.path}
                        fill="none"
                        stroke={botanical.barkDark}
                        strokeWidth={limb.weight + 2.2}
                        strokeLinecap="round"
                      />
                    )}
                    <Path
                      d={limb.path}
                      fill="none"
                      stroke={
                        limb.dashed
                          ? botanical.sapGold
                          : isDirectSelected
                            ? botanical.barkDark
                            : botanical.barkMid
                      }
                      strokeWidth={limb.weight}
                      strokeDasharray={limb.dashed}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {!limb.dashed && (
                      <Path
                        d={limb.path}
                        fill="none"
                        stroke={
                          isDirectSelected
                            ? botanical.sapGold
                            : (branchTint ?? botanical.barkLight)
                        }
                        strokeWidth={Math.max(1.4, limb.weight * 0.3)}
                        opacity={isDirectSelected ? 0.92 : 0.52}
                        strokeLinecap="round"
                      />
                    )}
                  </G>
                );
              })}

            {/* Unified Couple Frames & '+' Partner Union Medallions */}
            {layout.unions
              .filter((union) => overlaps(union.bounds, bounds))
              .map((union) => {
                const activeUnion =
                  selected === union.aId || selected === union.bId;
                const dimmed =
                  Boolean(focusedBranchId) &&
                  Boolean(union.branchId) &&
                  union.branchId !== focusedBranchId;
                const branchColor =
                  branchAccentColor(union.branchIndex) ?? botanical.sapGold;
                return (
                  <G key={`union-${union.id}`} opacity={dimmed ? 0.28 : 1}>
                    {/* Subtle shared couple cradle plaque uniting the pair */}
                    <Rect
                      x={union.coupleBox.x}
                      y={union.coupleBox.y}
                      width={union.coupleBox.width}
                      height={union.coupleBox.height}
                      rx={18}
                      fill={botanical.leafTint}
                      stroke={activeUnion ? botanical.sapGold : branchColor}
                      strokeWidth={activeUnion ? 2 : 1.2}
                      strokeOpacity={activeUnion ? 0.85 : 0.38}
                    />
                    {/* Central bridge & '+' seal between partners */}
                    <Path
                      d={`M ${union.x - 10} ${union.y} H ${union.x + 10}`}
                      stroke={botanical.sapGold}
                      strokeWidth={3}
                    />
                    <Circle
                      cx={union.x}
                      cy={union.y}
                      r={activeUnion ? 12 : 10.5}
                      fill={colors.surface}
                      stroke={botanical.sapGold}
                      strokeWidth={activeUnion ? 2.4 : 1.9}
                      strokeDasharray={union.former ? '3 3' : undefined}
                    />
                    <Path
                      d={`M ${union.x - 4} ${union.y} H ${union.x + 4} M ${union.x} ${union.y - 4} V ${union.y + 4}`}
                      stroke={colors.accent}
                      strokeWidth={1.9}
                      strokeLinecap="round"
                    />
                  </G>
                );
              })}
          </G>
        </Svg>
      </View>

      {/* Parchment Family Plaques arranged by branch ('клон') */}
      {visible.map((node) => {
        const {
          person,
          generation,
          x,
          y,
          width,
          height,
          branchId,
          branchIndex,
        } = node;
        const active = selected === person.id;
        const related = !active && highlightedRelatives.has(person.id);
        const dimmed =
          Boolean(focusedBranchId) &&
          Boolean(branchId) &&
          branchId !== focusedBranchId;
        const fold = collapsed.has(person.id);
        const onScreen = overlaps(actualBounds, { x, y, width, height });
        const branchColor = branchAccentColor(branchIndex) ?? colors.primary;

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
              opacity: dimmed ? 0.34 : 1,
              backgroundColor: active ? colors.surface : colors.background,
              borderRadius: 14 * scale,
              borderWidth: active
                ? Math.max(2, 2.5 * scale)
                : related
                  ? Math.max(1.5, 1.8 * scale)
                  : Math.max(1, 1.3 * scale),
              borderTopWidth: Math.max(2.5, 3.6 * scale),
              borderColor: active
                ? botanical.sapGold
                : related
                  ? branchColor
                  : botanical.barkLight,
              borderTopColor: active ? botanical.sapGold : branchColor,
              ...(Platform.OS === 'web'
                ? {
                    boxShadow: active
                      ? `0px 0px 0px ${Math.max(2, 4 * scale)}px ${botanical.sapGlow}, 0px 8px 20px rgba(23, 43, 33, 0.20)`
                      : '0px 4px 11px rgba(36, 28, 18, 0.11)',
                  }
                : {}),
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 6 * scale,
              paddingHorizontal: 7 * scale,
              overflow: 'hidden',
            }}
          >
            {scale >= 0.42 && (
              <View
                style={{
                  width: 25 * scale,
                  height: 25 * scale,
                  minWidth: 12,
                  minHeight: 12,
                  borderRadius: 999,
                  borderWidth: Math.max(1, 1.1 * scale),
                  borderColor: active ? botanical.sapGold : branchColor,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active ? branchColor : botanical.leafTint,
                }}
              >
                <Type
                  variant="label"
                  style={{
                    color: active ? '#FFFFFF' : branchColor,
                    fontFamily: theme.typography.heading.fontFamily,
                    fontSize: Math.max(7, 11 * scale),
                  }}
                >
                  {person.name.trim().charAt(0).toLocaleUpperCase()}
                </Type>
              </View>
            )}
            {scale >= 0.2 && (
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  alignItems: scale < 0.42 ? 'center' : 'flex-start',
                }}
              >
                <Type
                  variant="label"
                  numberOfLines={scale < 0.35 ? 1 : 2}
                  style={{
                    fontFamily: theme.typography.heading.fontFamily,
                    fontSize:
                      scale < 0.35
                        ? Math.max(6, 22 * scale)
                        : Math.max(7, 13 * scale),
                    lineHeight:
                      scale < 0.35
                        ? Math.max(7.5, 26 * scale)
                        : Math.max(8.5, 15.8 * scale),
                    textAlign: scale < 0.42 ? 'center' : 'left',
                  }}
                >
                  {scale < 0.35
                    ? person.name.trim().split(/\s+/)[0]
                    : person.name}
                </Type>
                {scale >= 0.46 && (
                  <Type
                    tone={fold ? 'accent' : 'muted'}
                    numberOfLines={1}
                    style={{
                      fontSize: Math.max(6.5, 10 * scale),
                      lineHeight: Math.max(8, 13 * scale),
                      textAlign: scale < 0.42 ? 'center' : 'left',
                    }}
                  >
                    {fold
                      ? 'Branch folded'
                      : person.lifespan
                        ? `${person.lifespan} · G${generation}`
                        : person.subtitle || `Gen ${generation}`}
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

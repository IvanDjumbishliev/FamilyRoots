import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Wordmark } from '@/components/Wordmark';
import { useTheme } from '@/hooks/useTheme';

export function NavigationHeader() {
  const { theme } = useTheme();
  const { botanical, colors } = theme;
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          paddingHorizontal: theme.spacing.md,
          paddingVertical: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Wordmark />
        <View pointerEvents="none" aria-hidden style={{ opacity: 0.48 }}>
          <Svg width={78} height={30} viewBox="0 0 78 30">
            <Path
              d="M78 4 C 56 8, 36 14, 10 24"
              stroke={botanical.barkLight}
              strokeWidth={1.8}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M44 12 C 37 5, 40 0, 48 1 C 51 7, 48 11, 44 12 Z"
              fill={botanical.leafBright}
            />
            <Path
              d="M24 19 C 16 16, 14 9, 20 6 C 26 9, 27 15, 24 19 Z"
              fill={botanical.leafMid}
            />
          </Svg>
        </View>
      </View>
    </SafeAreaView>
  );
}

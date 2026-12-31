import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/hooks/useTheme';

export function Wordmark() {
  const { theme } = useTheme();
  const { botanical, colors } = theme;
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.mark,
          {
            backgroundColor: theme.brand.forest,
            borderColor: botanical.sapGold,
          },
        ]}
      >
        <Svg
          width={24}
          height={24}
          viewBox="0 0 24 24"
          accessible={Platform.OS === 'web' ? undefined : false}
          aria-hidden
        >
          <Path
            d="M12 21V11M12 21c-2.5 0-4.5 1-6 1.5M12 21c2.5 0 4.5 1 6 1.5M12 14c-3.5-0.5-6-2.8-6.5-6.5 3.2 0.2 5.4 2 6.5 4.5 1.1-3.2 3.4-5.2 6.5-5.5-0.3 4-2.8 6.8-6.5 7.5"
            stroke={botanical.sapGold}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Circle cx={12} cy={5.5} r={2} fill="#88B494" />
        </Svg>
      </View>
      <View style={styles.textWrap}>
        <Text
          style={[
            styles.name,
            {
              color: colors.text,
              fontFamily: theme.typography.heading.fontFamily,
            },
          ]}
        >
          FamilyRoots{' '}
          <Text style={[styles.badge, { color: colors.accent }]}>AI</Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  mark: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: { justifyContent: 'center' },
  name: { fontSize: 19, lineHeight: 24, fontWeight: '700' },
  badge: { fontSize: 14, fontWeight: '700', letterSpacing: 0.8 },
});

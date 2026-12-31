import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { Type } from '@/components/Type';
import {
  BranchEngraving,
  FamilyIllustration,
  HeirloomEntrance,
  HeirloomHeading,
} from '@/features/foundation/FamilyIllustration';
import { useLayout } from '@/hooks/useLayout';
import { Wordmark } from '@/components/Wordmark';
import { useTheme } from '@/hooks/useTheme';

export function AuthScreen({
  children,
  title,
  description,
}: PropsWithChildren<{ title: string; description?: string }>) {
  const { theme, mode } = useTheme();
  const { tablet } = useLayout();
  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: theme.colors.background }}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Screen>
        <HeirloomEntrance>
          <View
            style={{
              flexDirection: tablet ? 'row' : 'column',
              borderRadius: theme.borders.hero,
              borderColor: theme.colors.border,
              borderWidth: theme.borders.width,
              overflow: 'hidden',
              backgroundColor: theme.colors.subtle,
            }}
          >
            <View
              style={{
                flex: tablet ? 1 : undefined,
                minWidth: 0,
                overflow: 'hidden',
                backgroundColor: theme.brand.forest,
                padding: tablet ? theme.spacing.xl : theme.spacing.lg,
                justifyContent: 'center',
                gap: theme.spacing.sm,
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 0,
                  width: 160,
                  height: 110,
                  opacity: 0.24,
                }}
              >
                <BranchEngraving color={theme.brand.ivory} />
              </View>
              <Type
                variant="display"
                style={{
                  color: theme.brand.ivory,
                  fontSize: tablet
                    ? theme.typography.title.fontSize
                    : theme.typography.heading.fontSize,
                  lineHeight: tablet
                    ? theme.typography.title.lineHeight
                    : theme.typography.heading.lineHeight,
                }}
              >
                Roots, branches, and living memories
              </Type>
              <View
                style={{
                  width: '100%',
                  aspectRatio: 360 / 224,
                  maxWidth: 490,
                  alignSelf: 'center',
                }}
              >
                <FamilyIllustration />
              </View>
            </View>
            <View
              style={{
                flex: tablet ? 1 : undefined,
                minWidth: 0,
                justifyContent: 'center',
                padding: tablet ? theme.spacing.lg : theme.spacing.md,
              }}
            >
              <Card
                style={{
                  padding: tablet ? theme.spacing.lg : theme.spacing.md,
                }}
              >
                <Wordmark />
                <HeirloomHeading title={title} description={description} />
                {children}
              </Card>
            </View>
          </View>
        </HeirloomEntrance>
      </Screen>
    </SafeAreaView>
  );
}

export function AuthStatus({
  title,
  error,
  onRetry,
}: {
  title: string;
  error?: string;
  onRetry?: () => void;
}) {
  return (
    <AuthScreen title="Your account">
      {error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : (
        <LoadingState label={title} />
      )}
    </AuthScreen>
  );
}

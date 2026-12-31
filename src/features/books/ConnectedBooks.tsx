import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { State } from '@/components/State';
import { Type } from '@/components/Type';
import {
  BranchEngraving,
  HeirloomEntrance,
} from '@/features/foundation/FamilyIllustration';
import { usePeopleQuery } from '@/features/people/usePeople';
import { useTheme } from '@/hooks/useTheme';
import type { BookRepository } from '@/services/bookRepository';

const statusLabels = {
  queued: 'Queued',
  working: 'Generating',
  ready: 'Ready to review',
  failed: 'Generation failed',
} as Record<string, string>;

export function ConnectedBooks({ repository }: { repository: BookRepository }) {
  const query = usePeopleQuery(repository.list);
  if (query.error)
    return <ErrorState message={query.error} onRetry={query.reload} />;
  if (!query.data) return <LoadingState label="Loading books…" />;
  if (!query.data.length)
    return (
      <State
        kind="empty"
        title="No book drafts yet"
        message="Create a draft from your family tree or the fictional sample."
      />
    );
  return (
    <HeirloomEntrance>
      <BookShelf>
        {query.data.map((book) => (
          <ChronicleVolume
            key={book.id}
            title={book.title}
            status={statusLabels[book.status] ?? book.status}
            metadata={`Revision ${book.revision} · Updated ${new Date(book.updated_at).toLocaleDateString()}`}
          >
            <ActionLink
              href={{
                pathname: '/my-books/[bookId]',
                params: { bookId: book.id },
              }}
              label={`Open ${book.title}`}
              variant="secondary"
            />
          </ChronicleVolume>
        ))}
      </BookShelf>
    </HeirloomEntrance>
  );
}

export function BookShelf({ children }: PropsWithChildren) {
  const { theme } = useTheme();
  return <View style={{ gap: theme.spacing.md }}>{children}</View>;
}

export function ChronicleVolume({
  title,
  status,
  metadata,
  children,
}: PropsWithChildren<{ title: string; status: string; metadata: string }>) {
  const { theme } = useTheme();
  const { colors, spacing, borders, brand, typography } = theme;
  return (
    <Card
      style={{
        flexDirection: 'row',
        padding: 0,
        gap: 0,
        overflow: 'hidden',
        backgroundColor: colors.subtle,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          alignSelf: 'stretch',
          width: spacing.md,
          backgroundColor: brand.forest,
          borderRightWidth: borders.width,
          borderRightColor: brand.gold,
        }}
      />
      <View
        style={{ flex: 1, minWidth: 0, padding: spacing.lg, gap: spacing.sm }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 160,
            height: 110,
            opacity: 0.18,
          }}
        >
          <BranchEngraving color={colors.accent} />
        </View>
        <Type
          variant="detail"
          tone="accent"
          style={{
            alignSelf: 'flex-start',
            borderColor: colors.accent,
            borderWidth: borders.width,
            borderRadius: borders.control,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
            backgroundColor: colors.surface,
          }}
        >
          {status}
        </Type>
        <Type
          variant="display"
          accessibilityRole="header"
          style={{
            fontSize: typography.title.fontSize,
            lineHeight: typography.title.lineHeight,
          }}
        >
          {title}
        </Type>
        <Type tone="muted">{metadata}</Type>
        {children}
      </View>
    </Card>
  );
}

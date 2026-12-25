import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, rtlText, sizes, spacing, weights } from '../theme';

export interface StateMessageProps {
  readonly title: string;
  readonly body?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly testID?: string;
}

export function StateMessage({ title, body, actionLabel, onAction, testID }: StateMessageProps) {
  return (
    <View style={styles.container} testID={testID}>
      <Text style={styles.title}>{title}</Text>
      {body === undefined ? null : <Text style={styles.body}>{body}</Text>}
      {actionLabel === undefined || onAction === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  title: {
    ...rtlText,
    textAlign: 'center',
    color: colors.ink,
    fontSize: sizes.lg,
    fontWeight: weights.bold,
  },
  body: {
    ...rtlText,
    textAlign: 'center',
    color: colors.inkMuted,
    fontSize: sizes.sm,
  },
  button: {
    marginTop: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
  },
  buttonPressed: {
    backgroundColor: colors.primaryDark,
  },
  buttonText: {
    ...rtlText,
    color: colors.surface,
    fontSize: sizes.base,
    fontWeight: weights.semibold,
  },
});

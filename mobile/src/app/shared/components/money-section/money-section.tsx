import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Card } from '../card/card';

interface Props {
  title?: string;
  hint?: string;
  action?: ReactNode;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Bloque con título dentro de una tarjeta, para el detalle de ventas, órdenes y cortes. */
export function MoneySection({ title, hint, action, style, children }: Props) {
  return (
    <Card style={[styles.card, style]}>
      {title || action ? (
        <View style={styles.head}>
          <View style={styles.titles}>
            {title ? (
              <AppText variant="h3" accessibilityRole="header">
                {title}
              </AppText>
            ) : null}
            {hint ? (
              <AppText variant="small" style={styles.hint}>
                {hint}
              </AppText>
            ) : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    card: { gap: 12 },
    head: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    titles: { flex: 1, gap: 2 },
    hint: { color: colors.muted },
  })
);

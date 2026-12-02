import { ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Card } from '../card/card';
import { Icon } from '../icon/icon';

interface Props {
  title: string;
  /** Lo que se ve con la sección plegada: el paciente elegido, el número de partidas… */
  summary?: string;
  defaultOpen?: boolean;
  /** Cada vez que cambia a un número mayor que cero la sección se abre. */
  openSignal?: number;
  children: ReactNode;
}

/** Sección plegable del punto de venta, para armar la venta en el teléfono por pasos. */
export function SaleSection({
  title,
  summary,
  defaultOpen = false,
  openSignal = 0,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);
  return (
    <Card flush>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={summary ? `${title}. ${summary}` : title}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <View style={styles.titles}>
          <AppText variant="h3" accessibilityRole="header">
            {title}
          </AppText>
          {!open && summary ? (
            <AppText variant="small" numberOfLines={1} style={styles.summary}>
              {summary}
            </AppText>
          ) : null}
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, minHeight: 56 },
    titles: { flex: 1, gap: 2 },
    summary: { color: colors.muted },
    body: { gap: 14, paddingHorizontal: 16, paddingBottom: 16 },
  })
);

import { ReactNode, useEffect, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal as NativeModal,
  Platform,
  Pressable,
  ScrollView,
  useAnimatedValue,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useT } from '../../../core/i18n/use-t';
import { colors, duration, ease, useReduceMotion } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { ToastHost } from '../toast-host/toast-host';
import { styles } from './modal.styles';

interface Props {
  open: boolean;
  title?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Hoja inferior: el velo entra en 200 ms y el panel sube 24 px en 280 ms (sale en 200 ms). */
export function Modal({ open, title, onClose, children }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const scrim = useAnimatedValue(0);
  const panel = useAnimatedValue(0);
  // El modal nativo sigue visible mientras corre la salida.
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (open) setVisible(true);
  }, [open]);

  useEffect(() => {
    if (!visible) return;
    const toValue = open ? 1 : 0;
    if (reduce) {
      scrim.setValue(toValue);
      panel.setValue(toValue);
      if (!open) setVisible(false);
      return;
    }
    Animated.parallel([
      Animated.timing(scrim, {
        toValue,
        duration: open ? duration.scrim : duration.modalOut,
        easing: ease,
        useNativeDriver: true,
      }),
      Animated.timing(panel, {
        toValue,
        duration: open ? duration.modal : duration.modalOut,
        easing: ease,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished && !open) setVisible(false);
    });
  }, [open, visible, reduce, scrim, panel]);

  const translateY = panel.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <NativeModal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.scrim, { opacity: scrim }]} />
        <KeyboardAvoidingView
          style={[styles.overlay, { paddingTop: insets.top + 24 }]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={styles.backdrop}
            accessibilityLabel={t('common.close')}
            onPress={onClose}
          />
          <Animated.View
            style={[
              styles.panel,
              { paddingBottom: insets.bottom + 24 },
              { opacity: panel, transform: [{ translateY }] },
            ]}
            accessibilityViewIsModal
          >
            <View style={styles.grabber} />
            <Pressable
              style={styles.close}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
              onPress={onClose}
            >
              <Icon name="x-mark" size={18} color={colors.text} />
            </Pressable>
            {title ? (
              <AppText style={styles.title} accessibilityRole="header">
                {title}
              </AppText>
            ) : null}
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
      {/* Un modal nativo tapa todo lo demás: los avisos se repiten aquí para que se vean. */}
      <ToastHost />
    </NativeModal>
  );
}

import { useEffect, useState } from 'react';
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { environment } from '../../../../environments/environment';
import { useT } from '../../../core/i18n/use-t';
import { TryOnSetup, tryOnToParams } from '../../../core/utils/try-on';
import { sealUrl } from '../../../core/utils/url-seal';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';

interface Props {
  open: boolean;
  setup: TryOnSetup;
  name: string;
  onClose: () => void;
}

const tryOnUrl = (setup: TryOnSetup, name: string) =>
  environment.webUrl +
  sealUrl(
    `/probador?${Object.entries(tryOnToParams(setup, name))
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
      .join('&')}`
  );

/**
 * El probador virtual es el mismo de la web: la app lo abre en su navegador interno, con
 * permiso de cámara, para que se vea igual que en el portal.
 */
export function TryOnPreview({ open, setup, name, onClose }: Props) {
  const t = useT();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) return;
    if (Platform.OS !== 'android') {
      setAllowed(true);
      return;
    }
    let current = true;
    setAllowed(null);
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)
      .then((result) => {
        if (current) setAllowed(result === PermissionsAndroid.RESULTS.GRANTED);
      })
      .catch(() => {
        if (current) setAllowed(false);
      });
    return () => {
      current = false;
    };
  }, [open]);

  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.header}>
          <AppText variant="h3" style={styles.title} numberOfLines={1}>
            {t('portal.tryOn.title')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('portal.tryOn.close')}
            hitSlop={8}
            onPress={onClose}
            style={styles.close}
          >
            <Icon name="x-mark" size={22} color={colors.white} />
          </Pressable>
        </View>
        {allowed === false ? (
          <View style={styles.message} accessibilityRole="alert">
            <AppText style={styles.messageText}>{t('core.photo.permission')}</AppText>
          </View>
        ) : allowed ? (
          <WebView
            source={{ uri: tryOnUrl(setup, name) }}
            javaScriptEnabled
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            style={styles.web}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.black },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    title: { flex: 1, color: colors.white },
    close: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: 'rgba(255, 255, 255, 0.16)',
    },
    web: { flex: 1, backgroundColor: colors.black },
    message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    messageText: { color: colors.white, textAlign: 'center' },
  })
);

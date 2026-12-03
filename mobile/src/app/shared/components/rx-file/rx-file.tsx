import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useT } from '../../../core/i18n/use-t';
import { StoredFileRef } from '../../../core/models/money';
import { moneyApi } from '../../../core/services/money-api';
import { base64ByteLength } from '../../../core/utils/base64';
import { openPdf, pickPdf } from '../../../core/utils/documents';
import { pickImage } from '../../../core/utils/images';
import { formatFileSize, rxFileProblem } from '../../../core/utils/sales';
import { moneyErrorMessage } from '../../../core/utils/money-errors';
import { colors, gutter, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';

interface Props {
  file: StoredFileRef | null;
  onChange: (file: StoredFileRef | null) => void;
  readOnly?: boolean;
  required?: boolean;
}

type Source = 'camera' | 'library' | 'pdf';

/** Receta firmada: sube la foto o el PDF al API, lo muestra y permite cambiarlo o quitarlo. */
export function RxFile({ file, onChange, readOnly = false, required = false }: Props) {
  const t = useT();
  const [uploading, setUploading] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState('');
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const viewerGeneration = useRef(0);
  const isImage = file?.mime.startsWith('image/') ?? false;

  useEffect(
    () => () => {
      viewerGeneration.current++;
    },
    []
  );

  const upload = async (source: Source) => {
    setError('');
    setChoosing(false);
    try {
      const pdf = source === 'pdf';
      const base64 = pdf ? await pickPdf() : await pickImage(source, 2000);
      if (!base64) return;
      const size = base64ByteLength(base64);
      const problem = rxFileProblem({ type: pdf ? 'application/pdf' : 'image/jpeg', size });
      if (problem) {
        setError(t(`sales.rxFile.errors.${problem}`));
        return;
      }
      setUploading(true);
      onChange(await moneyApi.uploadFile(`receta-${Date.now()}.${pdf ? 'pdf' : 'jpg'}`, base64));
    } catch (reason) {
      setError(
        reason instanceof Error && !('status' in reason)
          ? reason.message
          : moneyErrorMessage(reason)
      );
    } finally {
      setUploading(false);
    }
  };

  const openViewer = async () => {
    if (!file) return;
    setError('');
    setViewerError('');
    setViewerUri(null);
    // El PDF lo muestra el visor del sistema, que no se puede abrir encima de un modal.
    if (isImage) setViewerOpen(true);
    const generation = ++viewerGeneration.current;
    setViewerLoading(true);
    try {
      const content = await moneyApi.fileContent(file.id);
      if (generation !== viewerGeneration.current) return;
      if (isImage) setViewerUri(`data:${content.mime || file.mime};base64,${content.base64}`);
      else await openPdf(file.name, content.base64);
    } catch {
      if (generation !== viewerGeneration.current) return;
      if (isImage) setViewerError(t('sales.rxFile.viewError'));
      else setError(t('sales.rxFile.viewError'));
    } finally {
      if (generation === viewerGeneration.current) setViewerLoading(false);
    }
  };

  const closeViewer = () => {
    viewerGeneration.current++;
    setViewerOpen(false);
    setViewerUri(null);
  };

  const sources = (
    <View style={styles.actions}>
      <Button
        size="sm"
        variant="secondary"
        icon="paper-clip"
        label={t('sales.rxFile.choose')}
        onPress={() => upload('library')}
      />
      <Button
        size="sm"
        variant="secondary"
        icon="camera"
        label={t('sales.rxFile.photo')}
        onPress={() => upload('camera')}
      />
      <Button
        size="sm"
        variant="secondary"
        icon="document-text"
        label={t('sales.rxFile.pdf')}
        onPress={() => upload('pdf')}
      />
    </View>
  );

  const body = file ? (
    <View style={styles.box}>
      <View style={styles.fileRow}>
        <View style={styles.iconBox}>
          <Icon name={isImage ? 'photo' : 'document-text'} size={20} color={colors.brandText} />
        </View>
        <View style={styles.text}>
          <AppText weight="semibold" numberOfLines={1}>
            {file.name}
          </AppText>
          <AppText variant="small" style={styles.muted}>
            {formatFileSize(file.size)}
          </AppText>
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          size="sm"
          variant="secondary"
          icon="eye"
          label={viewerLoading && !isImage ? t('sales.rxFile.loading') : t('sales.rxFile.view')}
          disabled={viewerLoading}
          onPress={openViewer}
        />
        {!readOnly ? (
          <>
            <Button
              size="sm"
              variant="ghost"
              disabled={uploading}
              label={uploading ? t('sales.rxFile.uploading') : t('sales.rxFile.change')}
              onPress={() => setChoosing((value) => !value)}
            />
            {!required ? (
              <Button
                size="sm"
                variant="ghost"
                label={t('sales.rxFile.remove')}
                onPress={() => {
                  setError('');
                  onChange(null);
                }}
              />
            ) : null}
          </>
        ) : null}
      </View>
      {!readOnly && choosing ? sources : null}
    </View>
  ) : readOnly ? (
    <AppText style={styles.muted}>{t('sales.rxFile.none')}</AppText>
  ) : (
    <View style={[styles.box, styles.dashed]}>
      {uploading ? (
        <View style={styles.uploading} accessibilityRole="progressbar">
          <ActivityIndicator color={colors.brandText} />
          <AppText weight="semibold">{t('sales.rxFile.uploading')}</AppText>
        </View>
      ) : (
        <>
          <AppText variant="small" style={styles.muted}>
            {t('sales.rxFile.accepted')}
          </AppText>
          {sources}
        </>
      )}
    </View>
  );

  return (
    <View style={styles.root}>
      {body}
      <ErrorNote message={error} />
      <Modal visible={viewerOpen} animationType="fade" onRequestClose={closeViewer}>
        <SafeAreaView style={styles.viewer}>
          <View style={styles.viewerHeader}>
            <View style={styles.text}>
              <AppText variant="h3" accessibilityRole="header">
                {t('sales.rxFile.viewerTitle')}
              </AppText>
              <AppText variant="small" style={styles.muted} numberOfLines={1}>
                {file?.name ?? ''}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
              onPress={closeViewer}
              style={styles.close}
            >
              <Icon name="x-mark" size={20} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.viewerBody}>
            {viewerLoading ? (
              <View style={styles.uploading} accessibilityRole="progressbar">
                <ActivityIndicator color={colors.brandText} />
                <AppText>{t('sales.rxFile.loading')}</AppText>
              </View>
            ) : viewerError ? (
              <ErrorNote message={viewerError} />
            ) : viewerUri ? (
              <Image
                source={{ uri: viewerUri }}
                resizeMode="contain"
                style={styles.image}
                accessibilityLabel={t('sales.rxFile.viewerTitle')}
              />
            ) : null}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { gap: 8 },
    box: {
      gap: 10,
      padding: 12,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    dashed: { borderStyle: 'dashed', borderWidth: 2, borderColor: colors.borderStrong },
    fileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    text: { flex: 1, gap: 2 },
    muted: { color: colors.muted },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    uploading: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: 12,
    },
    viewer: { flex: 1, backgroundColor: colors.bg },
    viewerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: gutter,
      paddingVertical: 12,
    },
    close: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    viewerBody: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: gutter },
    image: { width: '100%', height: '100%' },
  })
);

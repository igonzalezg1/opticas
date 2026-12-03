import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useT } from '../../../core/i18n/use-t';
import {
  TRY_ON_VIEWS,
  TryOnImage,
  TryOnPhotoIssue,
  TryOnView,
} from '../../../core/models/catalog';
import { api } from '../../../core/services/api';
import { mediaUrl } from '../../../core/services/api-client';
import { apiErrorBody, apiErrorCode, apiErrorMessage } from '../../../core/utils/format';
import { pickImage } from '../../../core/utils/images';
import {
  DEFAULT_FRAME_WIDTH_MM,
  DEFAULT_TEMPLE_MM,
  estimatedFrameWidthMm,
  MAX_FRAME_WIDTH_MM,
  MIN_FRAME_WIDTH_MM,
  parseFrameSize,
  parseFrameWidth,
  tryOnIssuesOf,
  TryOnSetup,
} from '../../../core/utils/try-on';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';
import { TextField } from '../text-field/text-field';
import { TryOnPreview } from './try-on-preview';

interface Props {
  productName: string;
  /** Calibre del producto, para estimar el ancho si no se captura. */
  size: string;
  editable: boolean;
  front: TryOnImage | null;
  side: TryOnImage | null;
  /** Ancho del frente tal como se escribe; se valida con `parseFrameWidth`. */
  frameWidth: string;
  onFront: (image: TryOnImage | null) => void;
  onSide: (image: TryOnImage | null) => void;
  onFrameWidth: (value: string) => void;
}

const GUIDE_LINES = [0, 1, 2];

/**
 * Las dos fotos del probador virtual de un producto: cada una se manda al API en cuanto se
 * elige, y este la acepta (regresa el recorte sin fondo) o explica por qué no sirve.
 */
export function TryOnPhotos({
  productName,
  size,
  editable,
  front,
  side,
  frameWidth,
  onFront,
  onSide,
  onFrameWidth,
}: Props) {
  const t = useT();
  const [busy, setBusy] = useState<TryOnView | null>(null);
  const [rejected, setRejected] = useState<{ view: TryOnView; issues: TryOnPhotoIssue[] } | null>(
    null
  );
  const [guideOpen, setGuideOpen] = useState(!front);
  const [trying, setTrying] = useState(false);

  const images = { front, side };
  const setters = { front: onFront, side: onSide };
  const estimated = estimatedFrameWidthMm(size);
  const widthInvalid = parseFrameWidth(frameWidth) === undefined;

  const preview = useMemo<TryOnSetup | null>(() => {
    if (!front) return null;
    return {
      frontId: front.id,
      sideId: side?.id ?? null,
      hingeY: side?.hingeY ?? 0.5,
      frameWidthMm: parseFrameWidth(frameWidth) ?? estimated ?? DEFAULT_FRAME_WIDTH_MM,
      templeLengthMm: parseFrameSize(size)?.temple ?? DEFAULT_TEMPLE_MM,
      approximate: false,
    };
  }, [front, side, frameWidth, estimated, size]);

  const upload = async (view: TryOnView, source: 'camera' | 'library') => {
    if (busy) return;
    setRejected(null);
    try {
      const data = await pickImage(source, 2000);
      if (!data) return;
      setBusy(view);
      setters[view](await api.uploadTryOnImage(data, view));
    } catch (reason) {
      const issues =
        apiErrorCode(reason) === 'TRY_ON_PHOTO_REJECTED' ? tryOnIssuesOf(apiErrorBody(reason)) : [];
      setRejected({
        view,
        issues: issues.length
          ? issues
          : [
              {
                code: 'ERROR',
                message:
                  reason instanceof Error && !('status' in reason)
                    ? reason.message
                    : apiErrorMessage(reason),
              },
            ],
      });
    } finally {
      setBusy(null);
    }
  };

  const widthHint = widthInvalid
    ? t('inventory.tryOn.frameWidthError', { min: MIN_FRAME_WIDTH_MM, max: MAX_FRAME_WIDTH_MM })
    : frameWidth.trim()
    ? t('inventory.tryOn.frameWidthHint')
    : `${t('inventory.tryOn.frameWidthHint')} ${
        estimated
          ? t('inventory.tryOn.frameWidthEstimated', { width: estimated })
          : t('inventory.tryOn.frameWidthDefault', { width: DEFAULT_FRAME_WIDTH_MM })
      }`;

  return (
    <View style={styles.root}>
      <View style={styles.heading}>
        <AppText variant="h3" style={styles.title}>
          {t('inventory.tryOn.title')}
        </AppText>
        <Badge
          label={t(front ? 'inventory.tryOn.ready' : 'inventory.tryOn.missing')}
          tone={front ? 'success' : 'neutral'}
        />
      </View>
      <AppText variant="small" style={styles.muted}>
        {t('inventory.tryOn.lead')}
      </AppText>

      {TRY_ON_VIEWS.map((view) => {
        const image = images[view];
        const uri = mediaUrl(image?.url);
        return (
          <View key={view} style={styles.slot}>
            <View style={styles.stage}>
              {uri && image ? (
                <Image
                  source={{ uri }}
                  resizeMode="contain"
                  style={[styles.cutout, { aspectRatio: image.width / image.height }]}
                  accessibilityLabel={t(`inventory.tryOn.cutoutAlt.${view}`, {
                    name: productName,
                  })}
                />
              ) : (
                <Svg
                  width="70%"
                  height={60}
                  viewBox="0 0 160 60"
                  fill="none"
                  stroke={colors.subtle}
                  strokeWidth={3}
                  strokeLinecap="round"
                >
                  {view === 'front' ? (
                    <>
                      <Rect x={10} y={12} width={58} height={36} rx={14} />
                      <Rect x={92} y={12} width={58} height={36} rx={14} />
                      <Path d="M68 24q12-8 24 0M10 22H3M150 22h7" />
                    </>
                  ) : (
                    <>
                      <Rect x={8} y={10} width={8} height={40} rx={3} />
                      <Path d="M16 18h104q20 0 32 28" />
                    </>
                  )}
                </Svg>
              )}
              {busy === view ? (
                <View style={styles.checking} accessibilityRole="progressbar">
                  <ActivityIndicator color={colors.brand} />
                  <AppText style={styles.checkingText}>{t('inventory.tryOn.checking')}</AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.slotBody}>
              <View style={styles.slotHeading}>
                <View style={styles.slotName}>
                  <AppText style={styles.strong}>{t(`inventory.tryOn.views.${view}`)}</AppText>
                  <AppText variant="small" style={styles.muted}>
                    {t(view === 'front' ? 'inventory.tryOn.required' : 'inventory.tryOn.optional')}
                  </AppText>
                </View>
                {editable && image ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('inventory.tryOn.remove')}
                    hitSlop={6}
                    onPress={() => {
                      setters[view](null);
                      setRejected(null);
                    }}
                    style={styles.remove}
                  >
                    <Icon name="trash" size={16} color={colors.dangerText} />
                  </Pressable>
                ) : null}
              </View>
              {editable ? (
                <View style={styles.actions}>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="camera"
                    label={t('sales.rxFile.photo')}
                    disabled={busy !== null}
                    onPress={() => upload(view, 'camera')}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    icon="photo"
                    label={t(image ? 'inventory.tryOn.replace' : 'inventory.tryOn.upload')}
                    disabled={busy !== null}
                    onPress={() => upload(view, 'library')}
                  />
                </View>
              ) : null}
              {rejected?.view === view ? (
                <View style={styles.rejected} accessibilityRole="alert">
                  <AppText style={styles.rejectedTitle}>
                    {t('inventory.tryOn.rejectedTitle')}
                  </AppText>
                  {rejected.issues.map((issue) => (
                    <AppText key={issue.code} variant="small" style={styles.rejectedText}>
                      {`• ${issue.message}`}
                    </AppText>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        );
      })}

      <View style={styles.guide}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: guideOpen }}
          onPress={() => setGuideOpen((value) => !value)}
          style={styles.guideToggle}
        >
          <AppText style={styles.strong}>{t('inventory.tryOn.guideTitle')}</AppText>
          <Icon name={guideOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
        </Pressable>
        {guideOpen ? (
          <View style={styles.guideBody}>
            {([...TRY_ON_VIEWS, 'both'] as const).map((group) => (
              <View key={group} style={styles.guideGroup}>
                {group !== 'both' ? (
                  <AppText style={styles.strong}>{t(`inventory.tryOn.views.${group}`)}</AppText>
                ) : null}
                {GUIDE_LINES.map((line) => (
                  <AppText key={line} variant="small" style={styles.muted}>
                    {`• ${t(`inventory.tryOn.guide.${group}.${line}`)}`}
                  </AppText>
                ))}
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View>
        <TextField
          label={t('inventory.tryOn.frameWidth')}
          keyboardType="number-pad"
          maxLength={3}
          editable={editable}
          placeholder={String(estimated ?? DEFAULT_FRAME_WIDTH_MM)}
          value={frameWidth}
          invalid={widthInvalid}
          onChangeText={onFrameWidth}
        />
        <AppText variant="small" style={widthInvalid ? styles.widthError : styles.muted}>
          {widthHint}
        </AppText>
      </View>

      {preview ? (
        <>
          <Button
            variant="secondary"
            icon="face-smile"
            label={t('inventory.tryOn.preview')}
            onPress={() => setTrying(true)}
          />
          <AppText variant="small" style={styles.muted}>
            {t('inventory.tryOn.previewHint')}
          </AppText>
          <TryOnPreview
            open={trying}
            setup={preview}
            name={productName}
            onClose={() => setTrying(false)}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { gap: 12 },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    title: { flex: 1 },
    muted: { color: colors.muted },
    strong: { fontWeight: '600' },
    slot: {
      overflow: 'hidden',
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stage: {
      height: 150,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
      backgroundColor: colors.sunken,
    },
    cutout: { width: '100%', maxHeight: '100%' },
    checking: {
      ...StyleSheet.absoluteFill,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.card,
      opacity: 0.92,
    },
    checkingText: { fontWeight: '600' },
    slotBody: { gap: 10, padding: 12 },
    slotHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    slotName: { flex: 1 },
    remove: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    rejected: {
      gap: 4,
      padding: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.dangerLine,
      backgroundColor: colors.dangerSoft,
    },
    rejectedTitle: { fontWeight: '600', color: colors.dangerText },
    rejectedText: { color: colors.dangerText },
    guide: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    guideToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      padding: 12,
    },
    guideBody: { gap: 12, paddingHorizontal: 12, paddingBottom: 12 },
    guideGroup: { gap: 4 },
    widthError: { color: colors.dangerText },
  })
);

import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { ProductImage } from '../../../core/models/catalog';
import { api } from '../../../core/services/api';
import { mediaUrl } from '../../../core/services/api-client';
import { moveItem } from '../../../core/utils/catalog';
import { apiErrorMessage } from '../../../core/utils/format';
import { pickImage } from '../../../core/utils/images';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Badge } from '../badge/badge';
import { Button } from '../button/button';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';

const MAX_PHOTOS = 10;

interface Props {
  images: ProductImage[];
  productName: string;
  editable: boolean;
  onChange: (images: ProductImage[]) => void;
}

/** Fotos del producto: la primera es la portada; se agregan, reordenan y quitan. */
export function ProductPhotos({ images, productName, editable, onChange }: Props) {
  const t = useT();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const add = async () => {
    if (uploading) return;
    setUploading(true);
    setError('');
    try {
      const data = await pickImage('library');
      if (data) {
        const stored = await api.uploadImage(data);
        onChange([...images, { id: stored.id, url: stored.url }]);
      }
    } catch (reason) {
      setError(apiErrorMessage(reason));
    } finally {
      setUploading(false);
    }
  };

  const move = (index: number, delta: number) => onChange(moveItem(images, index, index + delta));
  const remove = (index: number) => onChange(images.filter((_, position) => position !== index));

  return (
    <View style={styles.root}>
      <AppText variant="small" style={styles.hint}>
        {t('inventory.form.photosHint')}
      </AppText>
      {images.length ? (
        <View style={styles.grid}>
          {images.map((photo, index) => {
            const uri = mediaUrl(photo.url);
            return (
              <View key={photo.id} style={styles.item}>
                <View style={styles.frame}>
                  {uri ? (
                    <Image
                      source={{ uri }}
                      style={styles.image}
                      accessibilityLabel={t('inventory.form.photoAlt', {
                        number: index + 1,
                        name: productName,
                      })}
                    />
                  ) : (
                    <Icon name="photo" size={28} color={colors.subtle} />
                  )}
                  {index === 0 ? (
                    <Badge label={t('inventory.form.cover')} tone="dark" style={styles.cover} />
                  ) : null}
                </View>
                {editable ? (
                  <View style={styles.tools}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('inventory.form.moveLeft')}
                      disabled={index === 0}
                      hitSlop={6}
                      onPress={() => move(index, -1)}
                      style={[styles.tool, index === 0 && styles.toolOff]}
                    >
                      <Icon name="chevron-left" size={16} color={colors.text} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('inventory.form.removePhoto')}
                      hitSlop={6}
                      onPress={() => remove(index)}
                      style={styles.tool}
                    >
                      <Icon name="trash" size={16} color={colors.dangerText} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('inventory.form.moveRight')}
                      disabled={index === images.length - 1}
                      hitSlop={6}
                      onPress={() => move(index, 1)}
                      style={[styles.tool, index === images.length - 1 && styles.toolOff]}
                    >
                      <Icon name="chevron-right" size={16} color={colors.text} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <ErrorNote message={error} />
      {editable && images.length < MAX_PHOTOS ? (
        <Button
          variant="secondary"
          icon="photo"
          label={t(uploading ? 'inventory.form.uploading' : 'inventory.form.addPhotos')}
          disabled={uploading}
          onPress={add}
        />
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    root: { gap: 12 },
    hint: { color: colors.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    item: { width: '30%', flexGrow: 1, gap: 6 },
    frame: {
      aspectRatio: 1,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    image: { width: '100%', height: '100%' },
    cover: { position: 'absolute', top: 6, left: 6 },
    tools: { flexDirection: 'row', justifyContent: 'space-between' },
    tool: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    toolOff: { opacity: 0.35 },
  })
);

import { useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useT } from '../../../core/i18n/use-t';
import { apiErrorMessage } from '../../../core/utils/format';
import { colors, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { ErrorNote } from '../error-note/error-note';
import { TextField } from '../text-field/text-field';

interface Props {
  warning: string;
  request: (password: string) => Promise<unknown>;
  onDeleted: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Eliminar la cuenta propia: explica qué pasa, pide la contraseña y avisa al terminar. */
export function DeleteAccount({ warning, request, onDeleted, style }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setOpen(false);
    setPassword('');
    setError('');
  };

  const confirm = () => {
    if (!password || deleting) return;
    setDeleting(true);
    setError('');
    request(password)
      .then(onDeleted)
      .catch((reason: unknown) => {
        setError(apiErrorMessage(reason));
        setDeleting(false);
      });
  };

  return (
    <Card style={style}>
      <AppText weight="semibold">{t('account.delete.title')}</AppText>
      <AppText variant="small" style={styles.muted}>
        {warning}
      </AppText>
      {open ? (
        <View style={styles.form}>
          <TextField
            label={t('account.delete.password')}
            icon="lock-closed"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
          />
          <ErrorNote message={error} />
          <Button
            variant="danger"
            label={deleting ? t('account.delete.deleting') : t('account.delete.confirm')}
            disabled={!password || deleting}
            onPress={confirm}
          />
          <Button
            variant="ghost"
            label={t('account.delete.cancel')}
            disabled={deleting}
            onPress={close}
          />
        </View>
      ) : (
        <Button
          style={styles.open}
          variant="ghost"
          label={t('account.delete.open')}
          onPress={() => setOpen(true)}
        />
      )}
    </Card>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    muted: { marginTop: 2, color: colors.muted },
    form: { marginTop: 16, gap: 12 },
    open: { marginTop: 12 },
  })
);

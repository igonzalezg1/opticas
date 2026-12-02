import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { useT } from '../../../core/i18n/use-t';
import { colors, radius, themed } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Button } from '../button/button';
import { TextField } from '../text-field/text-field';

/**
 * Formulario de tarjeta de Conekta. Corre en un WebView con su propio iframe: los datos de la
 * tarjeta nunca pasan por la app ni por nuestro servidor (requisito PCI); solo recibimos un token
 * de un solo uso. El botón de pagar es el del propio formulario.
 */
function page(publicKey: string): string {
  const config = JSON.stringify({
    config: { targetIFrame: '#conekta-card', publicKey, locale: 'es' },
    options: {
      backgroundMode: 'lightMode',
      colorPrimary: colors.brand,
      colorText: colors.text,
      colorLabel: colors.muted,
      inputType: 'minimalMode',
    },
  });
  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html, body { margin: 0; padding: 0; background: #ffffff; }
  #conekta-card { width: 100%; height: 34rem; }
</style>
</head><body>
<div id="conekta-card"></div>
<script>
  function send(type, value) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, value: value }));
  }
  var script = document.createElement('script');
  script.src = 'https://pay.conekta.com/v1.0/js/conekta-checkout.min.js';
  script.onerror = function () { send('error'); };
  script.onload = function () {
    var setup = ${config};
    setup.callbacks = {
      onCreateTokenSucceeded: function (token) { send('token', token.id); },
      onCreateTokenError: function () { /* el formulario indica qué dato está mal */ },
      onGetInfoSuccess: function () { send('ready'); }
    };
    try { window.ConektaCheckoutComponents.Card(setup); } catch (e) { send('error'); }
  };
  document.head.appendChild(script);
</script>
</body></html>`;
}

interface Props {
  /** Llave pública de Conekta; no hace falta con `simulated`. */
  publicKey?: string | null;
  /** Sin pasarela contratada: un formulario de prueba que no cobra nada. */
  simulated?: boolean;
  /** Token de un solo uso de la tarjeta capturada. */
  onToken: (tokenId: string) => void;
}

/** La tarjeta `4000 0000 0000 0002` simula un rechazo del banco. */
function SimulatedCard({ onToken }: { onToken: (tokenId: string) => void }) {
  const t = useT();
  const [number, setNumber] = useState('4242 4242 4242 4242');

  const submit = () => {
    const digits = number.replace(/\D/g, '');
    onToken(digits.endsWith('0002') ? 'tok_test_declined' : `tok_test_${digits.slice(-4)}`);
  };

  return (
    <View style={styles.simulated}>
      <View style={styles.note}>
        <AppText style={styles.noteText}>{t('shared.conektaCard.simulated.note')}</AppText>
      </View>
      <View>
        <TextField
          label={t('shared.conektaCard.simulated.number')}
          keyboardType="number-pad"
          autoComplete="off"
          maxLength={19}
          value={number}
          onChangeText={setNumber}
        />
        <AppText variant="small" style={styles.hint}>
          {t('shared.conektaCard.simulated.hint')}
        </AppText>
      </View>
      <Button variant="dark" label={t('shared.conektaCard.simulated.pay')} onPress={submit} />
    </View>
  );
}

export function ConektaCard({ publicKey, simulated = false, onToken }: Props) {
  if (simulated) return <SimulatedCard onToken={onToken} />;
  return <ConektaForm publicKey={publicKey ?? ''} onToken={onToken} />;
}

function ConektaForm({ publicKey, onToken }: { publicKey: string; onToken: (id: string) => void }) {
  const t = useT();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const html = useMemo(() => page(publicKey), [publicKey]);

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as { type: string; value?: string };
      if (message.type === 'ready') setState('ready');
      else if (message.type === 'error') setState('error');
      else if (message.type === 'token' && message.value) onToken(message.value);
    } catch {
      /* mensajes ajenos al formulario */
    }
  };

  if (state === 'error') {
    return (
      <View style={styles.error}>
        <AppText style={styles.errorText}>{t('shared.conektaCard.loadError')}</AppText>
      </View>
    );
  }

  return (
    <View style={styles.frame}>
      <WebView
        source={{ html, baseUrl: 'https://nitido.app' }}
        originWhitelist={['*']}
        onMessage={onMessage}
        onError={() => setState('error')}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        keyboardDisplayRequiresUserAction={false}
        style={styles.web}
      />
      {state === 'loading' ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="small" style={styles.muted}>
            {t('shared.conektaCard.loading')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    frame: {
      height: 560,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.white,
    },
    web: { flex: 1, backgroundColor: colors.white },
    loading: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: colors.white,
    },
    muted: { color: colors.muted },
    simulated: { gap: 16 },
    note: { padding: 12, borderRadius: radius.md, backgroundColor: colors.infoSoft },
    noteText: { color: colors.infoText },
    hint: { marginTop: 6, color: colors.muted },
    error: { padding: 16, borderRadius: radius.md, backgroundColor: colors.dangerSoft },
    errorText: { color: colors.dangerText },
  })
);

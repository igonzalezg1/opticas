import { useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useT } from '../../../core/i18n/use-t';
import { Signature } from '../../../core/models/clinic';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { colors, radius, themed } from '../../theme';

interface Props {
  value: Signature | null;
  onChange: (signature: Signature | null) => void;
  /** Avisa al formulario para que su scroll no se mueva mientras se firma. */
  onDrawingChange?: (drawing: boolean) => void;
  invalid?: boolean;
}

const HEIGHT = 180;
// El recuadro es papel: blanco con tinta oscura también en el tema oscuro.
const INK = '#15102B';
const PAPER = '#FFFFFF';
const RULE = '#E6E3F0';
const round = (n: number) => Math.round(n * 10) / 10;

/** Recuadro para firmar con el dedo. Guarda los trazos como un path SVG, ligero y nítido. */
export function SignaturePad({ value, onChange, onDrawingChange, invalid }: Props) {
  const t = useT();
  const [width, setWidth] = useState(0);
  // Trazo en curso: se dibuja en vivo y al soltar se suma a la firma.
  const [live, setLive] = useState('');
  const state = useRef({ live: '', value, width, onChange, onDrawingChange });
  state.current.value = value;
  state.current.width = width;
  state.current.onChange = onChange;
  state.current.onDrawingChange = onDrawingChange;

  const finish = () => {
    const { live: stroke, value: current } = state.current;
    state.current.onDrawingChange?.(false);
    state.current.live = '';
    setLive('');
    // Un toque sin arrastrar no cuenta como trazo.
    if (!stroke.includes('L')) return;
    state.current.onChange({
      path: current ? `${current.path} ${stroke}` : stroke,
      width: Math.round(state.current.width),
      height: HEIGHT,
    });
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        const { locationX, locationY } = event.nativeEvent;
        state.current.onDrawingChange?.(true);
        state.current.live = `M${round(locationX)} ${round(locationY)}`;
        setLive(state.current.live);
      },
      onPanResponderMove: (event) => {
        const { locationX, locationY } = event.nativeEvent;
        const x = Math.min(Math.max(locationX, 0), state.current.width);
        const y = Math.min(Math.max(locationY, 0), HEIGHT);
        state.current.live += ` L${round(x)} ${round(y)}`;
        setLive(state.current.live);
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    })
  ).current;

  const empty = !value && !live;

  return (
    <View
      style={[styles.pad, invalid && empty && styles.invalid]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessibilityLabel={t('patients.form.signaturePad.label')}
      accessibilityHint={t('patients.form.signaturePad.hint')}
    >
      <View style={StyleSheet.absoluteFill} {...responder.panHandlers}>
        <Svg width="100%" height={HEIGHT} pointerEvents="none">
          {value ? (
            <Path
              d={value.path}
              stroke={INK}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
          {live ? (
            <Path
              d={live}
              stroke={INK}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
        </Svg>
      </View>

      {empty ? (
        <View style={styles.placeholder} pointerEvents="none">
          <AppText style={styles.muted}>{t('patients.form.signaturePad.placeholder')}</AppText>
        </View>
      ) : null}
      <View style={styles.line} pointerEvents="none" />

      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('patients.form.signaturePad.clearLabel')}
          hitSlop={8}
          onPress={() => onChange(null)}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Icon name="x-mark" size={14} color={INK} />
          <AppText variant="small" weight="semibold" style={styles.ink}>
            {t('patients.form.signaturePad.clear')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    pad: {
      height: HEIGHT,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: PAPER,
      overflow: 'hidden',
    },
    invalid: { borderColor: colors.danger },
    placeholder: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
    muted: { color: '#8F89A8' },
    line: {
      position: 'absolute',
      left: 24,
      right: 24,
      bottom: 40,
      height: 1,
      backgroundColor: RULE,
    },
    clear: {
      position: 'absolute',
      top: 10,
      right: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: RULE,
      backgroundColor: PAPER,
    },
    ink: { color: INK },
    pressed: { opacity: 0.6 },
  })
);

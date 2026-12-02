import { useState } from 'react';
import { GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { colors, fonts, themed } from '../../theme';
import { AppText } from '../app-text/app-text';

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  /** Línea punteada: segunda forma de distinguirla además del color. */
  dashed?: boolean;
  values: (number | null)[];
}

interface Props {
  series: LineSeries[];
  /** Etiqueta de cada punto del eje X ("S1", "S2"…). */
  labels: string[];
  min?: number;
  max: number;
  /** Marcas del eje Y. */
  ticks: number[];
  height?: number;
  /** Línea de referencia horizontal, p. ej. la meta. */
  reference?: { value: number; label: string };
  selected: number | null;
  onSelect: (index: number) => void;
  accessibilityLabel: string;
}

const PAD = { top: 12, right: 12, bottom: 24, left: 26 };

/** Ruta de una serie; los huecos (null) cortan la línea. */
function pathOf(points: ([number, number] | null)[]): string {
  let d = '';
  let pen = false;
  for (const point of points) {
    if (!point) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${point[0].toFixed(1)},${point[1].toFixed(1)}`;
    pen = true;
  }
  return d;
}

/**
 * Gráfica de líneas con un solo eje: líneas de 2 px, puntos de 8 px, cuadrícula tenue y una
 * guía vertical en el punto que se toca.
 */
export function LineChart({
  series,
  labels,
  min = 0,
  max,
  ticks,
  height = 200,
  reference,
  selected,
  onSelect,
  accessibilityLabel,
}: Props) {
  const [width, setWidth] = useState(0);
  const count = labels.length;
  const innerW = Math.max(1, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const x = (index: number) =>
    PAD.left + (count <= 1 ? innerW / 2 : (index / (count - 1)) * innerW);
  const y = (value: number) => PAD.top + innerH - ((value - min) / (max - min || 1)) * innerH;
  // Con muchas sesiones solo se rotulan algunas.
  const every = Math.max(1, Math.ceil(count / 8));

  const pick = (event: GestureResponderEvent) => {
    if (!count) return;
    const at = event.nativeEvent.locationX - PAD.left;
    const index = count <= 1 ? 0 : Math.round((at / innerW) * (count - 1));
    onSelect(Math.min(count - 1, Math.max(0, index)));
  };

  return (
    <View>
      {series.length > 1 ? (
        <View style={styles.legend}>
          {series.map((item) => (
            <View key={item.key} style={styles.legendItem}>
              <Svg width={18} height={8}>
                <Line
                  x1={1}
                  y1={4}
                  x2={17}
                  y2={4}
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray={item.dashed ? '4 3' : undefined}
                  strokeLinecap="round"
                />
              </Svg>
              <AppText variant="small" style={styles.legendText}>
                {item.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      <Pressable
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={pick}
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const current = selected ?? count - 1;
          const next = event.nativeEvent.actionName === 'increment' ? current + 1 : current - 1;
          onSelect(Math.min(count - 1, Math.max(0, next)));
        }}
        style={{ height }}
      >
        {width ? (
          <Svg width={width} height={height}>
            {ticks.map((tick) => (
              <Line
                key={tick}
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke={colors.border}
                strokeWidth={1}
              />
            ))}
            {ticks.map((tick) => (
              <SvgText
                key={`t${tick}`}
                x={PAD.left - 6}
                y={y(tick) + 4}
                fontSize={10}
                fontFamily={fonts.medium}
                fill={colors.subtle}
                textAnchor="end"
              >
                {tick}
              </SvgText>
            ))}
            {reference ? (
              <>
                <Line
                  x1={PAD.left}
                  x2={width - PAD.right}
                  y1={y(reference.value)}
                  y2={y(reference.value)}
                  stroke={colors.success}
                  strokeWidth={1.5}
                  strokeDasharray="2 4"
                />
                <SvgText
                  x={width - PAD.right}
                  y={y(reference.value) - 5}
                  fontSize={10}
                  fontFamily={fonts.semibold}
                  fill={colors.successText}
                  textAnchor="end"
                >
                  {reference.label}
                </SvgText>
              </>
            ) : null}
            {labels.map((label, index) =>
              index % every === 0 || index === count - 1 ? (
                <SvgText
                  key={`x${index}`}
                  x={x(index)}
                  y={height - 6}
                  fontSize={10}
                  fontFamily={fonts.medium}
                  fill={index === selected ? colors.text : colors.subtle}
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              ) : null
            )}
            {selected !== null && selected < count ? (
              <Line
                x1={x(selected)}
                x2={x(selected)}
                y1={PAD.top}
                y2={PAD.top + innerH}
                stroke={colors.borderStrong}
                strokeWidth={1}
              />
            ) : null}
            {series.map((item) => (
              <Path
                key={item.key}
                d={pathOf(item.values.map((v, i) => (v === null ? null : [x(i), y(v)])))}
                stroke={item.color}
                strokeWidth={2}
                strokeDasharray={item.dashed ? '5 4' : undefined}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
              />
            ))}
            {series.map((item) =>
              item.values.map((value, index) =>
                value === null || (count > 14 && index !== selected) ? null : (
                  <Circle
                    key={`${item.key}${index}`}
                    cx={x(index)}
                    cy={y(value)}
                    r={index === selected ? 5.5 : 4}
                    fill={item.dashed ? colors.card : item.color}
                    stroke={index === selected ? colors.card : item.color}
                    strokeWidth={2}
                  />
                )
              )
            )}
            {selected !== null
              ? series.map((item) => {
                  const value = item.values[selected];
                  return value === null || value === undefined ? null : (
                    <Circle
                      key={`ring${item.key}`}
                      cx={x(selected)}
                      cy={y(value)}
                      r={5.5}
                      fill={item.color}
                      stroke={colors.card}
                      strokeWidth={2}
                    />
                  );
                })
              : null}
          </Svg>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 6 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendText: { color: colors.muted },
  })
);

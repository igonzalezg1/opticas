import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Rect, Text as SvgText } from 'react-native-svg';
import { colors, fonts, themed } from '../../theme';

export interface StackPart {
  key: string;
  color: string;
}

interface Props {
  parts: StackPart[];
  /** Una columna por elemento: su etiqueta y cuánto aporta cada parte. */
  columns: { label: string; values: Record<string, number> }[];
  height?: number;
  accessibilityLabel: string;
}

const LABEL_H = 18;

/** Columnas apiladas con 2 px de separación entre partes y extremo redondeado. */
export function StackedBars({ parts, columns, height = 120, accessibilityLabel }: Props) {
  const [width, setWidth] = useState(0);
  const max = Math.max(
    1,
    ...columns.map((c) => parts.reduce((sum, p) => sum + (c.values[p.key] ?? 0), 0))
  );
  const slot = columns.length ? width / columns.length : 0;
  const bar = Math.min(22, slot * 0.6);
  const innerH = height - LABEL_H;
  const every = Math.max(1, Math.ceil(columns.length / 10));
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={accessibilityLabel}
      style={[styles.box, { height }]}
    >
      {width ? (
        <Svg width={width} height={height}>
          {columns.map((column, index) => {
            let top = innerH;
            const cx = slot * index + slot / 2;
            return (
              <G key={`${column.label}${index}`}>
                {parts.map((part) => {
                  const value = column.values[part.key] ?? 0;
                  if (!value) return null;
                  const h = (value / max) * (innerH - 4);
                  top -= h;
                  return (
                    <Rect
                      key={part.key}
                      x={cx - bar / 2}
                      y={top}
                      width={bar}
                      height={Math.max(1, h - 2)}
                      rx={3}
                      fill={part.color}
                    />
                  );
                })}
                {index % every === 0 || index === columns.length - 1 ? (
                  <SvgText
                    x={cx}
                    y={height - 4}
                    fontSize={10}
                    fontFamily={fonts.medium}
                    fill={colors.subtle}
                    textAnchor="middle"
                  >
                    {column.label}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({ box: { width: '100%' } }));

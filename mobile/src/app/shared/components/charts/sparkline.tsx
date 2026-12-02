import Svg, { Circle, Polyline } from 'react-native-svg';
import { colors } from '../../theme';

interface Props {
  values: number[];
  width?: number;
  height?: number;
  max?: number;
  color?: string;
}

/** Tendencia mínima para listas: sin ejes, con el último punto marcado. */
export function Sparkline({
  values,
  width = 64,
  height = 24,
  max = 10,
  color = colors.accent,
}: Props) {
  if (values.length < 2) return null;
  const pad = 3;
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => pad + (1 - v / max) * (height - pad * 2);
  const last = values.length - 1;
  return (
    <Svg
      width={width}
      height={height}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Polyline
        points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={x(last)} cy={y(values[last])} r={3} fill={color} />
    </Svg>
  );
}

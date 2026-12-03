import { Image, ImageStyle, StyleProp } from 'react-native';

const ART = {
  'mascota-3d': { source: require('../../../../assets/img/mascota-3d.webp'), ratio: 498 / 540 },
  lentes: { source: require('../../../../assets/img/lentes.webp'), ratio: 540 / 337 },
  optica: { source: require('../../../../assets/img/optica.webp'), ratio: 600 / 461 },
  apartado: { source: require('../../../../assets/img/apartado.webp'), ratio: 405 / 540 },
};

export type ArtName = keyof typeof ART;

interface Props {
  name: ArtName;
  width: number;
  style?: StyleProp<ImageStyle>;
}

/** Ilustración decorativa de marca (`src/assets/img`); los lectores de pantalla la ignoran. */
export function Art({ name, width, style }: Props) {
  const { source, ratio } = ART[name];
  return (
    <Image
      source={source}
      style={[{ width, height: width / ratio }, style]}
      resizeMode="contain"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

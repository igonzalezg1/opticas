import { StyleProp, View, ViewStyle } from 'react-native';
import { colors } from '../../theme';
import { AppText } from '../app-text/app-text';
import { Icon } from '../icon/icon';
import { styles } from './error-note.styles';

interface Props {
  message: string;
  style?: StyleProp<ViewStyle>;
}

export function ErrorNote({ message, style }: Props) {
  if (!message) return null;
  return (
    <View style={[styles.box, style]} accessibilityRole="alert">
      <Icon name="exclamation-circle" size={20} color={colors.dangerText} />
      <AppText style={styles.text}>{message}</AppText>
    </View>
  );
}

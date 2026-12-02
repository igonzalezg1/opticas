import { Platform } from 'react-native';
import { environment } from '../../../environments/environment';

export const API_URL =
  Platform.OS === 'android' && environment.androidApiUrl
    ? environment.androidApiUrl
    : environment.apiUrl;

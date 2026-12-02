import { useRoute } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../core/services/navigation';
import { ExamForm } from './exam-form';

/** Captura del examen de un paciente. */
export function NewExamPage() {
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'NewExam'>['route']>();
  return <ExamForm mode="new" patientId={route.params.patientId} />;
}

/** Edición de un examen ya guardado. */
export function EditExamPage() {
  const route = useRoute<NativeStackScreenProps<RootStackParamList, 'EditExam'>['route']>();
  return <ExamForm mode="edit" examId={route.params.id} />;
}

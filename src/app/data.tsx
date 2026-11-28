import { Alert, ScrollView, StyleSheet } from 'react-native';
import { Text } from '../components/Text';
import { Button, Card } from '../components/ui';
import { confirmImport, describeData } from '../components/data/confirmImport';
import { exportCsvFile, exportDataFile, exportReadableReport, readBackupFile } from '../services/backup';
import { useStore } from '../store/AppStore';
import { colors, gap } from '../theme';

export default function DataScreen() {
  const { data, update } = useStore();

  const exportFile = async () => {
    try {
      await exportDataFile(data);
    } catch {
      Alert.alert('Не удалось создать файл', 'Попробуй ещё раз.');
    }
  };

  const exportCsv = async () => { try { await exportCsvFile(data); } catch { Alert.alert('Не удалось создать CSV', 'Попробуй ещё раз.'); } };
  const exportReport = async () => { try { await exportReadableReport(data); } catch { Alert.alert('Не удалось создать отчёт', 'Попробуй ещё раз.'); } };

  const importFile = async () => {
    try {
      const text = await readBackupFile();
      if (text) confirmImport(text, data, update);
    } catch {
      Alert.alert('Не удалось открыть файл', 'Выбери JSON-файл экспорта TOCHKA.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card style={styles.card}>
        <Text style={styles.title}>Экспорт данных</Text>
        <Text style={styles.muted}>{describeData(data)}</Text>
        <Text style={styles.muted}>Полная копия .tochka: профиль, тренировки, подходы, RIR, рекорды, питание, сон, активности, настройки и фотографии блюд. Файл можно восстановить в TOCHKA на другом устройстве.</Text>
        <Button title="Скачать полную копию (.tochka)" onPress={exportFile} />
        <Button title="Экспорт тренировок (.csv)" variant="secondary" onPress={exportCsv} />
        <Button title="Читаемый отчёт (.html)" variant="secondary" onPress={exportReport} />
      </Card>
      <Card style={styles.card}>
        <Text style={styles.title}>Импорт данных</Text>
        <Text style={styles.muted}>Выбери файл .tochka или старый JSON-экспорт TOCHKA. Перед импортом приложение проверит целостность файла. Можно добавить историю к текущим данным или заменить их копией. По умолчанию история добавится к текущим данным — новые тренировки, вес и замеры не удалятся.</Text>
        <Button title="Выбрать файл для импорта" variant="secondary" onPress={importFile} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap },
  card: { gap: 12 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 14, lineHeight: 20, color: colors.muted },
});

import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useTheme } from '@/theme/theme';
import { Field } from '@/components/ui';
import { fromWallClockISO, toWallClockISO } from '@/lib/format';

/**
 * Date and time of a transaction, with each platform's own picker: iOS shows
 * compact native pickers inline; Android opens its date then time dialogs; the
 * web (demo builds only) takes typed text.
 */
export function DateTimeField({ value, onChange }: { value: Date; onChange: (date: Date) => void }) {
  const { colors, scheme } = useTheme();

  if (Platform.OS === 'ios') {
    return (
      <View style={styles.row}>
        <Text style={[styles.label, { color: colors.ink2 }]}>Date</Text>
        <DateTimePicker value={value} mode="datetime" display="compact" themeVariant={scheme} accentColor={colors.money} onChange={(_, date) => date && onChange(date)} />
      </View>
    );
  }

  if (Platform.OS === 'android') {
    const pick = () => DateTimePickerAndroid.open({
      value,
      mode: 'date',
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        DateTimePickerAndroid.open({
          value: date,
          mode: 'time',
          onChange: (timeEvent, time) => { if (timeEvent.type === 'set' && time) onChange(time); },
        });
      },
    });
    return (
      <View style={styles.row}>
        <Text style={[styles.label, { color: colors.ink2 }]}>Date</Text>
        <Pressable accessibilityRole="button" onPress={pick} style={[styles.pill, { backgroundColor: colors.soft }]}>
          <Text style={{ color: colors.ink }}>{value.toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Field
      label="Date (YYYY-MM-DD HH:MM)"
      defaultValue={toWallClockISO(value).slice(0, 16).replace('T', ' ')}
      onEndEditing={(event) => {
        const text = event.nativeEvent.text.trim().replace(' ', 'T');
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) onChange(fromWallClockISO(text));
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  label: { fontSize: 14, fontWeight: '600' },
  pill: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
});

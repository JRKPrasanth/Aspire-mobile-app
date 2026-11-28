import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import {useFocusEffect} from '@react-navigation/native';
import EmployeeWorkService, {
  WorkReportData,
  WorkType,
} from '../services/employeeWorkService';
import {
  ChoiceRow,
  formatDuration,
  GlassCard,
  taskTitle,
  WorkScreen,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const EmployeeWorkReports = () => {
  const today = new Date();
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [workType, setWorkType] = useState<string>('');
  const [picker, setPicker] = useState<'from' | 'to' | null>(null);
  const [report, setReport] = useState<WorkReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReport(
        await EmployeeWorkService.getReport(
          localDate(fromDate),
          localDate(toDate),
          workType ? (workType as WorkType) : undefined,
        ),
      );
    } catch (error: any) {
      Alert.alert(
        'Unable to load report',
        error?.message || 'Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, workType]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <WorkScreen
      title="Work Reports"
      subtitle="Time, interruptions and validated quantity"
    >
      <GlassCard>
        <Text style={s.sectionTitle}>Report Period</Text>
        <View style={s.dateRow}>
          <DateButton
            label="From"
            value={localDate(fromDate)}
            onPress={() => setPicker('from')}
          />
          <DateButton
            label="To"
            value={localDate(toDate)}
            onPress={() => setPicker('to')}
          />
        </View>
        <ChoiceRow
          options={['', 'PRODUCTION', 'PACKING', 'OTHER']}
          value={workType}
          onChange={setWorkType}
        />
      </GlassCard>

      {loading || !report ? (
        <ActivityIndicator
          color="#FFFFFF"
          size="large"
          style={{marginTop: 60}}
        />
      ) : (
        <>
          <View style={s.metricGrid}>
            <Metric
              label="Tasks"
              value={report.totals.tasks}
              color={WORK_COLORS.violet}
            />
            <Metric
              label="Completed"
              value={report.totals.completed_tasks}
              color={WORK_COLORS.green}
            />
            <Metric
              label="Running"
              value={report.totals.running_tasks}
              color={WORK_COLORS.cyan}
            />
            <Metric
              label="Output Qty"
              value={report.totals.actual_output_qty}
              color={WORK_COLORS.amber}
            />
          </View>
          <GlassCard>
            <Text style={s.sectionTitle}>Time Overview</Text>
            <View style={s.timeRow}>
              <TimeMetric
                label="Productive"
                value={formatDuration(report.totals.work_seconds)}
                color={WORK_COLORS.green}
              />
              <TimeMetric
                label="Break"
                value={formatDuration(report.totals.break_seconds)}
                color={WORK_COLORS.amber}
              />
              <TimeMetric
                label="Waiting"
                value={formatDuration(report.totals.waiting_seconds)}
                color="#94A3B8"
              />
            </View>
          </GlassCard>
          <GlassCard>
            <Text style={s.sectionTitle}>Employee Performance</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              contentContainerStyle={{paddingBottom: 5}}
            >
              <View>
                <View style={[s.tableRow, s.tableHeader]}>
                  <TableCell value="Employee" width={160} header />
                  <TableCell value="Work Time" width={100} header />
                  <TableCell value="Break" width={90} header />
                  <TableCell value="Waiting" width={90} header />
                  <TableCell value="Output" width={90} header />
                  <TableCell value="Interruptions" width={100} header />
                </View>
                {report.employee_summary.map((employee) => (
                  <View key={employee.employee_id} style={s.tableRow}>
                    <TableCell
                      value={`${employee.employee_name || 'Employee'}\n${employee.employee_number || ''}`}
                      width={160}
                    />
                    <TableCell
                      value={formatDuration(employee.work_seconds)}
                      width={100}
                    />
                    <TableCell
                      value={formatDuration(employee.break_seconds)}
                      width={90}
                    />
                    <TableCell
                      value={formatDuration(employee.waiting_seconds)}
                      width={90}
                    />
                    <TableCell
                      value={String(employee.approved_qty)}
                      width={90}
                    />
                    <TableCell
                      value={String(employee.interruption_count)}
                      width={100}
                    />
                  </View>
                ))}
              </View>
            </ScrollView>
          </GlassCard>
          <GlassCard>
            <Text style={s.sectionTitle}>Recent Tasks</Text>
            {report.recent_tasks.map((task) => (
              <View key={task.work_task_id} style={s.recentRow}>
                <View style={{flex: 1}}>
                  <Text style={s.recentTitle}>{taskTitle(task)}</Text>
                  <Text style={s.recentMeta}>
                    {task.job_no || task.work_type}
                  </Text>
                </View>
                <Text style={s.recentQty}>
                  {Number(task.actual_output_qty || 0)}
                </Text>
              </View>
            ))}
          </GlassCard>
        </>
      )}

      <DateTimePickerModal
        isVisible={picker !== null}
        mode="date"
        date={picker === 'from' ? fromDate : toDate}
        maximumDate={picker === 'from' ? toDate : new Date()}
        onCancel={() => setPicker(null)}
        onConfirm={(date) => {
          if (picker === 'from') setFromDate(date);
          if (picker === 'to') setToDate(date);
          setPicker(null);
        }}
      />
    </WorkScreen>
  );
};

const DateButton = ({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) => (
  <Pressable onPress={onPress} style={s.dateButton}>
    <Text style={s.dateLabel}>{label}</Text>
    <Text style={s.dateValue}>{value}</Text>
  </Pressable>
);
const Metric = ({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) => (
  <View style={[s.metric, {borderColor: `${color}88`}]}>
    <Text style={[s.metricValue, {color}]}>{value}</Text>
    <Text style={s.metricLabel}>{label}</Text>
  </View>
);
const TimeMetric = ({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) => (
  <View style={s.timeMetric}>
    <Text style={[s.timeValue, {color}]}>{value}</Text>
    <Text style={s.timeLabel}>{label}</Text>
  </View>
);
const TableCell = ({
  value,
  width,
  header = false,
}: {
  value: string;
  width: number;
  header?: boolean;
}) => (
  <Text
    style={[s.cell, {width}, header && s.headerCell]}
    numberOfLines={header ? 1 : 2}
  >
    {value}
  </Text>
);

const s = StyleSheet.create({
  sectionTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  dateRow: {flexDirection: 'row', gap: 9, marginBottom: 13},
  dateButton: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  dateLabel: {fontSize: 9, color: 'rgba(255,255,255,0.5)'},
  dateValue: {fontSize: 13, fontWeight: '900', color: '#FFFFFF', marginTop: 3},
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
    marginBottom: 12,
  },
  metric: {
    width: '48%',
    minHeight: 84,
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
  },
  metricValue: {fontSize: 25, fontWeight: '900'},
  metricLabel: {fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 4},
  timeRow: {flexDirection: 'row', gap: 7},
  timeMetric: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  timeValue: {fontSize: 12, fontWeight: '900'},
  timeLabel: {fontSize: 9, color: 'rgba(255,255,255,0.5)', marginTop: 4},
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  tableHeader: {backgroundColor: 'rgba(34,211,238,0.18)', borderRadius: 7},
  cell: {
    paddingHorizontal: 9,
    paddingVertical: 10,
    fontSize: 10,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.78)',
  },
  headerCell: {fontWeight: '900', color: '#FFFFFF'},
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.13)',
  },
  recentTitle: {fontSize: 12, fontWeight: '800', color: '#FFFFFF'},
  recentMeta: {fontSize: 9, color: 'rgba(255,255,255,0.5)', marginTop: 3},
  recentQty: {fontSize: 16, fontWeight: '900', color: WORK_COLORS.green},
});

export default EmployeeWorkReports;

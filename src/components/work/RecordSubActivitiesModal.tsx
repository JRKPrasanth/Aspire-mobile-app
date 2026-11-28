import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import dayjs from 'dayjs';
import {useAppInsets} from '../../hooks/useAppInsets';
import EmployeeWorkService, {
  ActivityLookup,
  AssignedSubActivity,
  TeamActivityWorker,
  WorkAssignment,
  createActionUuid,
} from '../../services/employeeWorkService';
import {ActionButton, WORK_COLORS} from './WorkTrackingUi';
import {formatWorkTime, withWorkTime} from './workTimeInput';

type Draft = {
  id: string;
  actionUuid: string;
  activity: ActivityLookup | null;
  workers: TeamActivityWorker[];
  startedAt: Date;
  endedAt: Date;
  startTime: string;
  endTime: string;
  remarks: string;
};

type Picker = {kind: 'activity' | 'worker'; draftId: string} | null;

const newDraft = (): Draft => {
  const end = dayjs().startOf('minute');
  const candidate = end.subtract(10, 'minute');
  return {
    id: createActionUuid(),
    actionUuid: createActionUuid(),
    activity: null,
    workers: [],
    startedAt: candidate.isSame(end, 'day')
      ? candidate.toDate()
      : end.startOf('day').toDate(),
    endedAt: end.toDate(),
    startTime: formatWorkTime(candidate.isSame(end, 'day') ? candidate.toDate() : end.startOf('day').toDate()),
    endTime: formatWorkTime(end.toDate()),
    remarks: '',
  };
};

const workerName = (worker: TeamActivityWorker) =>
  `${worker.first_name || ''} ${worker.last_name || ''}`.trim() ||
  worker.employee_number ||
  `Employee ${worker.employee_id}`;

const RecordSubActivitiesModal = ({
  visible,
  assignment,
  onClose,
  onSave,
}: {
  visible: boolean;
  assignment: WorkAssignment | null;
  onClose: () => void;
  onSave: (activities: AssignedSubActivity[]) => Promise<void>;
}) => {
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [drafts, setDrafts] = useState<Draft[]>([newDraft()]);
  const [picker, setPicker] = useState<Picker>(null);
  const [search, setSearch] = useState('');
  const [activities, setActivities] = useState<ActivityLookup[]>([]);
  const [workers, setWorkers] = useState<TeamActivityWorker[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const pickerDraft = picker ? drafts.find(draft => draft.id === picker.draftId) : null;
  const pickerStart = pickerDraft ? withWorkTime(pickerDraft.startedAt, pickerDraft.startTime) : null;
  const pickerEnd = pickerDraft ? withWorkTime(pickerDraft.endedAt, pickerDraft.endTime) : null;

  useEffect(() => {
    if (!visible) return;
    setDrafts([newDraft()]);
    setPicker(null);
  }, [visible, assignment?.work_assignment_id]);

  useEffect(() => {
    if (!picker) return;
    if (picker.kind === 'worker' && (!pickerStart || !pickerEnd || pickerEnd <= pickerStart)) {
      setWorkers([]);
      setLoadingOptions(false);
      return;
    }
    let active = true;
    setLoadingOptions(true);
    const timer = setTimeout(async () => {
      try {
        if (picker.kind === 'activity') {
          const rows = await EmployeeWorkService.getActivityLookups(
            'SUB',
            search.trim(),
          );
          if (active) setActivities(rows);
        } else {
          const rows = await EmployeeWorkService.getTeamActivityWorkers(
            search.trim(),
            pickerStart ? dayjs(pickerStart).format('YYYY-MM-DD HH:mm:ss') : undefined,
            pickerEnd ? dayjs(pickerEnd).format('YYYY-MM-DD HH:mm:ss') : undefined,
          );
          if (active) setWorkers(rows);
        }
      } catch (error: any) {
        if (active)
          Alert.alert(
            'Unable to load options',
            error?.message || 'Please try again.',
          );
      } finally {
        if (active) setLoadingOptions(false);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [picker?.kind, picker?.draftId, search, pickerDraft?.startTime, pickerDraft?.endTime]);

  const updateDraft = (id: string, changes: Partial<Draft>) => {
    setDrafts((current) =>
      current.map((draft) =>
        draft.id === id ? {...draft, ...changes} : draft,
      ),
    );
  };

  const openPicker = (kind: 'activity' | 'worker', draftId: string) => {
    setSearch('');
    setPicker({kind, draftId});
  };

  const toggleWorker = (draft: Draft, worker: TeamActivityWorker) => {
    const selected = draft.workers.some(
      (item) => item.employee_id === worker.employee_id,
    );
    if (!selected && worker.eligible === false) {
      Alert.alert('Employee unavailable', 'This employee has work or a break during the selected time.');
      return;
    }
    if (!selected && draft.workers.length >= 20) {
      Alert.alert(
        'Worker limit',
        'Select no more than 20 workers for one activity.',
      );
      return;
    }
    updateDraft(draft.id, {
      workers: selected
        ? draft.workers.filter(
            (item) => item.employee_id !== worker.employee_id,
          )
        : [...draft.workers, worker],
    });
  };

  const save = async () => {
    if (!assignment) return;
    const now = dayjs();
    const resolved = drafts.map(draft => ({
      ...draft,
      startedAt: withWorkTime(draft.startedAt, draft.startTime),
      endedAt: withWorkTime(draft.endedAt, draft.endTime),
    }));
    for (let index = 0; index < resolved.length; index += 1) {
      const draft = resolved[index];
      if (!draft.activity || !draft.workers.length) {
        Alert.alert(
          `Sub activity ${index + 1}`,
          'Choose an activity and at least one employee.',
        );
        return;
      }
      if (!draft.startedAt || !draft.endedAt) {
        Alert.alert(`Sub activity ${index + 1}`, 'Enter valid 24-hour times such as 09:30 or 17:45.');
        return;
      }
      const start = dayjs(draft.startedAt).startOf('minute');
      const end = dayjs(draft.endedAt).startOf('minute');
      if (!start.isSame(now, 'day') || !end.isSame(now, 'day')) {
        Alert.alert(
          `Sub activity ${index + 1}`,
          "Only today's work can be recorded.",
        );
        return;
      }
      if (!end.isAfter(start)) {
        Alert.alert(
          `Sub activity ${index + 1}`,
          'End time must be after start time.',
        );
        return;
      }
      if (end.isAfter(now)) {
        Alert.alert(
          `Sub activity ${index + 1}`,
          `End time cannot be later than the current time (${now.format('hh:mm A')}).`,
        );
        return;
      }
      for (let prior = 0; prior < index; prior += 1) {
        const other = resolved[prior];
        const sameWorker = draft.workers.some((worker) =>
          other.workers.some((item) => item.employee_id === worker.employee_id),
        );
        if (
          sameWorker &&
          start.isBefore(dayjs(other.endedAt!).startOf('minute')) &&
          dayjs(other.startedAt!).startOf('minute').isBefore(end)
        ) {
          Alert.alert(
            'Overlapping time',
            `Sub activities ${prior + 1} and ${index + 1} overlap for one employee.`,
          );
          return;
        }
      }
    }

    setSaving(true);
    try {
      await onSave(
        resolved.map((draft) => ({
          activity_lookup_line_id: draft.activity!.id,
          employee_ids: draft.workers.map((worker) => worker.employee_id),
          started_at: dayjs(draft.startedAt!)
            .startOf('minute')
            .format('YYYY-MM-DD HH:mm:ss'),
          ended_at: dayjs(draft.endedAt!)
            .startOf('minute')
            .format('YYYY-MM-DD HH:mm:ss'),
          remarks: draft.remarks.trim() || undefined,
          action_uuid: draft.actionUuid,
        })),
      );
    } catch (error: any) {
      Alert.alert(
        'Unable to save activities',
        error?.message || 'Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedDraft = pickerDraft;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={picker ? () => setPicker(null) : onClose}
    >
      <LinearGradient
        colors={['#35126F', '#172C69', '#162044']}
        style={styles.fill}
      >
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.header, {paddingTop: statusBarHeight + 12}]}>
            <Pressable
              style={styles.backButton}
              onPress={picker ? () => setPicker(null) : onClose}
            >
              <Ionicons
                name={picker ? 'arrow-back' : 'close'}
                size={23}
                color="#FFFFFF"
              />
            </Pressable>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>
                {picker
                  ? picker.kind === 'activity'
                    ? 'Choose activity'
                    : 'Choose employees'
                  : 'Record Activity'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {picker
                  ? 'Search and select'
                  : 'Sub activities for assigned work'}
              </Text>
            </View>
          </View>

          {picker ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.content,
                {paddingBottom: bottomBarHeight + 24},
              ]}
            >
              <TextInput
                style={styles.input}
                value={search}
                onChangeText={setSearch}
                placeholder={
                  picker.kind === 'worker'
                    ? 'Name or employee number'
                    : 'Search manual activities'
                }
                placeholderTextColor="rgba(255,255,255,0.55)"
                autoCorrect={false}
              />
              {picker.kind === 'worker' &&
                selectedDraft &&
                selectedDraft.workers.length > 0 && (
                  <ActionButton
                    label={`Use ${selectedDraft.workers.length} employee${selectedDraft.workers.length === 1 ? '' : 's'}`}
                    onPress={() => setPicker(null)}
                    color={WORK_COLORS.green}
                  />
                )}
              {loadingOptions ? (
                <ActivityIndicator color="#FFFFFF" style={styles.spinner} />
              ) : picker.kind === 'activity' ? (
                activities.length ? (
                  activities.map((activity) => (
                    <Pressable
                      key={activity.id}
                      style={styles.option}
                      onPress={() => {
                        updateDraft(picker.draftId, {activity});
                        setPicker(null);
                      }}
                    >
                      <Text style={styles.optionTitle}>
                        {activity.name || activity.code}
                      </Text>
                      {!!activity.description && (
                        <Text style={styles.optionMeta}>
                          {activity.description}
                        </Text>
                      )}
                    </Pressable>
                  ))
                ) : (
                  <Text style={styles.empty}>No matching activities.</Text>
                )
              ) : workers.length ? (
                workers.map((worker) => {
                  const selected = !!selectedDraft?.workers.some(
                    (item) => item.employee_id === worker.employee_id,
                  );
                  return (
                    <Pressable
                      key={worker.employee_id}
                      style={[styles.option, worker.eligible === false && {opacity: 0.45}]}
                      onPress={() =>
                        selectedDraft && toggleWorker(selectedDraft, worker)
                      }
                    >
                      <View style={styles.optionRow}>
                        <View style={styles.optionText}>
                          <Text style={styles.optionTitle}>
                            {workerName(worker)} ({worker.employee_number})
                          </Text>
                          <Text style={styles.optionMeta}>
                            {worker.group_name} | {worker.availability_status === 'WAITING'
                              ? 'Waiting at this time'
                              : worker.availability_status === 'BUSY'
                                ? 'Busy at this time'
                                : 'Available at this time'}
                          </Text>
                        </View>
                        <Ionicons
                          name={selected ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={selected ? '#22D3EE' : '#FFFFFF'}
                        />
                      </View>
                    </Pressable>
                  );
                })
              ) : (
                <Text style={styles.empty}>
                  {!pickerStart || !pickerEnd || pickerEnd <= pickerStart
                    ? 'Enter a valid start and end time before choosing employees.'
                    : 'No matching employees.'}
                </Text>
              )}
            </ScrollView>
          ) : (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.content,
                {paddingBottom: bottomBarHeight + 32},
              ]}
            >
              <View style={styles.contextCard}>
                <Text style={styles.contextLabel}>
                  ASSIGNED JOB-CARD PROCESS
                </Text>
                <Text style={styles.contextTitle}>
                  {assignment?.task?.process_name_snapshot ||
                    assignment?.task?.custom_work_name ||
                    'Assigned process'}
                </Text>
                <Text style={styles.contextMeta}>
                  {assignment?.job_no ? `Job ${assignment.job_no}  |  ` : ''}
                  {assignment?.task?.process_level
                    ? `Level ${assignment.task.process_level}`
                    : 'Process'}
                </Text>
              </View>
              <Text style={styles.hint}>
                Each sub activity has its own time and employee list. No
                quantity is entered here.
              </Text>

              {drafts.map((draft, index) => (
                <View key={draft.id} style={styles.draftCard}>
                  <View style={styles.draftHeader}>
                    <Text style={styles.draftTitle}>
                      Sub Activity {index + 1}
                    </Text>
                    {drafts.length > 1 && (
                      <Pressable
                        onPress={() =>
                          setDrafts((current) =>
                            current.filter((item) => item.id !== draft.id),
                          )
                        }
                      >
                        <Ionicons
                          name="trash-outline"
                          size={20}
                          color="#FCA5A5"
                        />
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.label}>Manual activity</Text>
                  <Pressable
                    style={styles.selector}
                    onPress={() => openPicker('activity', draft.id)}
                  >
                    <Text
                      style={
                        draft.activity ? styles.selection : styles.placeholder
                      }
                    >
                      {draft.activity?.name ||
                        draft.activity?.code ||
                        'Search activity'}
                    </Text>
                    <Ionicons name="chevron-down" size={18} color="#FFFFFF" />
                  </Pressable>
                  <Text style={styles.label}>Employees who did this work</Text>
                  <Pressable
                    style={styles.selector}
                    onPress={() => openPicker('worker', draft.id)}
                  >
                    <Text
                      style={
                        draft.workers.length
                          ? styles.selection
                          : styles.placeholder
                      }
                    >
                      {draft.workers.length
                        ? `${draft.workers.length} selected`
                        : 'Search employees'}
                    </Text>
                    <Ionicons name="people-outline" size={18} color="#FFFFFF" />
                  </Pressable>
                  {!!draft.workers.length && (
                    <View style={styles.chips}>
                      {draft.workers.map((worker) => (
                        <Pressable
                          key={worker.employee_id}
                          style={styles.chip}
                          onPress={() => toggleWorker(draft, worker)}
                        >
                          <Text style={styles.chipText}>
                            {workerName(worker)} ({worker.employee_number})
                          </Text>
                          <Ionicons
                            name="close-circle"
                            size={16}
                            color="#FFFFFF"
                          />
                        </Pressable>
                      ))}
                    </View>
                  )}
                  <Text style={styles.dateHint}>
                    Today, {dayjs().format('DD MMM YYYY')}
                  </Text>
                  <View style={styles.timeRow}>
                    {(['startTime', 'endTime'] as const).map((field) => (
                      <View
                        key={field}
                        style={styles.timeButton}
                      >
                        <Text style={styles.timeLabel}>
                          {field === 'startTime' ? 'Start (HH:mm)' : 'End (HH:mm)'}
                        </Text>
                        <TextInput value={draft[field]}
                          onChangeText={text => updateDraft(draft.id, {[field]: text})}
                          keyboardType="numbers-and-punctuation" maxLength={5}
                          placeholder="09:30" placeholderTextColor="rgba(255,255,255,0.5)"
                          style={styles.timeValue} />
                      </View>
                    ))}
                  </View>
                  <Text style={styles.label}>Remarks (optional)</Text>
                  <TextInput
                    style={[styles.input, styles.remarks]}
                    value={draft.remarks}
                    onChangeText={(remarks) => updateDraft(draft.id, {remarks})}
                    placeholder="What was done?"
                    placeholderTextColor="rgba(255,255,255,0.55)"
                    multiline
                    maxLength={1000}
                  />
                </View>
              ))}

              <ActionButton
                label="Add Sub Activity"
                icon="add-circle-outline"
                color="#0E7490"
                disabled={saving || drafts.length >= 10}
                onPress={() => setDrafts((current) => [...current, newDraft()])}
              />
              <View style={styles.saveButton}>
                <ActionButton
                  label={
                    saving
                      ? 'Saving...'
                      : `Save ${drafts.length} Sub Activit${drafts.length === 1 ? 'y' : 'ies'}`
                  }
                  icon="checkmark-circle-outline"
                  color={WORK_COLORS.green}
                  disabled={saving}
                  onPress={save}
                />
              </View>
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fill: {flex: 1},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.11)',
  },
  headerText: {flex: 1, marginLeft: 12},
  headerTitle: {color: '#FFFFFF', fontSize: 19, fontWeight: '800'},
  headerSubtitle: {color: 'rgba(255,255,255,0.65)', fontSize: 12, marginTop: 3},
  content: {paddingHorizontal: 16, paddingTop: 4},
  contextCard: {
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(34,211,238,0.38)',
    borderRadius: 16,
    backgroundColor: 'rgba(34,211,238,0.12)',
  },
  contextLabel: {
    color: '#A5F3FC',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  contextTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 5,
  },
  contextMeta: {color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 5},
  hint: {
    color: 'rgba(255,255,255,0.67)',
    fontSize: 12,
    lineHeight: 18,
    marginVertical: 13,
  },
  draftCard: {
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.09)',
    marginBottom: 13,
  },
  draftHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  draftTitle: {color: '#FFFFFF', fontSize: 16, fontWeight: '800'},
  label: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 6,
  },
  selector: {
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.26)',
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selection: {color: '#FFFFFF', fontSize: 14, flex: 1},
  placeholder: {color: 'rgba(255,255,255,0.55)', fontSize: 14, flex: 1},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10},
  dateHint: {color: '#A5F3FC', fontSize: 11, fontWeight: '800', marginTop: 14},
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(34,211,238,0.48)',
    backgroundColor: 'rgba(34,211,238,0.22)',
  },
  chipText: {color: '#FFFFFF', fontSize: 11, fontWeight: '700'},
  timeRow: {flexDirection: 'row', gap: 8, marginTop: 6},
  timeButton: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    borderRadius: 11,
    padding: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  timeLabel: {color: 'rgba(255,255,255,0.65)', fontSize: 11},
  timeValue: {color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginTop: 4},
  input: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.08)',
    color: '#FFFFFF',
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
  },
  remarks: {minHeight: 62, textAlignVertical: 'top'},
  saveButton: {marginTop: 10},
  spinner: {marginTop: 30},
  empty: {color: 'rgba(255,255,255,0.65)', textAlign: 'center', marginTop: 25},
  option: {
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  optionTitle: {color: '#FFFFFF', fontSize: 14, fontWeight: '700'},
  optionMeta: {color: 'rgba(255,255,255,0.62)', fontSize: 12, marginTop: 4},
  optionRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  optionText: {flex: 1},
});

export default RecordSubActivitiesModal;

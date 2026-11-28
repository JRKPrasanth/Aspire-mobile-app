import React, {useCallback, useDeferredValue, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import {Ionicons} from '@expo/vector-icons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import dayjs from 'dayjs';
import {formatWorkTime, withWorkTime} from '../components/work/workTimeInput';
import EmployeeWorkService, {
  ActivityClass,
  ActivityLookup,
  EmployeeOption,
  QuantityEntry,
  TaskDetailData,
  WorkAssignment,
  WorkSession,
} from '../services/employeeWorkService';
import PermissionService from '../services/permissionService';
import {
  ActionButton,
  Field,
  formatDuration,
  GlassCard,
  StatusPill,
  taskTitle,
  WorkModal,
  WorkScreen,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

type ReviewMode = 'quantity' | 'validate' | 'assign' | 'release' | 'manual' | 'time' | 'void' | null;
type DatePickerTarget = 'start' | 'end' | 'editStart' | 'editEnd' | null;

const EmployeeWorkTaskDetail = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const taskId = Number(route.params?.taskId);
  const canValidateWork = PermissionService.canAccessEmployeeWorkValidate();
  const canAddEmployee = PermissionService.canAccessEmployeeWorkAddEmployee();
  const canEditTime = PermissionService.canAccessEmployeeWorkEditTime();
  const canRecordWork = PermissionService.canAccessEmployeeWorkRecord();
  const [detail, setDetail] = useState<TaskDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<ReviewMode>(null);
  const [selectedQuantity, setSelectedQuantity] =
    useState<QuantityEntry | null>(null);
  const [selectedAssignment, setSelectedAssignment] =
    useState<WorkAssignment | null>(null);
  const [selectedSession, setSelectedSession] = useState<WorkSession | null>(null);
  const [timeStart, setTimeStart] = useState(() => new Date());
  const [timeEnd, setTimeEnd] = useState(() => new Date());
  const [timeStartText, setTimeStartText] = useState(() => formatWorkTime(new Date()));
  const [timeEndText, setTimeEndText] = useState(() => formatWorkTime(new Date()));
  const [value, setValue] = useState('');
  const [remarks, setRemarks] = useState('');
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [assignSearch, setAssignSearch] = useState('');
  const [activityClass, setActivityClass] = useState<ActivityClass>('MAJOR');
  const [activitySearch, setActivitySearch] = useState('');
  const deferredActivitySearch = useDeferredValue(activitySearch);
  const [activityLookups, setActivityLookups] = useState<ActivityLookup[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<ActivityLookup | null>(null);
  const [parentSessionId, setParentSessionId] = useState<number | null>(null);
  const [manualStart, setManualStart] = useState(() => dayjs().subtract(30, 'minute').toDate());
  const [manualEnd, setManualEnd] = useState(() => new Date());
  const [manualStartText, setManualStartText] = useState(() => formatWorkTime(dayjs().subtract(30, 'minute').toDate()));
  const [manualEndText, setManualEndText] = useState(() => formatWorkTime(new Date()));
  const [datePickerTarget, setDatePickerTarget] = useState<DatePickerTarget>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setDetail(await EmployeeWorkService.getTask(taskId));
    } catch (error: any) {
      Alert.alert('Unable to load task', error?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    if (mode !== 'manual') return;
    if (activityClass === 'MAJOR' && detail?.task.process_lookup_line_id) {
      setActivityLookups([]);
      setActivityLoading(false);
      return;
    }
    let activeRequest = true;
    setActivityLoading(true);
    EmployeeWorkService.getActivityLookups(activityClass, deferredActivitySearch.trim())
      .then((items) => activeRequest && setActivityLookups(items))
      .catch((error: any) => {
        if (activeRequest) Alert.alert('Unable to load activities', error?.message || 'Please try again.');
      })
      .finally(() => activeRequest && setActivityLoading(false));
    return () => {
      activeRequest = false;
    };
  }, [activityClass, deferredActivitySearch, mode, detail?.task.process_lookup_line_id]);

  useEffect(() => {
    if (mode !== 'assign' || !detail) return;
    let active = true;
    const timer = setTimeout(() => {
      EmployeeWorkService.getEmployees(
        detail.task.work_type,
        assignSearch.trim(),
        detail.task.process_level === 'FINALPROCESS' ? 'FINALPROCESS' : undefined,
      )
        .then(items => active && setEmployees(items))
        .catch((error: any) => active && Alert.alert('Unable to load employees', error?.message || 'Please try again.'));
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [mode, assignSearch, detail?.task.work_type, detail?.task.process_level]);

  const execute = async (action: () => Promise<unknown>, message: string) => {
    setSaving(true);
    try {
      await action();
      setMode(null);
      setValue('');
      setRemarks('');
      await load();
      Alert.alert('Saved', message);
    } catch (error: any) {
      Alert.alert('Unable to save', error?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const openAssign = () => {
    if (!detail) return;
    setAssignSearch('');
    setEmployees([]);
    setMode('assign');
  };

  const openManualEntry = (assignment: WorkAssignment) => {
    const end = new Date();
    const start = dayjs(end).subtract(30, 'minute').toDate();
    setSelectedAssignment(assignment);
    setActivityClass('MAJOR');
    setActivitySearch('');
    setSelectedActivity(detail?.task.process_lookup_line_id ? {
      id: Number(detail.task.process_lookup_line_id),
      code: detail.task.process_lookup_code || detail.task.process_name_snapshot || '',
      name: detail.task.process_name_snapshot || undefined,
      lookup_type: 'PROCESS_NAME',
    } : null);
    setParentSessionId(null);
    setManualStart(dayjs(start).isSame(end, 'day') ? start : dayjs(end).startOf('day').toDate());
    setManualEnd(end);
    setManualStartText(formatWorkTime(dayjs(start).isSame(end, 'day') ? start : dayjs(end).startOf('day').toDate()));
    setManualEndText(formatWorkTime(end));
    setValue('');
    setRemarks('');
    setMode('manual');
  };

  const changeActivityClass = (next: ActivityClass) => {
    setActivityClass(next);
    setActivitySearch('');
    setSelectedActivity(next === 'MAJOR' && detail?.task.process_lookup_line_id ? {
      id: Number(detail.task.process_lookup_line_id),
      code: detail.task.process_lookup_code || detail.task.process_name_snapshot || '',
      name: detail.task.process_name_snapshot || undefined,
      lookup_type: 'PROCESS_NAME',
    } : null);
    setParentSessionId(null);
    if (next === 'SUB') setValue('');
  };

  const saveManualEntry = () => {
    if (!selectedAssignment || !selectedActivity) return;
    const start = withWorkTime(manualStart, manualStartText);
    const end = withWorkTime(manualEnd, manualEndText);
    if (!start || !end) return Alert.alert('Check time', 'Enter a valid 24-hour time such as 09:30.');
    if (end <= start || !dayjs(start).isSame(end, 'day')) {
      Alert.alert('Check date and time', 'Start and end must be on the same date, with end after start.');
      return;
    }
    execute(
      () => EmployeeWorkService.recordManualActivity({
        assignment_id: selectedAssignment.work_assignment_id,
        activity_class: activityClass,
        activity_lookup_line_id: selectedActivity.id,
        parent_work_session_id: activityClass === 'SUB' ? parentSessionId || undefined : undefined,
        started_at: dayjs(start).format('YYYY-MM-DD HH:mm:ss'),
        ended_at: dayjs(end).format('YYYY-MM-DD HH:mm:ss'),
        claimed_qty: activityClass === 'MAJOR' ? Number(value) : undefined,
        remarks: remarks.trim() || undefined,
      }),
      'Employee activity recorded for manager review.',
    );
  };

  const openTimeEdit = (session: WorkSession) => {
    if (!session.ended_at) return;
    setSelectedSession(session);
    setTimeStart(dayjs(session.started_at).toDate());
    setTimeEnd(dayjs(session.ended_at).toDate());
    setTimeStartText(formatWorkTime(dayjs(session.started_at).toDate()));
    setTimeEndText(formatWorkTime(dayjs(session.ended_at).toDate()));
    setRemarks('');
    setMode('time');
  };

  const saveTimeEdit = () => {
    if (!selectedSession) return;
    if (!remarks.trim()) return Alert.alert('Reason required', 'Explain why the work time is being corrected.');
    const start = withWorkTime(timeStart, timeStartText);
    const end = withWorkTime(timeEnd, timeEndText);
    if (!start || !end) return Alert.alert('Check time', 'Enter a valid 24-hour time such as 09:30.');
    if (end <= start || !dayjs(start).isSame(end, 'day')) {
      return Alert.alert('Check time', 'Start and end must be on the same date, with end after start.');
    }
    execute(() => EmployeeWorkService.correctSession(
      selectedSession.work_session_id,
      dayjs(start).format('YYYY-MM-DD HH:mm:ss'),
      dayjs(end).format('YYYY-MM-DD HH:mm:ss'),
      remarks.trim(),
    ), 'Work time corrected. The original values remain in the audit history.');
  };

  const saveTimeVoid = () => {
    if (!selectedSession) return;
    if (!remarks.trim()) return Alert.alert('Reason required', 'Explain why the work time must be removed.');
    Alert.alert('Remove recorded time?', 'This entry will be excluded from totals but kept in the audit history. Linked quantity must be resolved first.', [
      {text: 'Keep Time', style: 'cancel'},
      {text: 'Remove Time', style: 'destructive', onPress: () => execute(
        () => EmployeeWorkService.voidSession(selectedSession.work_session_id, remarks.trim()),
        'Work time removed from active totals. The audit record is preserved.',
      )},
    ]);
  };

  const employeeName = (employeeId: number) => {
    const person = detail?.assignments.find(
      (item) => Number(item.employee_id) === Number(employeeId),
    );
    return person
      ? `${person.first_name || ''} ${person.last_name || ''}`.trim() ||
          person.employee_number ||
          `Employee ${employeeId}`
      : `Employee ${employeeId}`;
  };

  if (loading || !detail) {
    return (
      <WorkScreen title="Task Review" subtitle="Team work and validation">
        <ActivityIndicator
          color="#FFFFFF"
          size="large"
          style={{marginTop: 80}}
        />
      </WorkScreen>
    );
  }

  const {task, assignments, sessions, quantity_entries: quantities} = detail;
  const pendingQuantities = quantities.filter(
    (item) => ['PENDING', 'SUBMITTED', 'CORRECTED'].includes(item.status),
  );
  const sessionsById = new Map(
    sessions.map((session) => [session.work_session_id, session]),
  );
  const quantitiesBySession = new Map(
    quantities
      .filter((entry) => entry.work_session_id)
      .map((entry) => [Number(entry.work_session_id), entry]),
  );
  const replacementAssignmentFor = (session: WorkSession) => assignments.find(assignment =>
    Number(assignment.work_assignment_id) === Number(session.work_assignment_id) &&
    assignment.approval_status === 'APPROVED' &&
    ['ASSIGNED', 'ACTIVE'].includes(assignment.status));
  const selectableMajorSessions = sessions.filter(
    (session) =>
      session.activity_class === 'MAJOR' &&
      session.activity_type === 'WORK' &&
      session.validation_status !== 'REJECTED' &&
      !!session.ended_at &&
      Number(session.employee_id) === Number(selectedAssignment?.employee_id) &&
      dayjs(session.started_at).isSame(manualStart, 'day'),
  );

  return (
    <WorkScreen
      title="Task Review"
      subtitle={task.job_no || `Task #${task.work_task_id}`}
    >
      <GlassCard style={{borderColor: WORK_COLORS.violet}}>
        <View style={s.rowBetween}>
          <View style={{flex: 1}}>
            <Text style={s.title}>{taskTitle(task)}</Text>
            <Text style={s.meta}>
              {[task.process_level, task.work_type, task.batch_no, task.machine_name]
                .filter(Boolean)
                .join('  |  ')}
            </Text>
          </View>
          <StatusPill value={task.status} />
        </View>
        {!!task.product_name && (
          <Text style={s.product}>{task.product_name}</Text>
        )}
        <View style={s.summaryGrid}>
          {task.work_type !== 'PRODUCTION' && <>
            <Summary label="Target" value={Number(task.target_qty || 0)} />
            <Summary label="Approved Qty" value={quantities.filter((entry) => entry.status === 'APPROVED').reduce((sum, entry) => sum + Number(entry.approved_qty || 0), 0)} />
          </>}
          <Summary
            label="Final Output"
            value={Number(task.actual_output_qty || 0)}
          />
          <Summary label="Employees" value={assignments.length} />
          <Summary label="Timers" value={sessions.length} />
        </View>
      </GlassCard>

      <Section
        title="Employees"
        action={canAddEmployee ? 'Add Employee' : undefined}
        onAction={canAddEmployee ? openAssign : undefined}
      >
        {assignments.map((assignment) => (
          <View key={assignment.work_assignment_id} style={s.lineCard}>
            <View style={{flex: 1}}>
              <Text style={s.lineTitle}>
                {employeeName(assignment.employee_id)}
              </Text>
              <Text style={s.lineMeta}>
                {assignment.employee_number} | {assignment.role_code}
              </Text>
            </View>
            <StatusPill value={assignment.approval_status} />
            {canValidateWork && assignment.approval_status === 'PENDING' && (
              <View style={s.miniActions}>
                <ActionButton
                  compact
                  label="Approve"
                  color={WORK_COLORS.green}
                  disabled={saving}
                  onPress={() =>
                    execute(
                      () =>
                        EmployeeWorkService.decideAssignment(
                          assignment.work_assignment_id,
                          'APPROVED',
                        ),
                      'Employee approved.',
                    )
                  }
                />
                <ActionButton
                  compact
                  label="Reject"
                  color={WORK_COLORS.red}
                  disabled={saving}
                  onPress={() =>
                    execute(
                      () =>
                        EmployeeWorkService.decideAssignment(
                          assignment.work_assignment_id,
                          'REJECTED',
                        ),
                      'Join request rejected.',
                    )
                  }
                />
              </View>
            )}
            {(canRecordWork || canValidateWork) &&
              assignment.approval_status === 'APPROVED' &&
              !['FINISHED', 'RELEASED', 'REMOVED'].includes(
                assignment.status,
              ) && (
                <View style={s.miniActions}>
                  {canRecordWork && task.work_type !== 'PRODUCTION' && (
                    <ActionButton
                      compact
                      label="Record Work"
                      color="#7C3AED"
                      disabled={saving}
                      onPress={() => openManualEntry(assignment)}
                    />
                  )}
                  {canValidateWork && (
                    <ActionButton
                      compact
                      label="Release / Leave"
                      color="#64748B"
                      disabled={saving}
                      onPress={() => {
                        setSelectedAssignment(assignment);
                        setRemarks('');
                        setMode('release');
                      }}
                    />
                  )}
                </View>
              )}
          </View>
        ))}
      </Section>

      {task.work_type !== 'PRODUCTION' && <Section title={`Quantity Review (${pendingQuantities.length} pending)`}>
        {!quantities.length ? (
          <Text style={s.emptyText}>No quantity submitted yet.</Text>
        ) : (
          quantities.map((entry) => (
            <View key={entry.quantity_entry_id} style={s.lineCard}>
              <View style={{flex: 1}}>
                <Text style={s.lineTitle}>
                  {employeeName(entry.employee_id)}
                </Text>
                <Text style={s.lineMeta}>
                  Claimed {Number(entry.claimed_qty)} | Approved{' '}
                  {Number(entry.approved_qty || 0)}
                </Text>
              </View>
              <StatusPill value={entry.status} />
              {canValidateWork &&
                (entry.status === 'PENDING' ||
                  entry.status === 'SUBMITTED' ||
                  entry.status === 'CORRECTED') && (
                  <View style={s.miniActions}>
                    <ActionButton
                      compact
                      label="Review"
                      color="#7C3AED"
                      onPress={() => {
                        setSelectedQuantity(entry);
                        setValue(String(entry.claimed_qty));
                        setMode('quantity');
                      }}
                    />
                  </View>
                )}
            </View>
          ))
        )}
      </Section>}

      <Section title="Time Timeline">
        {!sessions.length ? (
          <Text style={s.emptyText}>No timer history yet.</Text>
        ) : (
          sessions.slice(0, 50).map((session) => (
            <View key={session.work_session_id} style={s.timelineRow}>
              <View
                style={[
                  s.timelineDot,
                  {
                    backgroundColor:
                      session.activity_type === 'WORK'
                        ? WORK_COLORS.green
                        : WORK_COLORS.amber,
                  },
                ]}
              />
              <View style={{flex: 1}}>
                <View style={s.timelineHeading}>
                  <Text style={[s.lineTitle, {flex: 1}]}>
                    {session.activity_name_snapshot ||
                      session.activity_lookup_code ||
                      session.activity_type.replaceAll('_', ' ')}
                  </Text>
                  <StatusPill value={session.activity_class || session.activity_type} />
                </View>
                <Text style={s.lineMeta}>
                  {employeeName(session.employee_id)} |{' '}
                  {dayjs(session.started_at).format('DD MMM YYYY, hh:mm A')} -{' '}
                  {session.ended_at ? dayjs(session.ended_at).format('hh:mm A') : 'Active'}
                </Text>
                <Text style={s.durationText}>
                  Duration {formatDuration(session.duration_seconds)}
                  {task.work_type !== 'PRODUCTION' && quantitiesBySession.has(session.work_session_id)
                    ? `  |  Qty ${Number(quantitiesBySession.get(session.work_session_id)?.claimed_qty || 0)}`
                    : ''}
                </Text>
                {!!session.parent_work_session_id && (
                  <Text style={s.parentText}>
                    Under:{' '}
                    {sessionsById.get(Number(session.parent_work_session_id))
                      ?.activity_name_snapshot || 'Major activity'}
                  </Text>
                )}
                <Text style={s.validationText}>
                  {session.entry_mode || 'TIMER'} | {session.validation_status || 'PENDING'}
                </Text>
                {session.validation_status === 'REJECTED' && !!session.validation_remarks && (
                  <Text style={s.correctionText}>{session.validation_remarks}</Text>
                )}
                {canRecordWork && !['COMPLETED', 'CANCELLED'].includes(task.status) &&
                  task.validation_status !== 'APPROVED' && task.process_sync_status !== 'SYNCED' &&
                  session.validation_remarks?.startsWith('Removed from work time:') &&
                  replacementAssignmentFor(session) && (
                    <Pressable style={s.editTimeLink} onPress={() => openManualEntry(replacementAssignmentFor(session)!)}>
                      <Ionicons name="add-circle-outline" size={15} color={WORK_COLORS.cyan} />
                      <Text style={s.editTimeText}>Add Replacement Time</Text>
                    </Pressable>
                  )}
                {!!session.is_corrected && (
                  <Text style={s.correctionText}>
                    Corrected{session.original_started_at && session.original_ended_at
                      ? ` from ${dayjs(session.original_started_at).format('DD MMM, hh:mm A')} - ${dayjs(session.original_ended_at).format('hh:mm A')}`
                      : ''}{session.correction_reason ? ` | ${session.correction_reason}` : ''}
                  </Text>
                )}
                {canEditTime && !!session.ended_at &&
                  !['COMPLETED', 'CANCELLED'].includes(task.status) &&
                  task.validation_status !== 'APPROVED' && task.process_sync_status !== 'SYNCED' &&
                  !['APPROVED', 'REJECTED'].includes(session.validation_status || '') && session.activity_sync_status !== 'SYNCED' &&
                  !session.legacy_job_activity_line_id && (
                    <View style={s.timeActions}>
                      <Pressable onPress={() => openTimeEdit(session)} style={s.editTimeLink}>
                        <Ionicons name="time-outline" size={15} color={WORK_COLORS.cyan} />
                        <Text style={s.editTimeText}>Edit Time</Text>
                      </Pressable>
                      <Pressable onPress={() => { setSelectedSession(session); setRemarks(''); setMode('void'); }} style={s.editTimeLink}>
                        <Ionicons name="trash-outline" size={15} color="#FDA4AF" />
                        <Text style={s.removeTimeText}>Remove Time</Text>
                      </Pressable>
                    </View>
                  )}
              </View>
            </View>
          ))
        )}
      </Section>

      {canValidateWork && !!task.job_card_id && task.status !== 'COMPLETED' && (
        <ActionButton
          label={saving ? 'Closing...' : task.work_type === 'PRODUCTION' ? 'Close Production Time for Review' : 'Close Process Work for Batch Review'}
          icon="checkmark-done-outline"
          color={WORK_COLORS.violet}
          disabled={saving || task.status === 'VALIDATION'}
          onPress={() => Alert.alert(
            task.work_type === 'PRODUCTION' ? 'Close production time?' : 'Close process work?',
            task.work_type === 'PRODUCTION'
              ? 'All employees must finish their timers. The manager enters final production quantity at job-card approval.'
              : 'Finish this process task at its approved employee quantity. Remaining job-card quantity can be assigned in a later task.',
            [
              {text: 'Cancel', style: 'cancel'},
              {text: 'Close for review', onPress: () => execute(
                () => EmployeeWorkService.closeJobCardTaskForReview(task.work_task_id),
                'Process work is ready for final batch approval.',
              )},
            ],
          )}
        />
      )}
      {canValidateWork && !!task.job_card_id && task.status !== 'COMPLETED' && (
        <ActionButton
          label="Review Job-Card Approval"
          icon="shield-checkmark-outline"
          color={WORK_COLORS.green}
          onPress={() => navigation.navigate('EmployeeWorkJobApproval', {jobCardId: task.job_card_id})}
        />
      )}
      {canValidateWork && !task.job_card_id && task.status !== 'COMPLETED' && (
        <ActionButton
          label="Final Manager Validation"
          icon="shield-checkmark-outline"
          color={WORK_COLORS.green}
          onPress={() => {
            setValue(
              String(
                task.actual_output_qty || task.approved_employee_qty || '',
              ),
            );
            setMode('validate');
          }}
        />
      )}

      <WorkModal
        visible={mode === 'manual'}
        title={`Record Work - ${selectedAssignment ? employeeName(selectedAssignment.employee_id) : ''}`}
        onClose={() => setMode(null)}
      >
        <Text style={s.lightLabel}>Activity Level</Text>
        <View style={s.classRow}>
          {(['MAJOR', 'SUB'] as ActivityClass[]).map((item) => (
            <Pressable
              key={item}
              onPress={() => changeActivityClass(item)}
              style={[s.classChoice, activityClass === item && s.classChoiceActive]}
            >
              <Text style={[s.classChoiceText, activityClass === item && s.classChoiceTextActive]}>
                {item === 'MAJOR' ? 'Major Activity' : 'Sub Activity'}
              </Text>
            </Pressable>
          ))}
        </View>
        {activityClass === 'MAJOR' && task.process_lookup_line_id ? (
          <Text style={s.modalHelp}>Assigned process: {task.process_level} | {task.process_name_snapshot}</Text>
        ) : <><ModalField
          label={activityClass === 'MAJOR' ? 'Search Process' : 'Search Sub Activity'}
          value={activitySearch}
          onChangeText={setActivitySearch}
          placeholder="Type activity name"
        />
        <View style={s.lookupList}>
          {activityLoading ? (
            <Text style={s.modalHelp}>Loading activities...</Text>
          ) : (
            activityLookups.slice(0, 8).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => setSelectedActivity(item)}
                style={[s.lookupOption, selectedActivity?.id === item.id && s.lookupOptionActive]}
              >
                <Text style={s.lookupTitle}>{item.name || item.code}</Text>
                {!!item.description && <Text style={s.lookupMeta}>{item.description}</Text>}
              </Pressable>
            ))
          )}
        </View></>}
        {activityClass === 'SUB' && (
          <>
            <Text style={s.lightLabel}>Related Major Activity</Text>
            {!selectableMajorSessions.length ? (
              <Text style={s.warningText}>This employee needs a major activity on this work date first.</Text>
            ) : (
              selectableMajorSessions.slice(0, 8).map((session) => (
                <Pressable
                  key={session.work_session_id}
                  onPress={() => setParentSessionId(session.work_session_id)}
                  style={[s.parentOption, parentSessionId === session.work_session_id && s.parentOptionActive]}
                >
                  <Text style={s.parentTitle}>{session.activity_name_snapshot || session.activity_lookup_code}</Text>
                  <Text style={s.parentMeta}>{dayjs(session.started_at).format('DD MMM, hh:mm A')}</Text>
                </Pressable>
              ))
            )}
          </>
        )}
        <View style={s.dateRow}>
          <ManagerDateField label="Start" value={manualStart} time={manualStartText}
            onTimeChange={setManualStartText} onPress={() => setDatePickerTarget('start')} />
          <ManagerDateField label="End" value={manualEnd} time={manualEndText}
            onTimeChange={setManualEndText} onPress={() => setDatePickerTarget('end')} />
        </View>
        {activityClass === 'MAJOR' && (
          <ModalField label="Completed Quantity" value={value} onChangeText={setValue} keyboardType="decimal-pad" />
        )}
        <ModalField label="Manager Remarks (optional)" value={remarks} onChangeText={setRemarks} multiline />
        <ActionButton
          label={saving ? 'Saving...' : 'Save Employee Activity'}
          color={WORK_COLORS.green}
          disabled={saving || !selectedActivity || (activityClass === 'MAJOR' && Number(value) <= 0) || (activityClass === 'SUB' && !parentSessionId)}
          onPress={saveManualEntry}
        />
      </WorkModal>

      <WorkModal visible={mode === 'time'} title="Correct Work Time" onClose={() => setMode(null)}>
        <Text style={s.modalHelp}>{selectedSession ? employeeName(selectedSession.employee_id) : ''} | {task.job_no || taskTitle(task)}</Text>
        {!!selectedSession?.team_activity_uuid && sessions.filter(item => item.team_activity_uuid === selectedSession.team_activity_uuid).length > 1 && (
          <Text style={s.warningText}>This is a team activity. The same correction will apply to every employee in this group.</Text>
        )}
        <View style={s.dateRow}>
          <ManagerDateField label="Start" value={timeStart} time={timeStartText}
            onTimeChange={setTimeStartText} onPress={() => setDatePickerTarget('editStart')} />
          <ManagerDateField label="End" value={timeEnd} time={timeEndText}
            onTimeChange={setTimeEndText} onPress={() => setDatePickerTarget('editEnd')} />
        </View>
        <ModalField label="Correction Reason" value={remarks} onChangeText={setRemarks}
          placeholder="Why was the original time incorrect?" multiline />
        <ActionButton label={saving ? 'Saving...' : 'Save Time Correction'} color={WORK_COLORS.green}
          disabled={saving || !remarks.trim()} onPress={saveTimeEdit} />
      </WorkModal>

      <WorkModal visible={mode === 'void'} title="Remove Work Time" onClose={() => setMode(null)}>
        <Text style={s.modalHelp}>{selectedSession ? employeeName(selectedSession.employee_id) : ''} | {task.job_no || taskTitle(task)}</Text>
        <Text style={s.warningText}>The entry will remain in audit history. Entries with linked quantity or sub-activities cannot be removed until those records are resolved.</Text>
        {!!selectedSession?.team_activity_uuid && sessions.filter(item => item.team_activity_uuid === selectedSession.team_activity_uuid).length > 1 && (
          <Text style={s.warningText}>This removes the same time from every employee in this team activity.</Text>
        )}
        <ModalField label="Removal Reason" value={remarks} onChangeText={setRemarks}
          placeholder="Why should this time be removed?" multiline />
        <ActionButton label={saving ? 'Removing...' : 'Remove Recorded Time'} color={WORK_COLORS.red}
          disabled={saving || !remarks.trim()} onPress={saveTimeVoid} />
      </WorkModal>

      <DateTimePickerModal
        isVisible={datePickerTarget !== null}
        mode="date"
        display="spinner"
        date={datePickerTarget === 'start' ? manualStart : datePickerTarget === 'end' ? manualEnd
          : datePickerTarget === 'editStart' ? timeStart : timeEnd}
        minimumDate={dayjs().subtract(7, 'day').startOf('day').toDate()}
        maximumDate={new Date()}
        onConfirm={(date) => {
          if (datePickerTarget === 'start') setManualStart(date);
          if (datePickerTarget === 'end') setManualEnd(date);
          if (datePickerTarget === 'editStart') setTimeStart(date);
          if (datePickerTarget === 'editEnd') setTimeEnd(date);
          setDatePickerTarget(null);
        }}
        onCancel={() => setDatePickerTarget(null)}
      />

      <WorkModal
        visible={mode === 'quantity'}
        title="Review Quantity"
        onClose={() => setMode(null)}
      >
        <ModalField
          label="Approved Quantity"
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
        />
        <ModalField
          label="Remarks (optional)"
          value={remarks}
          onChangeText={setRemarks}
          multiline
        />
        <View style={s.modalActions}>
          <View style={{flex: 1}}>
            <ActionButton
              label="Reject"
              color={WORK_COLORS.red}
              disabled={saving}
              onPress={() =>
                selectedQuantity &&
                execute(
                  () =>
                    EmployeeWorkService.decideQuantity(
                      selectedQuantity.quantity_entry_id,
                      'REJECTED',
                      undefined,
                      remarks,
                    ),
                  'Quantity rejected.',
                )
              }
            />
          </View>
          <View style={{flex: 1}}>
            <ActionButton
              label="Approve"
              color={WORK_COLORS.green}
              disabled={saving || Number(value) < 0}
              onPress={() =>
                selectedQuantity &&
                execute(
                  () =>
                    EmployeeWorkService.decideQuantity(
                      selectedQuantity.quantity_entry_id,
                      'APPROVED',
                      Number(value),
                      remarks,
                    ),
                  'Quantity approved.',
                )
              }
            />
          </View>
        </View>
      </WorkModal>

      <WorkModal
        visible={mode === 'validate'}
        title="Complete Team Task"
        onClose={() => setMode(null)}
      >
        <ModalField
          label="Validated Total Output"
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
        />
        <ModalField
          label="Manager Remarks"
          value={remarks}
          onChangeText={setRemarks}
          multiline
        />
        <ActionButton
          label="Validate & Complete"
          color={WORK_COLORS.green}
          disabled={saving || Number(value) < 0}
          onPress={() =>
            execute(
              () =>
                EmployeeWorkService.validateTask(
                  taskId,
                  Number(value),
                  remarks,
                ),
              'Task completed and quantity validated.',
            )
          }
        />
      </WorkModal>

      <WorkModal
        visible={mode === 'assign'}
        title="Add Employee"
        onClose={() => setMode(null)}
      >
        <Text style={s.modalHelp}>
          Choose an employee. Search by name or number to include a helper from another team.
        </Text>
        <ModalField label="Search Employee" value={assignSearch} onChangeText={setAssignSearch}
          placeholder="Name or employee number" />
        {employees
          .filter(
            (employee) =>
              !assignments.some(
                (item) =>
                  Number(item.employee_id) === Number(employee.employee_id) &&
                  !['RELEASED', 'REMOVED', 'FINISHED'].includes(item.status),
              ),
          )
          .map((employee) => (
            <Pressable
              key={employee.employee_id}
              style={s.employeeOption}
              onPress={() =>
                execute(
                  () =>
                    EmployeeWorkService.assignEmployee(taskId, {
                      employee_id: employee.employee_id,
                      role_code: 'OPERATOR',
                    }),
                  'Employee assigned.',
                )
              }
            >
              <Text style={s.employeeOptionName}>
                {employee.first_name} {employee.last_name || ''}
              </Text>
              <Text style={s.employeeOptionNo}>{employee.employee_number}</Text>
            </Pressable>
          ))}
      </WorkModal>

      <WorkModal
        visible={mode === 'release'}
        title="Release Employee"
        onClose={() => setMode(null)}
      >
        <Text style={s.modalHelp}>
          Use this for sickness, leave, or reassignment. It stops this employee's timer and preserves recorded work; the process task stays open until its target is approved.
        </Text>
        <ModalField
          label="Release Reason"
          value={remarks}
          onChangeText={setRemarks}
          multiline
          placeholder="Example: moved to urgent packing task"
        />
        <ActionButton
          label="Release from Task"
          color={WORK_COLORS.red}
          disabled={saving || !remarks.trim()}
          onPress={() =>
            selectedAssignment &&
            execute(
              () =>
                EmployeeWorkService.releaseAssignment(
                  selectedAssignment.work_assignment_id,
                  remarks.trim(),
                ),
              'Employee released and active time closed safely.',
            )
          }
        />
      </WorkModal>
    </WorkScreen>
  );
};

const Section = ({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: React.ReactNode;
}) => (
  <GlassCard>
    <View style={s.sectionHeader}>
      <Text style={s.sectionTitle}>{title}</Text>
      {action && (
        <Pressable onPress={onAction}>
          <Text style={s.sectionAction}>+ {action}</Text>
        </Pressable>
      )}
    </View>
    {children}
  </GlassCard>
);

const Summary = ({label, value}: {label: string; value: number}) => (
  <View style={s.summary}>
    <Text style={s.summaryValue}>{value}</Text>
    <Text style={s.summaryLabel}>{label}</Text>
  </View>
);

const ManagerDateField = ({label, value, time, onTimeChange, onPress}: {
  label: string; value: Date; time: string; onTimeChange: (value: string) => void; onPress: () => void;
}) => (
  <View style={s.dateFieldWrap}>
    <Text style={s.lightLabel}>{label}</Text>
    <Pressable onPress={onPress} style={s.dateField}>
      <Ionicons name="calendar-outline" size={16} color="#4F46E5" />
      <Text style={s.dateFieldText}>{dayjs(value).format('DD MMM YYYY')}</Text>
    </Pressable>
    <TextInput value={time} onChangeText={onTimeChange} keyboardType="numbers-and-punctuation"
      maxLength={5} placeholder="HH:mm" placeholderTextColor="#64748B"
      style={s.typedTime} accessibilityLabel={`${label} time, 24-hour format`} />
  </View>
);

const ModalField = (props: React.ComponentProps<typeof Field>) => (
  <Field
    {...props}
    onLight
    style={[s.modalInput, props.style]}
    placeholderTextColor="#94A3B8"
  />
);

const s = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {fontSize: 19, fontWeight: '900', color: '#FFFFFF'},
  meta: {fontSize: 11, color: 'rgba(255,255,255,0.58)', marginTop: 5},
  product: {fontSize: 13, color: 'rgba(255,255,255,0.82)', marginTop: 12},
  summaryGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 15},
  summary: {
    width: '48%',
    padding: 10,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  summaryValue: {fontSize: 18, fontWeight: '900', color: '#FFFFFF'},
  summaryLabel: {fontSize: 9, color: 'rgba(255,255,255,0.5)', marginTop: 2},
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 11,
  },
  sectionTitle: {fontSize: 15, fontWeight: '900', color: '#FFFFFF'},
  sectionAction: {fontSize: 11, fontWeight: '900', color: WORK_COLORS.cyan},
  lineCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  lineTitle: {fontSize: 12, fontWeight: '800', color: '#FFFFFF'},
  lineMeta: {fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 3},
  miniActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 7,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  timelineDot: {width: 9, height: 9, borderRadius: 99},
  timelineHeading: {flexDirection: 'row', alignItems: 'center', gap: 8},
  durationText: {fontSize: 10, fontWeight: '800', color: '#A7F3D0', marginTop: 4},
  parentText: {fontSize: 10, color: '#C4B5FD', marginTop: 4},
  validationText: {fontSize: 9, color: 'rgba(255,255,255,0.45)', marginTop: 4},
  editTimeLink: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9, alignSelf: 'flex-start'},
  editTimeText: {fontSize: 12, fontWeight: '800', color: WORK_COLORS.cyan},
  removeTimeText: {fontSize: 12, fontWeight: '800', color: '#FDA4AF'},
  timeActions: {flexDirection: 'row', alignItems: 'center', gap: 20},
  correctionText: {fontSize: 10, color: '#FDE68A', marginTop: 5},
  emptyText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.52)',
    paddingVertical: 10,
  },
  modalInput: {
    color: '#172554',
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  modalActions: {flexDirection: 'row', gap: 9},
  modalHelp: {fontSize: 12, color: '#64748B', marginBottom: 10},
  employeeOption: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  employeeOptionName: {fontSize: 13, fontWeight: '900', color: '#172554'},
  employeeOptionNo: {fontSize: 10, color: '#64748B', marginTop: 3},
  lightLabel: {fontSize: 12, fontWeight: '800', color: '#334155'},
  classRow: {flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 14},
  classChoice: {flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF'},
  classChoiceActive: {backgroundColor: '#4F46E5', borderColor: '#4F46E5'},
  classChoiceText: {fontSize: 12, fontWeight: '800', color: '#475569'},
  classChoiceTextActive: {color: '#FFFFFF'},
  lookupList: {maxHeight: 250, marginBottom: 14, gap: 6},
  lookupOption: {padding: 11, borderRadius: 11, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF'},
  lookupOptionActive: {borderColor: '#4F46E5', backgroundColor: '#EEF2FF'},
  lookupTitle: {fontSize: 12, fontWeight: '900', color: '#1E293B'},
  lookupMeta: {fontSize: 10, color: '#64748B', marginTop: 3},
  parentOption: {padding: 10, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', marginTop: 7},
  parentOptionActive: {borderColor: '#0F766E', backgroundColor: '#ECFDF5'},
  parentTitle: {fontSize: 12, fontWeight: '800', color: '#1E293B'},
  parentMeta: {fontSize: 10, color: '#64748B', marginTop: 3},
  warningText: {fontSize: 11, color: '#B45309', marginTop: 7, marginBottom: 14},
  dateRow: {flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 14},
  dateFieldWrap: {flex: 1},
  dateField: {minHeight: 54, marginTop: 7, paddingHorizontal: 9, borderRadius: 11, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', justifyContent: 'center', gap: 3},
  dateFieldText: {fontSize: 10, fontWeight: '700', color: '#334155'},
  typedTime: {minHeight: 48, marginTop: 7, paddingHorizontal: 10, borderRadius: 11, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', color: '#0F172A', fontSize: 15, fontWeight: '700'},
});

export default EmployeeWorkTaskDetail;

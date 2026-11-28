import React, {useEffect, useMemo, useState} from 'react';
import {Alert, Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import * as Location from 'expo-location';
import dayjs from 'dayjs';
import {useEmployeeWork} from '../hooks/useEmployeeWork';
import EmployeeWorkService, {createActionUuid,
  WorkAssignment,
  WorkType,
} from '../services/employeeWorkService';
import PermissionService from '../services/permissionService';
import RecordSubActivitiesModal from '../components/work/RecordSubActivitiesModal';
import {
  ActionButton,
  ChoiceRow,
  EmptyBlock,
  Field,
  formatDuration,
  GlassCard,
  LoadingBlock,
  StatusPill,
  taskTitle,
  WorkModal,
  WorkScreen,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

type ModalMode =
  | 'quantity'
  | 'stop'
  | 'custom'
  | 'switch'
  | 'manual'
  | 'outside'
  | null;
const EmployeeMyWork = () => {
  const {data, loading, saving, refresh, run} = useEmployeeWork();
  const [now, setNow] = useState(Date.now());
  const [mode, setMode] = useState<ModalMode>(null);
  const [selected, setSelected] = useState<WorkAssignment | null>(null);
  const [quantity, setQuantity] = useState('');
  const [remarks, setRemarks] = useState('');
  const [finishAssignment, setFinishAssignment] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customType, setCustomType] = useState<WorkType>('OTHER');
  const [canRecordActivity, setCanRecordActivity] = useState(false);
  const [outsideReason, setOutsideReason] = useState('');

  const visitLocation = async () => {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') throw new Error('Allow location access to record an outside-factory visit.');
    const location = await Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced});
    let address = '';
    try {
      const places = await Location.reverseGeocodeAsync(location.coords);
      const place = places[0];
      address = [place?.name, place?.street, place?.city, place?.region].filter(Boolean).join(', ');
    } catch (_) {
      // Coordinates remain the authoritative location when address lookup is unavailable.
    }
    return {latitude: location.coords.latitude, longitude: location.coords.longitude, address};
  };

  const outsideAction = async (finish: boolean) => {
    try {
      const location = await visitLocation();
      await run(() => finish
        ? EmployeeWorkService.finishOutsideVisit({action_uuid: createActionUuid(), ...location})
        : EmployeeWorkService.startOutsideVisit({action_uuid: createActionUuid(), reason: outsideReason.trim(), ...location}));
      setMode(null);
      setOutsideReason('');
      Alert.alert('Saved', finish ? 'Outside visit finished.' : 'Outside visit started. Your previous timer was stopped.');
    } catch (error: any) {
      Alert.alert('Outside visit not saved', error?.message || 'Location or connection is unavailable.');
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    PermissionService.loadEmployeeAccess()
      .then(() => {
        if (mounted) setCanRecordActivity(PermissionService.canAccessEmployeeTeamActivityRecord());
      })
      .catch(() => {
        if (mounted) setCanRecordActivity(false);
      });
    return () => { mounted = false; };
  }, []);

  const active = data?.active_session;
  const activeSeconds = useMemo(() => {
    if (!active) return 0;
    return (
      (active.duration_seconds || 0) +
      Math.max(
        0,
        Math.floor((now - new Date(active.started_at).getTime()) / 1000),
      )
    );
  }, [active, now]);

  const execute = async (action: () => Promise<unknown>, success: string) => {
    try {
      await run(action);
      setMode(null);
      setQuantity('');
      setRemarks('');
      Alert.alert('Saved', success);
    } catch (error: any) {
      Alert.alert('Unable to continue', error?.message || 'Please try again.');
    }
  };

  const startAssignment = (assignment: WorkAssignment) => {
    if (active && active.work_assignment_id !== assignment.work_assignment_id) {
      setSelected(assignment);
      setMode('switch');
      return;
    }
    execute(
      () => EmployeeWorkService.start(assignment.work_assignment_id),
      'Work timer started.',
    );
  };

  const openSwitchWork = (target: WorkAssignment | null = null) => {
    setSelected(target);
    setRemarks('');
    setMode('switch');
  };

  const openManualActivity = (assignment: WorkAssignment) => {
    setSelected(assignment);
    setMode('manual');
  };

  if (loading) {
    return (
      <WorkScreen title="My Work" subtitle="Simple time and quantity capture">
        <LoadingBlock />
      </WorkScreen>
    );
  }

  return (
    <WorkScreen
      title="My Work"
      subtitle="One active timer at a time"
      right={
        <Pressable onPress={refresh} style={s.refreshButton}>
          <Ionicons name="refresh" size={21} color="#FFFFFF" />
        </Pressable>
      }
    >
      <GlassCard
        style={[
          s.activeCard,
          {borderColor: active ? WORK_COLORS.cyan : WORK_COLORS.border},
        ]}
      >
        <View style={s.rowBetween}>
          <View style={{flex: 1}}>
            <Text style={s.eyebrow}>
              {active?.activity_type === 'WORK' ? 'NOW WORKING' : active?.activity_type === 'OUTSIDE_FACTORY' ? 'OUTSIDE FACTORY' : active ? 'WORK PAUSED' : 'TIMER READY'}
            </Text>
            <Text style={s.activeTitle}>
              {active?.activity_type === 'OUTSIDE_FACTORY' ? 'Outside-factory visit' : active ? taskTitle(active.task) : 'No active timer'}
            </Text>
          </View>
          <StatusPill value={active?.activity_type || 'READY'} />
        </View>
        <Text style={s.timer}>{formatDuration(activeSeconds)}</Text>
        {active?.activity_type === 'WORK' ? (
          <>
            <View style={s.buttonGrid}>
              <ActionButton
                label="Tea"
                icon="cafe-outline"
                compact
                color="#D97706"
                disabled={saving}
                onPress={() =>
                  execute(
                    () => EmployeeWorkService.startBreak('TEA_BREAK'),
                    'Tea break started.',
                  )
                }
              />
              <ActionButton
                label="Lunch"
                icon="restaurant-outline"
                compact
                color="#EA580C"
                disabled={saving}
                onPress={() =>
                  execute(
                    () => EmployeeWorkService.startBreak('LUNCH_BREAK'),
                    'Lunch break started.',
                  )
                }
              />
              <ActionButton
                label="Waiting"
                icon="hourglass-outline"
                compact
                color="#64748B"
                disabled={saving}
                onPress={() =>
                  execute(
                    () => EmployeeWorkService.startBreak('WAITING'),
                    'Waiting time started.',
                  )
                }
              />
              <ActionButton
                label={active.task?.work_type === 'PRODUCTION' ? 'Finish My Work' : 'Stop for Now'}
                icon="stop-circle-outline"
                compact
                color={WORK_COLORS.red}
                disabled={saving}
                onPress={() => setMode('stop')}
              />
            </View>
            {data?.assignments?.some((item) => item.work_assignment_id !== active.work_assignment_id && item.approval_status === 'APPROVED') && (
              <ActionButton
                label="Switch Work"
                icon="swap-horizontal"
                compact
                color={WORK_COLORS.violet}
                disabled={saving}
                onPress={() => openSwitchWork()}
              />
            )}
          </>
        ) : active?.activity_type === 'OUTSIDE_FACTORY' ? (
          <ActionButton label="Finish Outside Visit" icon="location-outline" color={WORK_COLORS.green} disabled={saving} onPress={() => outsideAction(true)} />
        ) : active ? (
          <>
            <ActionButton
              label="Resume Work"
              icon="play"
              color={WORK_COLORS.green}
              disabled={saving || !active.work_assignment_id}
              onPress={() =>
                execute(
                  () => EmployeeWorkService.resume(Number(active.work_assignment_id)),
                  'Work resumed.',
                )
              }
            />
            {data?.assignments?.some((item) => item.work_assignment_id !== active.work_assignment_id && item.approval_status === 'APPROVED') && (
              <ActionButton label="Switch Work" icon="swap-horizontal" compact color={WORK_COLORS.violet} disabled={saving} onPress={() => openSwitchWork()} />
            )}
            {active.task?.work_type === 'PRODUCTION' && (
              <ActionButton label="Finish My Work" icon="stop-circle-outline" compact color={WORK_COLORS.red} disabled={saving} onPress={() => setMode('stop')} />
            )}
          </>
        ) : null}
      </GlassCard>

      {active?.activity_type !== 'OUTSIDE_FACTORY' && data?.assignments?.some(item => item.task?.work_type === 'PRODUCTION') && <GlassCard>
        <Text style={s.modalHint}>Leaving the factory? Capture the visit separately from material receipt.</Text>
        <ActionButton label="Start Outside Visit" icon="navigate-outline" color={WORK_COLORS.cyan} disabled={saving} onPress={() => setMode('outside')} />
      </GlassCard>}

      <View style={s.sectionHeader}>
        <Text style={s.sectionTitle}>Assigned Tasks</Text>
        <Pressable onPress={() => setMode('custom')} style={s.customButton}>
          <Ionicons name="add" size={17} color="#FFFFFF" />
          <Text style={s.customLabel}>Unlisted Work</Text>
        </Pressable>
      </View>

      {!data?.assignments?.length ? (
        <EmptyBlock message="No work assigned now" />
      ) : (
        data.assignments.map((assignment) => (
          <GlassCard key={assignment.work_assignment_id}>
            <View style={s.rowBetween}>
              <Text style={[s.cardTitle, {flex: 1}]}>
                {taskTitle(assignment.task)}
              </Text>
              <StatusPill value={assignment.approval_status} />
            </View>
            <Text style={s.meta}>
              {[
                assignment.task?.process_level ? `Process level ${assignment.task.process_level}` : null,
                assignment.role_code,
              ]
                .filter(Boolean)
                .join('  |  ')}
            </Text>
            <View style={s.assignmentDetails}>
              <View style={s.identityRow}>
                {!!assignment.task?.job_card_id && (
                  <>
                    <AssignmentDetail label="Job Card" value={assignment.job_no || 'Not available'} highlight />
                    <AssignmentDetail label="Batch" value={assignment.batch_no || 'Not available'} />
                  </>
                )}
                <AssignmentDetail
                  label="Assigned"
                  value={assignment.assigned_at && dayjs(assignment.assigned_at).isValid()
                    ? dayjs(assignment.assigned_at).format('DD MMM YY')
                    : 'Not available'}
                />
              </View>
              {!!assignment.task?.job_card_id && (
                <AssignmentDetail label="Product" value={assignment.product_name || 'Not available'} />
              )}
            </View>
            {!!assignment.task?.job_card_id && assignment.task.work_type !== 'PRODUCTION' && Number(assignment.task.target_qty || 0) > 0 && (
              <View style={s.targetRow}>
                <Text style={s.targetText}>Process target: {Number(assignment.task.target_qty)}</Text>
                <Text style={s.targetText}>Team approved: {Number(assignment.task_approved_qty || 0)}</Text>
                <Text style={s.remainingText}>Remaining: {Number(assignment.task_remaining_qty || 0)}</Text>
              </View>
            )}
            <View style={s.metrics}>
              <Metric
                label="My Time"
                value={formatDuration(assignment.work_seconds || 0)}
              />
              {assignment.task?.work_type !== 'PRODUCTION' && <Metric label="Claimed" value={String(assignment.claimed_qty || 0)} />}
              {assignment.task?.work_type !== 'PRODUCTION' && <Metric label="Approved" value={String(assignment.approved_qty || 0)} />}
            </View>
            <View style={s.actions}>
              <View style={{flex: 1}}>
                <ActionButton
                  label={active ? 'Switch Here' : 'Start Work'}
                  icon={active ? 'swap-horizontal' : 'play'}
                  compact
                  disabled={
                    saving ||
                    assignment.approval_status !== 'APPROVED' ||
                    active?.work_assignment_id === assignment.work_assignment_id
                  }
                  color={WORK_COLORS.green}
                  onPress={() => active ? openSwitchWork(assignment) : startAssignment(assignment)}
                />
              </View>
              {canRecordActivity && !!assignment.task?.job_card_id && assignment.approval_status === 'APPROVED' && (
                <View style={{flex: 1}}>
                  <ActionButton
                    label="Record Activity"
                    icon="create-outline"
                    compact
                    disabled={saving}
                    color="#7C3AED"
                    onPress={() => openManualActivity(assignment)}
                  />
                </View>
              )}
            </View>
            {assignment.task?.work_type !== 'PRODUCTION' && <Pressable
              style={s.quantityLink}
              onPress={() => {
                setSelected(assignment);
                setMode('quantity');
              }}
            >
              <Ionicons name="calculator-outline" size={15} color="#C4B5FD" />
              <Text style={s.quantityLinkText}>Timer quantity only</Text>
            </Pressable>}
          </GlassCard>
        ))
      )}

      <RecordSubActivitiesModal
        visible={mode === 'manual'}
        assignment={selected}
        onClose={() => setMode(null)}
        onSave={async activities => {
          if (!selected) return;
          await run(() => EmployeeWorkService.recordAssignedSubActivities(
            selected.work_assignment_id,
            activities,
          ));
          setMode(null);
          Alert.alert('Saved', `${activities.length} sub activit${activities.length === 1 ? 'y' : 'ies'} recorded.`);
        }}
      />

      <WorkModal
        visible={mode === 'outside'}
        title="Outside Factory"
        onClose={() => setMode(null)}
      >
        <Text style={s.modalHint}>This stops your current work timer. Record quantity separately before leaving. Your current location and time will be saved.</Text>
        <Field label="Reason for visit" value={outsideReason} onChangeText={setOutsideReason} multiline placeholder="Example: purchasing a missing raw material" />
        <ActionButton label="Capture Location and Start" icon="location-outline" disabled={saving || !outsideReason.trim()} onPress={() => outsideAction(false)} />
      </WorkModal>

      <WorkModal
        visible={mode === 'quantity'}
        title="Enter Completed Quantity"
        onClose={() => setMode(null)}
      >
        <ModalField
          label="Quantity"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          placeholder="Example: 500"
        />
        <ActionButton
          label="Submit for Approval"
          disabled={saving || Number(quantity) <= 0}
          onPress={() =>
            selected &&
            execute(
              () =>
                EmployeeWorkService.submitQuantity(
                  selected.work_assignment_id,
                  Number(quantity),
                  active?.work_session_id,
                ),
              'Quantity sent to your manager.',
            )
          }
        />
      </WorkModal>

      <WorkModal
        visible={mode === 'stop'}
        title={active?.task?.work_type === 'PRODUCTION' ? 'Finish Production Work' : 'Stop Timer for Now'}
        onClose={() => setMode(null)}
      >
        <Text style={s.modalHint}>{active?.task?.work_type === 'PRODUCTION'
          ? 'Your timer and assignment will close. The manager reviews everyone\'s time and enters the final job-card quantity.'
          : 'Your assignment stays open. Your manager will review submitted quantity; a job-card task becomes ready only when its target is approved.'}</Text>
        {active?.task?.work_type !== 'PRODUCTION' && <ModalField
          label="Completed Quantity (optional)"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
        />}
        <ModalField
          label="Remarks (optional)"
          value={remarks}
          onChangeText={setRemarks}
          multiline
        />
        {!active?.task?.job_card_id && <View style={s.switchRow}>
          <Text style={s.modalLabel}>Complete unlisted assignment</Text>
          <Switch value={finishAssignment} onValueChange={setFinishAssignment} />
        </View>}
        <ActionButton
          label={active?.task?.work_type === 'PRODUCTION' ? 'Finish My Work' : 'Stop Timer'}
          color={WORK_COLORS.red}
          disabled={saving}
          onPress={() =>
            execute(
              () =>
                EmployeeWorkService.stop({
                  completed_qty: active?.task?.work_type === 'PRODUCTION' ? undefined : quantity ? Number(quantity) : undefined,
                  finish_assignment: active?.task?.work_type === 'PRODUCTION' || (!active?.task?.job_card_id && finishAssignment),
                  remarks,
                }),
              active?.task?.work_type === 'PRODUCTION' ? 'Your production assignment is finished.' : 'Timer stopped successfully.',
            )
          }
        />
      </WorkModal>

      <WorkModal
        visible={mode === 'switch'}
        title="Switch Work"
        onClose={() => setMode(null)}
        footer={<ActionButton
          label="Switch Timer"
          disabled={saving || !selected || !remarks.trim()}
          onPress={() =>
            selected &&
            execute(
              () => EmployeeWorkService.switchWork(selected.work_assignment_id, remarks.trim()),
              'Work switched successfully.',
            )
          }
        />}
      >
        <Text style={s.modalLabel}>Switch To</Text>
        {data?.assignments?.filter((item) =>
          item.work_assignment_id !== active?.work_assignment_id &&
          item.approval_status === 'APPROVED',
        ).map((item) => <Pressable
          key={item.work_assignment_id}
          onPress={() => setSelected(item)}
          style={[s.parentOption, selected?.work_assignment_id === item.work_assignment_id && s.parentOptionActive]}
        >
          <Text style={s.parentTitle}>{taskTitle(item.task)}</Text>
          {!!item.job_no && <Text style={s.parentMeta}>Job Card: {item.job_no}{item.batch_no ? ` | Batch: ${item.batch_no}` : ''}</Text>}
          <Text style={s.parentProduct}>Product: {item.product_name || item.task?.product_name || 'Not available'}</Text>
        </Pressable>)}
        <Text style={s.modalHint}>
          Why are you changing from the current task?
        </Text>
        <ModalField
          label="Reason"
          value={remarks}
          onChangeText={setRemarks}
          multiline
          placeholder="Example: urgent packing work"
        />
      </WorkModal>

      <WorkModal
        visible={mode === 'custom'}
        title="Add Unlisted Work"
        onClose={() => setMode(null)}
      >
        <ModalField
          label="Work Name"
          value={customName}
          onChangeText={setCustomName}
          placeholder="Describe the work"
        />
        <Text style={s.modalLabel}>Work Area</Text>
        <View style={{marginTop: 8}}>
          <ChoiceRow
            options={['PRODUCTION', 'PACKING', 'OTHER']}
            value={customType}
            onChange={(value) => setCustomType(value as WorkType)}
          />
        </View>
        <ModalField
          label="Remarks (optional)"
          value={remarks}
          onChangeText={setRemarks}
          multiline
        />
        <ActionButton
          label="Send for Approval"
          disabled={saving || !customName.trim()}
          onPress={() =>
            execute(
              () =>
                EmployeeWorkService.createCustomTask({
                  custom_work_name: customName.trim(),
                  work_type: customType,
                  remarks,
                }),
              'Unlisted work sent for manager approval.',
            )
          }
        />
      </WorkModal>
    </WorkScreen>
  );
};

const Metric = ({label, value}: {label: string; value: string}) => (
  <View style={s.metric}>
    <Text style={s.metricValue}>{value}</Text>
    <Text style={s.metricLabel}>{label}</Text>
  </View>
);

const AssignmentDetail = ({label, value, highlight = false}: {label: string; value: string; highlight?: boolean}) => (
  <View style={s.assignmentDetail}>
    <Text style={s.assignmentDetailLabel}>{label}</Text>
    <Text style={[s.assignmentDetailValue, highlight && s.assignmentDetailHighlight]}>{value}</Text>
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
  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeCard: {backgroundColor: 'rgba(13,148,136,0.13)'},
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
    color: WORK_COLORS.cyan,
  },
  activeTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: '#FFFFFF',
    marginTop: 4,
  },
  timer: {
    fontSize: 38,
    lineHeight: 46,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#FFFFFF',
    textAlign: 'center',
    marginVertical: 18,
  },
  buttonGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  sectionTitle: {fontSize: 17, fontWeight: '900', color: '#FFFFFF'},
  customButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(167,139,250,0.25)',
  },
  customLabel: {fontSize: 11, fontWeight: '800', color: '#FFFFFF'},
  cardTitle: {fontSize: 16, fontWeight: '900', color: '#FFFFFF'},
  meta: {fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 7},
  assignmentDetails: {gap: 9, marginTop: 13, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.17)', backgroundColor: 'rgba(255,255,255,0.06)'},
  identityRow: {flexDirection: 'row', gap: 6},
  assignmentDetail: {flex: 1, minWidth: 0},
  assignmentDetailLabel: {fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.58)', textTransform: 'uppercase', letterSpacing: 0.7},
  assignmentDetailValue: {fontSize: 13, fontWeight: '700', color: '#F8FAFC', marginTop: 3},
  assignmentDetailHighlight: {fontSize: 13, fontWeight: '900', color: '#A5F3FC'},
  targetRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12},
  targetText: {fontSize: 11, fontWeight: '700', color: '#E0F2FE', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(34,211,238,0.11)'},
  remainingText: {fontSize: 11, fontWeight: '800', color: '#A7F3D0', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(16,185,129,0.13)'},
  metrics: {flexDirection: 'row', marginVertical: 14, gap: 8},
  metric: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  metricValue: {fontSize: 13, fontWeight: '900', color: '#FFFFFF'},
  metricLabel: {fontSize: 9, color: 'rgba(255,255,255,0.55)', marginTop: 3},
  actions: {flexDirection: 'row', gap: 8},
  quantityLink: {alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12},
  quantityLinkText: {fontSize: 10, fontWeight: '700', color: '#C4B5FD'},
  modalInput: {
    color: '#172554',
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  modalLabel: {fontSize: 12, fontWeight: '800', color: '#334155'},
  modalHint: {fontSize: 13, color: '#64748B', marginBottom: 12},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  parentOption: {padding: 10, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0'},
  parentOptionActive: {borderColor: '#0F766E', backgroundColor: '#ECFDF5'},
  parentTitle: {fontSize: 12, fontWeight: '800', color: '#1E293B'},
  parentMeta: {fontSize: 11, color: '#475569', marginTop: 4},
  parentProduct: {fontSize: 12, fontWeight: '700', color: '#0F766E', marginTop: 4},
});

export default EmployeeMyWork;

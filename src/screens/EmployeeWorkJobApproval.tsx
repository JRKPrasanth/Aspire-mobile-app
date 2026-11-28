import React, {useCallback, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import EmployeeWorkService, {createActionUuid, JobApprovalReview, StockLocationOptions} from '../services/employeeWorkService';
import {ActionButton, Field, formatDuration, GlassCard, StatusPill, WorkScreen, WORK_COLORS} from '../components/work/WorkTrackingUi';

const EmployeeWorkJobApproval = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const jobCardId = Number(route.params?.jobCardId);
  const [review, setReview] = useState<JobApprovalReview | null>(null);
  const [remarks, setRemarks] = useState('');
  const [productionQty, setProductionQty] = useState('');
  const [locations, setLocations] = useState<StockLocationOptions | null>(null);
  const [storeId, setStoreId] = useState<number | null>(null);
  const [locatorId, setLocatorId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const approvalUuid = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const nextReview = await EmployeeWorkService.getValidationJobCard(jobCardId);
      setReview(nextReview);
      setLocations(nextReview.workflow === 'PRODUCTION' ? null : await EmployeeWorkService.getStockLocations());
    } catch (error: any) {
      Alert.alert('Unable to review job card', error?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [jobCardId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const approve = () => {
    if (!review?.can_approve || saving) return;
    const production = review.workflow === 'PRODUCTION';
    const finalQty = Number(productionQty);
    if (production && (!Number.isFinite(finalQty) || finalQty <= 0 || finalQty > Number(review.job.job_adjusted_qty))) {
      Alert.alert('Check final quantity', `Enter a quantity greater than zero and no more than ${review.job.job_adjusted_qty}.`);
      return;
    }
    if (!production && (!storeId || !locatorId)) {
      Alert.alert('Select stock location', 'Choose a production store and its locator before approving the final batch.');
      return;
    }
    Alert.alert(
      production ? 'Approve production work?' : 'Approve job-card batch?',
      production ? 'Confirm employee time and output. This job card will be ready for QA submission.' : `Approve ${review.pending_task_count} process task(s) together? Unfinished quantity will remain available for the next batch.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Approve batch', onPress: async () => {
          setSaving(true);
          approvalUuid.current ||= createActionUuid();
          try {
            const result = await EmployeeWorkService.approveJobCard(jobCardId, approvalUuid.current, storeId ?? undefined, locatorId ?? undefined, remarks.trim(), production ? finalQty : undefined);
            approvalUuid.current = null;
            Alert.alert(production ? 'Production approved' : 'Batch approved', production ? 'Employee work is approved. Submit the job card to QA next.' : `${result.approved_task_count} process task(s) approved. Remaining job quantity stays open.`, [
              {text: 'Back to queue', onPress: () => navigation.goBack()},
            ]);
          } catch (error: any) {
            Alert.alert('Approval not completed', error?.message || 'Please try again.');
            load();
          } finally {
            setSaving(false);
          }
        }},
      ],
    );
  };

  return <WorkScreen title="Job Card Approval" subtitle={review?.workflow === 'PRODUCTION' ? 'Production work and QA handoff' : 'One decision for the current process batch'}>
    {loading ? <ActivityIndicator color="#FFFFFF" size="large" style={s.loading} /> : review && <>
      <GlassCard>
        <Text style={s.title}>{review.job.job_no}</Text>
        <Text style={s.sub}>{[review.job.batch_no, review.job.product_name].filter(Boolean).join('  |  ')}</Text>
        <Text style={s.quantity}>Job quantity: {Number(review.job.job_adjusted_qty || 0)}</Text>
        <Text style={s.quantity}>Tasks in this approval: {review.pending_task_count}</Text>
      </GlassCard>
      {review.workflow === 'PRODUCTION' && <GlassCard>
        <Text style={s.heading}>EMPLOYEE WORK TIME</Text>
        {(review.employee_times || []).map(employee => (
          <View key={employee.employee_id} style={s.row}>
            <Text style={[s.sub, {flex: 1}]}>{employee.first_name} {employee.last_name || ''} ({employee.employee_number})</Text>
            <Text style={s.quantity}>{formatDuration(Number(employee.work_seconds || 0))}</Text>
          </View>
        ))}
        {!review.employee_times?.length && <Text style={s.sub}>No completed work timer yet.</Text>}
        <Text style={s.sub}>Open the task below to review or correct individual time entries.</Text>
      </GlassCard>}
      <Text style={s.heading}>{review.workflow === 'PRODUCTION' ? 'PRODUCTION OUTPUT' : 'PROCESS PROGRESS'}</Text>
      {review.processes.map((process) => <GlassCard key={process.process_level}>
        <View style={s.row}>
          <Text style={s.processTitle}>{process.process_level}  {process.process_name || ''}</Text>
          <StatusPill value={process.pending_tasks.length ? 'VALIDATION' : 'READY'} />
        </View>
        {Number(process.completed_qty) > 0 && (
          <Text style={s.quantity}>Previously approved: {Number(process.completed_qty)}</Text>
        )}
        {review.workflow !== 'PRODUCTION' && <>
          <Text style={s.quantity}>This batch: {Number(process.pending_qty)}</Text>
          <Text style={s.quantity}>Remaining after approval: {Math.max(0, Number(process.remaining_qty) - Number(process.pending_qty))}</Text>
        </>}
        {process.pending_tasks.map((task) => <Pressable key={task.work_task_id} style={s.task} onPress={() => navigation.navigate('EmployeeWorkTaskDetail', {taskId: task.work_task_id})}>
          <Text style={s.taskText}>Task #{task.work_task_id}  •  {task.process_name || process.process_name}</Text>
          <Text style={s.sub}>{review.workflow === 'PRODUCTION'
            ? `Recorded work time: ${formatDuration(task.work_seconds || 0)}  |  ${task.status}`
            : `Target ${Number(task.target_qty)}  |  Approved employee qty ${Number(task.approved_employee_qty)}  |  ${task.status}`}</Text>
          {task.blockers.map((reason) => <Text key={reason} style={s.blocker}>• {reason}</Text>)}
          <Text style={s.link}>View employee quantities and time  ›</Text>
        </Pressable>)}
      </GlassCard>)}
      {!!review.blockers.length && <GlassCard>
        <Text style={s.heading}>APPROVAL BLOCKERS</Text>
        {review.blockers.map((reason, index) => <Text key={`${index}-${reason}`} style={s.blocker}>• {reason}</Text>)}
      </GlassCard>}
      {review.can_approve && <GlassCard>
        {review.workflow === 'PRODUCTION' && <>
          <Text style={s.heading}>MANAGER FINAL OUTPUT</Text>
          <Field label="Final Produced Quantity" value={productionQty} onChangeText={setProductionQty} keyboardType="decimal-pad" placeholder={`Maximum ${review.job.job_adjusted_qty}`} />
          <Text style={s.sub}>Employees record time only. Confirm total job-card output here.</Text>
        </>}
        {review.workflow !== 'PRODUCTION' && <>
        <Text style={s.heading}>STORE MOVE DESTINATION</Text>
        <Text style={s.sub}>Production store</Text>
        <View style={s.choiceRow}>
          {locations?.stores.map(store => <Pressable key={store.subinventory_id}
            onPress={() => { setStoreId(store.subinventory_id); setLocatorId(null); }}
            style={[s.choice, storeId === store.subinventory_id && s.choiceSelected]}>
            <Text style={s.choiceText}>{store.subinventory_name}</Text>
          </Pressable>)}
        </View>
        <Text style={s.sub}>Locator</Text>
        <View style={s.choiceRow}>
          {locations?.locators.filter(locator => locator.subinventory_id === storeId).map(locator => <Pressable key={locator.sublocator_id}
            onPress={() => setLocatorId(locator.sublocator_id)}
            style={[s.choice, locatorId === locator.sublocator_id && s.choiceSelected]}>
            <Text style={s.choiceText}>{locator.locator_name || locator.locator_code}</Text>
          </Pressable>)}
        </View>
        </>}
        <Field label="Manager remarks (optional)" value={remarks} onChangeText={setRemarks} multiline placeholder="Batch review notes" />
        <ActionButton label={saving ? 'Approving...' : review.workflow === 'PRODUCTION' ? 'Confirm Time and Quantity' : 'Approve and Move to Store'} icon="shield-checkmark-outline" color={WORK_COLORS.green} disabled={saving || (review.workflow !== 'PRODUCTION' && (!storeId || !locatorId))} onPress={approve} />
      </GlassCard>}
    </>}
  </WorkScreen>;
};

const s = StyleSheet.create({
  loading: {marginTop: 60},
  title: {fontSize: 21, fontWeight: '900', color: '#FFFFFF'},
  heading: {color: '#A7F3D0', fontWeight: '900', fontSize: 12, marginVertical: 10},
  processTitle: {color: '#FFFFFF', fontWeight: '900', fontSize: 15, flex: 1},
  sub: {color: 'rgba(255,255,255,0.65)', fontSize: 12, marginTop: 5},
  quantity: {color: '#FFFFFF', fontSize: 13, marginTop: 8},
  row: {flexDirection: 'row', alignItems: 'center', gap: 8},
  task: {borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingTop: 11, marginTop: 11},
  taskText: {color: '#FFFFFF', fontSize: 13, fontWeight: '800'},
  blocker: {color: '#FDA4AF', fontSize: 12, marginTop: 6},
  link: {color: WORK_COLORS.cyan, fontSize: 12, fontWeight: '700', marginTop: 7},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 7, marginBottom: 13},
  choice: {borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: 'rgba(255,255,255,0.08)'},
  choiceSelected: {borderColor: WORK_COLORS.cyan, backgroundColor: 'rgba(34,211,238,0.22)'},
  choiceText: {color: '#FFFFFF', fontSize: 12, fontWeight: '700'},
});

export default EmployeeWorkJobApproval;

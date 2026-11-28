import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {Ionicons} from '@expo/vector-icons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import {withWorkTime} from '../components/work/workTimeInput';
import EmployeeWorkService, {
  EmployeeOption,
  JobCardOption,
  JobProcessOption,
  MachineOption,
  PlanningTask,
  ProcessTaskDraft,
  WorkType,
} from '../services/employeeWorkService';
import {
  ActionButton,
  Field,
  GlassCard,
  WorkScreen,
  WorkModal,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

type SelectedEmployee = EmployeeOption & {role_code: string};
type ProcessDraft = {
  process_level: string;
  process_lookup_line_id: number;
  machine_id: number | null;
  calibration_checked_by: number | null;
  target_qty: string;
  planned_started_at: Date | null;
  planned_ended_at: Date | null;
  planned_start_time: string;
  planned_end_time: string;
  employees: SelectedEmployee[];
};

const formatDateTime = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`;
};

const displayTime = (value?: string | null, fallback = 'Not set') => value
  ? new Date(value.replace(' ', 'T')).toLocaleString('en-IN', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'})
  : fallback;

const EmployeeWorkTaskCreate = () => {
  const navigation = useNavigation<any>();
  const jobRequest = useRef(0);
  const workType: WorkType = 'PACKING';
  const [search, setSearch] = useState('');
  const [jobPickerOpen, setJobPickerOpen] = useState(false);
  const [jobCards, setJobCards] = useState<JobCardOption[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobCardOption | null>(null);
  const [availableProcesses, setAvailableProcesses] = useState<JobProcessOption[]>([]);
  const [machines, setMachines] = useState<MachineOption[]>([]);
  const [calibrationCheckers, setCalibrationCheckers] = useState<EmployeeOption[]>([]);
  const [planningTasks, setPlanningTasks] = useState<PlanningTask[]>([]);
  const [planningHasMore, setPlanningHasMore] = useState(false);
  const [planningLoading, setPlanningLoading] = useState(false);
  const [planningError, setPlanningError] = useState('');
  const [optionPicker, setOptionPicker] = useState<{level: string; kind: 'machine' | 'checker'} | null>(null);
  const [optionSearch, setOptionSearch] = useState('');
  const [drafts, setDrafts] = useState<ProcessDraft[]>([]);
  const [activeLevel, setActiveLevel] = useState<string | null>(null);
  const [employeePickerLevel, setEmployeePickerLevel] = useState<string | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [expandedEmployeeId, setExpandedEmployeeId] = useState<number | null>(null);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingProcesses, setLoadingProcesses] = useState(false);
  const [saving, setSaving] = useState(false);
  const [datePicker, setDatePicker] = useState<{level: string; field: 'planned_started_at' | 'planned_ended_at'} | null>(null);

  const employeePickerDraft = drafts.find(draft => draft.process_level === employeePickerLevel);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const employeeStartDate = employeePickerDraft?.planned_started_at
    ? withWorkTime(employeePickerDraft.planned_started_at, employeePickerDraft.planned_start_time)
    : null;
  const employeeEndDate = employeePickerDraft?.planned_ended_at
    ? withWorkTime(employeePickerDraft.planned_ended_at, employeePickerDraft.planned_end_time)
    : null;
  const employeePlannedStart = formatDateTime(employeeStartDate || todayStart);
  const employeePlannedEnd = employeeEndDate ? formatDateTime(employeeEndDate) : undefined;

  useEffect(() => {
    if (!employeePickerLevel) return;
    let active = true;
    setLoadingEmployees(true);
    setEmployees([]);
    const timer = setTimeout(() => {
      EmployeeWorkService.getEmployees(
        workType,
        employeeSearch.trim(),
        employeePickerLevel === 'FINALPROCESS' ? 'FINALPROCESS' : undefined,
        employeePlannedStart,
        employeePlannedEnd,
      )
        .then(items => active && setEmployees(items))
        .catch((error: any) => active && Alert.alert('Unable to load employees', error?.message || 'Please try again.'))
        .finally(() => active && setLoadingEmployees(false));
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [workType, employeeSearch, employeePickerLevel, employeePlannedStart, employeePlannedEnd]);

  useEffect(() => {
    if (!jobPickerOpen) return;
    let active = true;
    setLoading(true);
    setJobCards([]);
    const timer = setTimeout(() => {
      EmployeeWorkService.getJobCards(workType, search)
        .then(items => active && setJobCards(items.filter(job => !job.work_type || job.work_type === workType)))
        .catch((error: any) => {
          if (active) {
            setJobCards([]);
            Alert.alert('Unable to load job cards', error?.message || 'Please try again.');
          }
        })
        .finally(() => active && setLoading(false));
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [workType, search, jobPickerOpen]);

  const selectJob = async (job: JobCardOption) => {
    const requestId = ++jobRequest.current;
    setSelectedJob(job);
    setJobPickerOpen(false);
    setSearch('');
    setAvailableProcesses([]);
    setMachines([]);
    setCalibrationCheckers([]);
    setPlanningTasks([]);
    setPlanningError('');
    setPlanningLoading(true);
    setDrafts([]);
    setActiveLevel(null);
    setLoadingProcesses(true);
    EmployeeWorkService.getJobPlanningOverview(job.w_jobs_hdr_id)
      .then(overview => {
        if (jobRequest.current !== requestId) return;
        setPlanningTasks(overview.tasks || []);
        setPlanningHasMore(overview.has_more);
      })
      .catch((error: any) => {
        if (jobRequest.current === requestId) setPlanningError(error?.message || 'Could not load existing work.');
      })
      .finally(() => {
        if (jobRequest.current === requestId) setPlanningLoading(false);
      });
    try {
      const choices = await EmployeeWorkService.getJobCardProcesses(job.w_jobs_hdr_id);
      if (jobRequest.current !== requestId) return;
      setAvailableProcesses(choices.processes);
      setMachines(choices.machines || []);
      setCalibrationCheckers(choices.calibration_checkers || []);
      if (!choices.processes.length) {
        Alert.alert('No unfinished processes', 'All process quantities are complete, or this job card has no process levels.');
      } else if (!choices.machines?.length) {
        Alert.alert('No eligible machines', 'No active machines, including MANUAL, are mapped to this product type. Ask an administrator to update the machine mapping.');
      }
    } catch (error: any) {
      if (jobRequest.current === requestId) Alert.alert('Unable to load processes', error?.message || 'Please try again.');
    } finally {
      if (jobRequest.current === requestId) setLoadingProcesses(false);
    }
  };

  const addProcess = (process: JobProcessOption) => {
    if (!process.process_lookup_line_id) {
      return Alert.alert('Process setup needed', `No active PROCESS_NAME lookup matches ${process.process_name || process.process_level}. Ask an administrator to add the matching lookup before assigning this process.`);
    }
    setDrafts(current => [...current, {
      process_level: process.process_level,
      process_lookup_line_id: process.process_lookup_line_id!,
      machine_id: null,
      calibration_checked_by: null,
      target_qty: String(process.remaining_qty),
      planned_started_at: null,
      planned_ended_at: null,
      planned_start_time: '09:00',
      planned_end_time: '10:00',
      employees: [],
    }]);
    setActiveLevel(process.process_level);
    setEmployeeSearch('');
  };

  const updateDraft = (level: string, change: Partial<ProcessDraft>) =>
    setDrafts(current => current.map(draft =>
      draft.process_level === level ? {...draft, ...change} : draft,
    ));

  const toggleEmployee = (draft: ProcessDraft, employee: EmployeeOption) => {
    const selected = draft.employees.some(item => item.employee_id === employee.employee_id);
    updateDraft(draft.process_level, {employees: selected
      ? draft.employees.filter(item => item.employee_id !== employee.employee_id)
      : [...draft.employees, {...employee, role_code: 'OPERATOR'}]});
  };

  const changeRole = (draft: ProcessDraft, employeeId: number, role: string) =>
    updateDraft(draft.process_level, {employees: draft.employees.map(item =>
      item.employee_id === employeeId ? {...item, role_code: role} : item,
    )});

  const createTasks = async (job: JobCardOption, selectedDrafts: ProcessDraft[]) => {
    setSaving(true);
    try {
      const tasks = await EmployeeWorkService.createProcessTasks({
        job_card_id: job.w_jobs_hdr_id,
        work_type: workType,
        processes: selectedDrafts.map((draft): ProcessTaskDraft => ({
          process_level: draft.process_level,
          process_lookup_line_id: draft.process_lookup_line_id,
          machine_id: draft.machine_id!,
          ...(draft.process_level === 'PROCESS-1' && draft.calibration_checked_by
            ? {calibration_checked_by: draft.calibration_checked_by}
            : {}),
          target_qty: Number(draft.target_qty),
          planned_started_at: formatDateTime(withWorkTime(draft.planned_started_at!, draft.planned_start_time)!),
          planned_ended_at: draft.planned_ended_at
            ? formatDateTime(withWorkTime(draft.planned_ended_at, draft.planned_end_time)!) : undefined,
          employees: draft.employees.map(employee => ({employee_id: employee.employee_id, role_code: employee.role_code})),
        })),
      });
      Alert.alert('Tasks created', `${tasks.length} process tasks are ready for the assigned employees.`, [
        {text: 'Open Team Board', onPress: () => navigation.replace('EmployeeWorkTeamBoard')},
      ]);
    } catch (error: any) {
      Alert.alert('Unable to create task', error?.message || 'Please verify the entered details.');
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (!selectedJob || !drafts.length) {
      return Alert.alert('Select processes', 'Choose a job card and at least one process.');
    }
    for (const draft of drafts) {
      const remaining = availableProcesses.find(process => process.process_level === draft.process_level)?.remaining_qty || 0;
      if (Number(draft.target_qty) <= 0 || Number(draft.target_qty) > remaining || !draft.employees.length) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Complete process', `${draft.process_level} needs a target up to ${remaining} and at least one employee.`);
      }
      if (!draft.planned_started_at) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Select planned start', `${draft.process_level} needs a planned start date and time.`);
      }
      const start = withWorkTime(draft.planned_started_at, draft.planned_start_time);
      const end = draft.planned_ended_at
        ? withWorkTime(draft.planned_ended_at, draft.planned_end_time) : null;
      if (!start || (draft.planned_ended_at && !end)) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Check planned time', 'Enter valid 24-hour times such as 09:30 or 17:45.');
      }
      if (!draft.machine_id) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Select machine', `Choose a machine or MANUAL for ${draft.process_level}.`);
      }
      if (draft.process_level === 'PROCESS-1' && !draft.calibration_checked_by) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Select calibration checker', 'Choose Machine Calibrated By for PROCESS-1.');
      }
      if (end && end <= start) {
        setActiveLevel(draft.process_level);
        return Alert.alert('Check process time', 'Process end must be later than process start.');
      }
    }
    setSaving(true);
    let warnings: string[];
    try {
      const previews = await Promise.all(drafts.map(draft => EmployeeWorkService.getPlanningAvailability(
        draft.employees.map(employee => employee.employee_id),
        formatDateTime(withWorkTime(draft.planned_started_at!, draft.planned_start_time)!),
        draft.planned_ended_at
          ? formatDateTime(withWorkTime(draft.planned_ended_at, draft.planned_end_time)!) : undefined,
      )));
      warnings = previews.flatMap((people, index) => {
        const plannedDate = formatDateTime(withWorkTime(
          drafts[index].planned_started_at!, drafts[index].planned_start_time)!).slice(0, 10);
        const isToday = plannedDate === formatDateTime(new Date()).slice(0, 10);
        return people.filter(person => person.has_conflict || (isToday && person.active_work))
          .map(person => `${person.first_name} (${drafts[index].process_level})`);
      });
      for (let first = 0; first < drafts.length; first++) {
        for (let second = first + 1; second < drafts.length; second++) {
          const a = drafts[first];
          const b = drafts[second];
          const aStart = withWorkTime(a.planned_started_at!, a.planned_start_time)!;
          const bStart = withWorkTime(b.planned_started_at!, b.planned_start_time)!;
          const aEnd = a.planned_ended_at
            ? withWorkTime(a.planned_ended_at, a.planned_end_time)! : new Date(aStart.getFullYear(), aStart.getMonth(), aStart.getDate(), 23, 59, 59);
          const bEnd = b.planned_ended_at
            ? withWorkTime(b.planned_ended_at, b.planned_end_time)! : new Date(bStart.getFullYear(), bStart.getMonth(), bStart.getDate(), 23, 59, 59);
          if (aStart < bEnd && bStart < aEnd) {
            for (const employee of a.employees) {
              if (b.employees.some(other => other.employee_id === employee.employee_id)) {
                warnings.push(`${employee.first_name} (${a.process_level} and ${b.process_level})`);
              }
            }
          }
        }
      }
    } catch (error: any) {
      setSaving(false);
      return Alert.alert('Availability check failed', error?.message || 'Please retry before assigning employees.');
    }
    setSaving(false);
    if (warnings.length) {
      Alert.alert('Existing planned work',
        `${warnings.slice(0, 4).join(', ')}${warnings.length > 4 ? ` and ${warnings.length - 4} more` : ''} have overlapping planned or active work. Review their schedules before continuing.`,
        [
          {text: 'Review', style: 'cancel'},
          {text: 'Assign Anyway', onPress: () => { void createTasks(selectedJob, drafts); }},
        ]);
      return;
    }
    await createTasks(selectedJob, drafts);
  };

  const pickerDraft = datePicker ? drafts.find(draft => draft.process_level === datePicker.level) : undefined;
  const pickerDate = datePicker?.field === 'planned_ended_at'
    ? pickerDraft?.planned_ended_at || (pickerDraft?.planned_started_at
      ? new Date(pickerDraft.planned_started_at.getTime() + 60 * 60 * 1000)
      : new Date())
    : pickerDraft?.planned_started_at || new Date();
  const optionQuery = optionSearch.trim().toLowerCase();
  const filteredMachines = machines.filter(machine =>
    `${machine.machine_name} ${machine.machine_code || ''}`.toLowerCase().includes(optionQuery));
  const filteredCheckers = calibrationCheckers.filter(employee =>
    `${employee.first_name} ${employee.last_name || ''} ${employee.employee_number}`.toLowerCase().includes(optionQuery));
  const selectedEmployeeCount = drafts.find(draft => draft.process_level === employeePickerLevel)?.employees.length || 0;

  return (
    <WorkScreen
      title="Create Packing Tasks"
      subtitle="Plan packing processes and their employees"
    >
      <GlassCard>
        <Text style={s.heading}>1. Select Job Card</Text>
        <Pressable style={s.selectTrigger} onPress={() => setJobPickerOpen(true)}>
          <View style={s.selectText}>
            <Text style={s.optionTitle}>{selectedJob ? `${selectedJob.job_no}${selectedJob.batch_no ? ` | ${selectedJob.batch_no}` : ''}` : 'Choose material received job card'}</Text>
            {!!selectedJob && <Text style={s.optionMeta}>{selectedJob.product_name || 'Product not available'} | Job qty {selectedJob.job_adjusted_qty}</Text>}
          </View>
          <Ionicons name="chevron-down" size={19} color={WORK_COLORS.cyan} />
        </Pressable>
      </GlassCard>

      {selectedJob && <GlassCard>
        <Text style={s.heading}>2. Add Processes</Text>
        <Text style={s.help}>Add one or several processes. Each has its own employees, schedule and target quantity.</Text>
        {loadingProcesses ? <ActivityIndicator color="#FFFFFF" /> : availableProcesses.map(process => {
          const added = drafts.some(draft => draft.process_level === process.process_level);
          return <Pressable key={process.process_level} onPress={() => !added && addProcess(process)}
            style={[s.option, added && s.optionSelected]}>
            <Text style={s.optionTitle}>{process.process_level}{process.process_name ? ` | ${process.process_name}` : ''}</Text>
            <Text style={s.optionMeta}>Reported {process.reported_qty || 0} | Validated {process.completed_qty} / {selectedJob.job_adjusted_qty} | Available {process.remaining_qty}{added ? ' | Added' : ''}{!process.process_lookup_line_id ? ' | Setup needed' : ''}</Text>
          </Pressable>;
        })}
      </GlassCard>}

      {selectedJob && <GlassCard>
        <Text style={s.heading}>Existing Work on This Job Card</Text>
        {planningLoading ? <ActivityIndicator color={WORK_COLORS.cyan} /> : planningError ? (
          <View>
            <Text style={s.help}>{planningError}</Text>
            <Pressable onPress={() => {
              const requestId = jobRequest.current;
              setPlanningLoading(true);
              setPlanningError('');
              EmployeeWorkService.getJobPlanningOverview(selectedJob.w_jobs_hdr_id)
                .then(overview => {
                  if (jobRequest.current !== requestId) return;
                  setPlanningTasks(overview.tasks || []);
                  setPlanningHasMore(overview.has_more);
                })
                .catch((error: any) => {
                  if (jobRequest.current === requestId) setPlanningError(error?.message || 'Could not load existing work.');
                })
                .finally(() => {
                  if (jobRequest.current === requestId) setPlanningLoading(false);
                });
            }}><Text style={s.scheduleLink}>Retry loading existing work</Text></Pressable>
          </View>
        ) : planningTasks.length === 0 ? (
          <Text style={s.help}>No tasks assigned yet for this job card.</Text>
        ) : planningTasks.map(task => (
          <View key={task.work_task_id} style={s.planningTask}>
            <Text style={s.optionTitle}>{task.process_level} | {task.process_name_snapshot || 'Process'} | {task.status}</Text>
            <Text style={s.optionMeta}>Machine: {task.machine_name || 'Not set'}</Text>
            <Text style={s.optionMeta}>Planned: {displayTime(task.planned_started_at)} to {displayTime(task.planned_ended_at, 'End not set')}</Text>
            <Text style={s.optionMeta}>Target {task.target_qty} | Pending review {task.pending_qty} | Approved {task.approved_qty}</Text>
            <Text style={s.optionMeta}>Manager final output: {task.actual_output_qty || 0} | Worked {Math.floor(task.work_seconds / 60)} min</Text>
            {task.employees.length ? task.employees.map(employee => (
              <Text key={employee.employee_id} style={s.optionMeta}>
                {employee.name} ({employee.status}) | Pending {employee.pending_qty} | Approved {employee.approved_qty} | {Math.floor(employee.work_seconds / 60)} min
              </Text>
            )) : <Text style={s.optionMeta}>No employees assigned</Text>}
          </View>
        ))}
        {planningHasMore && <Text style={s.help}>Showing the latest 100 tasks. Open Team Board for older work.</Text>}
      </GlassCard>}

      {drafts.map(draft => {
        const expanded = activeLevel === draft.process_level;
        const process = availableProcesses.find(item => item.process_level === draft.process_level);
        const checker = calibrationCheckers.find(employee => employee.employee_id === draft.calibration_checked_by);
        return <GlassCard key={draft.process_level}>
          <Pressable onPress={() => { setActiveLevel(expanded ? null : draft.process_level); setEmployeeSearch(''); }}>
            <Text style={s.heading}>{draft.process_level} | {process?.process_name || 'Process'}</Text>
            <Text style={s.help}>{draft.employees.length} employees | Target {draft.target_qty || '0'} | {expanded ? 'Tap to collapse' : 'Tap to edit'}</Text>
          </Pressable>
          {expanded && <>
            <Field label="Target Quantity" value={draft.target_qty} keyboardType="decimal-pad"
              onChangeText={target_qty => updateDraft(draft.process_level, {target_qty})} placeholder="Enter process target" />
            <Text style={s.help}>Enter a quantity up to {availableProcesses.find(process => process.process_level === draft.process_level)?.remaining_qty || 0}.</Text>
            <Text style={s.label}>Machine</Text>
            <Pressable style={[s.selectTrigger, s.selectSpacing]} onPress={() => { setOptionSearch(''); setOptionPicker({level: draft.process_level, kind: 'machine'}); }}>
              <Text style={s.optionTitle}>{machines.find(machine => machine.machine_hdr_id === draft.machine_id)?.machine_name || 'Select machine or MANUAL'}</Text>
              <Ionicons name="chevron-down" size={19} color={WORK_COLORS.cyan} />
            </Pressable>
            {draft.process_level === 'PROCESS-1' && <>
              <Text style={s.label}>Machine Calibrated By</Text>
              <Pressable style={[s.selectTrigger, s.selectSpacing]} onPress={() => { setOptionSearch(''); setOptionPicker({level: draft.process_level, kind: 'checker'}); }}>
                <Text style={s.optionTitle}>{checker ? `${checker.first_name} ${checker.last_name || ''}`.trim() : 'Select who checked calibration'}</Text>
                <Ionicons name="chevron-down" size={19} color={WORK_COLORS.cyan} />
              </Pressable>
            </>}
            <Text style={s.label}>Planned Start Date & Time</Text>
            <Pressable style={s.dateTrigger} onPress={() => setDatePicker({level: draft.process_level, field: 'planned_started_at'})}>
              <Text style={s.dateText}>{draft.planned_started_at ? draft.planned_started_at.toLocaleDateString() : 'Select start date'}</Text>
              <Ionicons name="calendar-outline" size={18} color={WORK_COLORS.cyan} />
            </Pressable>
            <Field label="Start Time (24-hour HH:mm)" value={draft.planned_start_time}
              onChangeText={planned_start_time => updateDraft(draft.process_level, {planned_start_time})}
              keyboardType="numbers-and-punctuation" placeholder="09:00" maxLength={5} />
            <Text style={s.label}>Planned End Date & Time (optional)</Text>
            <Pressable style={s.dateTrigger} onPress={() => setDatePicker({level: draft.process_level, field: 'planned_ended_at'})}>
              <Text style={s.dateText}>{draft.planned_ended_at ? draft.planned_ended_at.toLocaleDateString() : 'Select end date'}</Text>
              <Ionicons name="calendar-outline" size={18} color={WORK_COLORS.cyan} />
            </Pressable>
            {!!draft.planned_ended_at && <Field label="End Time (24-hour HH:mm)" value={draft.planned_end_time}
              onChangeText={planned_end_time => updateDraft(draft.process_level, {planned_end_time})}
              keyboardType="numbers-and-punctuation" placeholder="17:00" maxLength={5} />}
            {!!draft.planned_ended_at && <Pressable onPress={() => updateDraft(draft.process_level, {planned_ended_at: null})}><Text style={s.clearDate}>Clear end time</Text></Pressable>}
            <Text style={[s.label, {marginTop: 15}]}>Assign Employees</Text>
            <Pressable style={s.selectTrigger} onPress={() => { setEmployeeSearch(''); setEmployeePickerLevel(draft.process_level); }}>
              <Text style={s.optionTitle}>{draft.employees.length ? `${draft.employees.length} employees selected` : 'Select employees by name or number'}</Text>
              <Ionicons name="chevron-down" size={19} color={WORK_COLORS.cyan} />
            </Pressable>
            {draft.employees.map(employee => <View key={employee.employee_id} style={s.roleRow}>
              <Text style={s.roleName}>{employee.first_name} {employee.last_name || ''} ({employee.employee_number})</Text>
              {['OPERATOR', 'HELPER', 'ARRANGER'].map(role => <Pressable key={role}
                onPress={() => changeRole(draft, employee.employee_id, role)}
                style={[s.roleChip, employee.role_code === role && s.roleActive]}>
                <Text style={s.roleText}>{role}</Text>
              </Pressable>)}
              <Pressable onPress={() => toggleEmployee(draft, employee)} accessibilityLabel={`Remove ${employee.first_name}`}>
                <Ionicons name="close-circle" size={20} color="#FDA4AF" />
              </Pressable>
            </View>)}
            <Pressable onPress={() => { setDrafts(current => current.filter(item => item.process_level !== draft.process_level)); setActiveLevel(null); }}>
              <Text style={s.removeText}>Remove this process</Text>
            </Pressable>
          </>}
        </GlassCard>;
      })}
      <ActionButton
        label={saving ? 'Creating...' : `Create ${drafts.length} Process Tasks`}
        icon="checkmark-circle"
        color={WORK_COLORS.green}
        disabled={saving || !selectedJob || !drafts.length}
        onPress={save}
      />
      <WorkModal visible={jobPickerOpen} title="Select Packing Job Card" onClose={() => setJobPickerOpen(false)}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search job number, batch or product"
          placeholderTextColor="#64748B"
          autoCorrect={false}
          style={s.modalSearch}
        />
        {loading ? <ActivityIndicator color="#2563EB" /> : jobCards.length ? jobCards.map(job => (
          <Pressable key={job.w_jobs_hdr_id} onPress={() => selectJob(job)} style={s.modalOption}>
            <Text style={s.modalJobNo}>{job.job_no} {job.batch_no ? `| ${job.batch_no}` : ''}</Text>
            <Text style={s.modalMeta}>{job.product_name || 'Product not available'} | Qty {job.job_adjusted_qty}</Text>
          </Pressable>
        )) : <Text style={s.modalEmpty}>No {workType.toLowerCase()} job cards with Material Received status and available quantity were found for this location.</Text>}
      </WorkModal>
      <WorkModal visible={employeePickerLevel !== null} fullScreen title="Select Employees" onClose={() => setEmployeePickerLevel(null)}
        footer={<ActionButton label={`Done (${selectedEmployeeCount} selected)`} icon="checkmark-circle-outline"
          color={WORK_COLORS.green} onPress={() => { setEmployeeSearch(''); setEmployeePickerLevel(null); }} />}
        headerContent={<TextInput value={employeeSearch} onChangeText={setEmployeeSearch}
          placeholder="Search employee name or number" placeholderTextColor="#64748B"
          autoCorrect={false} style={s.modalSearch} />}>
        <Text style={s.modalMeta}>Availability for {employeePickerDraft?.planned_started_at
          ? displayTime(employeePlannedStart) : 'today (select planned start for a precise check)'}</Text>
        {loadingEmployees ? <ActivityIndicator color="#2563EB" /> : employees.length ? employees.map(employee => {
          const draft = drafts.find(item => item.process_level === employeePickerLevel);
          const selected = !!draft?.employees.some(item => item.employee_id === employee.employee_id);
          const schedule = employee.schedule || [];
          const busy = !!employee.active_work || !!employee.has_conflict;
          return <View key={employee.employee_id} style={s.modalOption}>
            <Pressable onPress={() => draft && toggleEmployee(draft, employee)}>
            <View style={s.employeeOptionRow}>
              <View style={s.selectText}>
                <Text style={s.modalJobNo}>{employee.first_name} {employee.last_name || ''}</Text>
                <Text style={s.modalMeta}>{employee.employee_number}</Text>
              </View>
              <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={22} color={selected ? '#0F766E' : '#94A3B8'} />
            </View>
            </Pressable>
            <Text style={[s.modalMeta, busy && s.busyText]}>
              {employee.active_work ? `${employee.active_work.activity_type}: ${employee.active_work.job_no || 'Other work'} | ${employee.active_work.process_name_snapshot || employee.active_work.custom_work_name || 'Task'}`
                : busy ? 'Has another planned task in this time window'
                : employee.schedule_count ? `${employee.schedule_count} task(s) on selected date` : 'No scheduled task found'}
            </Text>
            {!!employee.schedule_count && <Pressable onPress={() => setExpandedEmployeeId(current => current === employee.employee_id ? null : employee.employee_id)}>
              <Text style={s.scheduleLink}>{expandedEmployeeId === employee.employee_id ? 'Hide task details' : 'View task details'}</Text>
            </Pressable>}
            {expandedEmployeeId === employee.employee_id && schedule.map(item => (
              <View key={item.work_task_id} style={s.scheduleItem}>
                <Text style={s.scheduleTitle}>{item.job_no || 'Other work'} | {item.process_name_snapshot || item.custom_work_name || 'Task'} | {item.status}</Text>
                <Text style={s.modalMeta}>{displayTime(item.planned_started_at)} to {displayTime(item.planned_ended_at, 'End not set')}</Text>
                <Text style={s.modalMeta}>Pending review {item.pending_qty} | Approved {item.approved_qty}{item.overlaps ? ' | Time conflict' : ''}</Text>
              </View>
            ))}
            {expandedEmployeeId === employee.employee_id && (employee.schedule_count || 0) > schedule.length &&
              <Text style={s.modalMeta}>Showing {schedule.length} of {employee.schedule_count} tasks.</Text>}
          </View>;
        }) : <Text style={s.modalEmpty}>No employees found in this work area.</Text>}
      </WorkModal>
      <WorkModal visible={optionPicker !== null} fullScreen
        title={optionPicker?.kind === 'machine' ? 'Select Machine' : 'Machine Calibrated By'}
        onClose={() => setOptionPicker(null)}
        headerContent={<TextInput value={optionSearch} onChangeText={setOptionSearch}
          placeholder={optionPicker?.kind === 'machine' ? 'Search machine name or code' : 'Search employee name or number'}
          placeholderTextColor="#64748B" autoCorrect={false} style={s.modalSearch}
          returnKeyType="search" />}>
        {optionPicker?.kind === 'machine'
          ? filteredMachines.map(machine => (
            <Pressable key={machine.machine_hdr_id} style={s.modalOption} onPress={() => {
              updateDraft(optionPicker.level, {machine_id: machine.machine_hdr_id});
              setOptionPicker(null);
            }}>
              <Text style={s.modalJobNo}>{machine.machine_name}</Text>
              <Text style={s.modalMeta}>{machine.machine_code}</Text>
            </Pressable>
          ))
          : filteredCheckers.map(employee => (
            <Pressable key={employee.employee_id} style={s.modalOption} onPress={() => {
              if (optionPicker) updateDraft(optionPicker.level, {calibration_checked_by: employee.employee_id});
              setOptionPicker(null);
            }}>
              <Text style={s.modalJobNo}>{employee.first_name} {employee.last_name || ''}</Text>
              <Text style={s.modalMeta}>{employee.employee_number}</Text>
            </Pressable>
          ))}
        {optionPicker?.kind === 'machine' && filteredMachines.length === 0 && <Text style={s.modalEmpty}>No eligible machines match this search.</Text>}
        {optionPicker?.kind === 'checker' && filteredCheckers.length === 0 && <Text style={s.modalEmpty}>No calibration checkers match this search.</Text>}
      </WorkModal>
      <DateTimePickerModal
        isVisible={datePicker !== null}
        mode="date"
        display="spinner"
        date={pickerDate}
        minimumDate={datePicker?.field === 'planned_ended_at' ? pickerDraft?.planned_started_at || undefined : undefined}
        onConfirm={date => {
          if (datePicker) {
            updateDraft(datePicker.level, {[datePicker.field]: date});
            if (datePicker.field === 'planned_started_at') {
              const end = drafts.find(draft => draft.process_level === datePicker.level)?.planned_ended_at;
              if (end && end < date) updateDraft(datePicker.level, {planned_ended_at: null});
            }
          }
          setDatePicker(null);
        }}
        onCancel={() => setDatePicker(null)}
      />
    </WorkScreen>
  );
};

const s = StyleSheet.create({
  heading: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  label: {
    fontSize: 11,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.62)',
    marginBottom: 7,
  },
  help: {fontSize: 11, color: 'rgba(255,255,255,0.58)', marginBottom: 12},
  search: {
    height: 47,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    marginBottom: 10,
  },
  selectTrigger: {minHeight: 54, flexDirection: 'row', alignItems: 'center', padding: 13, borderRadius: 12, borderWidth: 1, borderColor: WORK_COLORS.border, backgroundColor: 'rgba(255,255,255,0.08)'},
  selectSpacing: {marginBottom: 12},
  selectText: {flex: 1, paddingRight: 8},
  dateTrigger: {minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: WORK_COLORS.border, backgroundColor: 'rgba(255,255,255,0.08)', marginBottom: 12},
  dateText: {color: '#FFFFFF', fontSize: 12},
  clearDate: {color: WORK_COLORS.cyan, marginBottom: 12, fontSize: 12},
  modalSearch: {height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', color: '#0F172A', paddingHorizontal: 13, marginBottom: 12},
  modalOption: {paddingVertical: 12, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0'},
  modalJobNo: {fontSize: 14, fontWeight: '800', color: '#0F172A'},
  modalMeta: {fontSize: 11, color: '#475569', marginTop: 3},
  modalEmpty: {color: '#475569', paddingVertical: 20, textAlign: 'center'},
  option: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginBottom: 7,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionSelected: {
    backgroundColor: 'rgba(34,211,238,0.14)',
    borderColor: WORK_COLORS.cyan,
  },
  planningTask: {
    backgroundColor: 'rgba(34,211,238,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(34,211,238,0.22)',
    borderRadius: 12,
    padding: 11,
    marginBottom: 9,
  },
  busyText: {color: '#B45309', fontWeight: '700'},
  scheduleLink: {color: '#0369A1', fontWeight: '700', fontSize: 11, marginTop: 7},
  scheduleItem: {backgroundColor: '#E0F2FE', borderRadius: 9, padding: 9, marginTop: 7},
  scheduleTitle: {fontSize: 11, color: '#0F172A', fontWeight: '800'},
  optionTitle: {fontSize: 13, fontWeight: '900', color: '#FFFFFF'},
  optionMeta: {fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 3},
  employeeOptionRow: {flexDirection: 'row', alignItems: 'center'},
  employeeChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  employeeSelected: {backgroundColor: '#4F46E5', borderColor: '#A5B4FC'},
  employeeName: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.8)',
  },
  employeeNo: {fontSize: 8, color: 'rgba(255,255,255,0.55)', marginTop: 2},
  roleRow: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 10},
  roleName: {width: '100%', fontSize: 11, color: '#FFFFFF', marginBottom: 3},
  roleChip: {
    paddingHorizontal: 7,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  roleActive: {backgroundColor: '#0F766E'},
  roleText: {fontSize: 8, fontWeight: '900', color: '#FFFFFF'},
  selectedText: {fontSize: 12, color: WORK_COLORS.cyan, marginBottom: 10},
  removeText: {color: '#FDA4AF', marginTop: 16, fontWeight: '700'},
});

export default EmployeeWorkTaskCreate;

import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import EmployeeWorkService, {EmployeeOption, JobCardOption} from '../services/employeeWorkService';
import {ActionButton, Field, GlassCard, WorkScreen, WORK_COLORS} from '../components/work/WorkTrackingUi';

const EmployeeProductionTaskCreate = () => {
  const navigation = useNavigation<any>();
  const [jobSearch, setJobSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [jobs, setJobs] = useState<JobCardOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [job, setJob] = useState<JobCardOption | null>(null);
  const [selected, setSelected] = useState<EmployeeOption[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      EmployeeWorkService.getJobCards('PRODUCTION', jobSearch).then(rows => {
        if (active) setJobs(Array.isArray(rows) ? rows : []);
      }).catch(error => { if (active) Alert.alert('Job cards unavailable', error?.message || 'Please retry.'); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [jobSearch]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      EmployeeWorkService.getEmployees('PRODUCTION', employeeSearch).then(rows => {
        if (active) setEmployees(Array.isArray(rows) ? rows : []);
      }).catch(error => { if (active) Alert.alert('Employees unavailable', error?.message || 'Please retry.'); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [employeeSearch]);

  const toggleEmployee = (employee: EmployeeOption) => {
    setSelected(current => current.some(item => item.employee_id === employee.employee_id)
      ? current.filter(item => item.employee_id !== employee.employee_id)
      : [...current, employee]);
  };

  const submit = async () => {
    if (!job || selected.length === 0 || saving) {
      Alert.alert('Complete assignment', 'Select a job card and at least one employee.');
      return;
    }
    setSaving(true);
    try {
      await EmployeeWorkService.createTask({
        job_card_id: job.w_jobs_hdr_id,
        work_type: 'PRODUCTION',
        target_qty: Number(job.job_adjusted_qty),
        employees: selected.map(employee => ({employee_id: employee.employee_id})),
      });
      Alert.alert('Production assigned', 'Employees can now record work against this job card.', [
        {text: 'Team Board', onPress: () => navigation.goBack()},
      ]);
    } catch (error: any) {
      Alert.alert('Assignment not saved', error?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return <WorkScreen title="Production Work" subtitle="Assign unassigned material-received production jobs">
    <GlassCard>
      <Text style={s.detail}>Employees selected when the job card was created are assigned automatically after mobile material receipt. Use this form only for jobs without a production task.</Text>
      <Field label="Find material-received job card" value={jobSearch} onChangeText={setJobSearch} placeholder="Job number, product or batch" />
      {job && <Text style={s.chosen}>Selected: {job.job_no} | {job.product_name} | Qty {job.job_adjusted_qty}</Text>}
      {jobs.slice(0, 20).map(item => <Pressable key={item.w_jobs_hdr_id} onPress={() => setJob(item)} style={[s.option, job?.w_jobs_hdr_id === item.w_jobs_hdr_id && s.selected]}>
        <Text style={s.title}>{item.job_no}  {item.batch_no || ''}</Text>
        <Text style={s.detail}>{item.product_name} | Qty {item.job_adjusted_qty}</Text>
      </Pressable>)}
      {!jobs.length && <Text style={s.detail}>No unassigned material-received production job cards found. Assigned work appears in My Work and Team Board.</Text>}
    </GlassCard>
    <GlassCard>
      <Field label="Find production employees" value={employeeSearch} onChangeText={setEmployeeSearch} placeholder="Name or employee number" />
      <Text style={s.detail}>Selected: {selected.length} employee(s)</Text>
      {selected.map(item => <Pressable key={item.employee_id} onPress={() => toggleEmployee(item)} style={s.chip}>
        <Text style={s.title}>{item.first_name} {item.last_name || ''}  x</Text>
      </Pressable>)}
      {employees.filter(item => !selected.some(current => current.employee_id === item.employee_id)).slice(0, 20).map(item => <Pressable key={item.employee_id} onPress={() => toggleEmployee(item)} style={s.option}>
        <Text style={s.title}>+ {item.first_name} {item.last_name || ''}</Text>
        <Text style={s.detail}>{item.employee_number}</Text>
      </Pressable>)}
    </GlassCard>
    {saving && <ActivityIndicator color="#FFFFFF" />}
    <ActionButton label="Assign Production Work" icon="checkmark-circle-outline" color={WORK_COLORS.green} disabled={saving || !job || !selected.length} onPress={submit} />
  </WorkScreen>;
};

const s = StyleSheet.create({
  option: {padding: 11, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', marginTop: 7},
  selected: {borderColor: WORK_COLORS.green, backgroundColor: 'rgba(16,185,129,0.18)'},
  title: {color: '#FFFFFF', fontWeight: '700'},
  detail: {color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 3},
  chosen: {color: '#A7F3D0', marginVertical: 8},
  chip: {backgroundColor: 'rgba(34,211,238,0.17)', padding: 8, borderRadius: 9, marginTop: 5},
});

export default EmployeeProductionTaskCreate;

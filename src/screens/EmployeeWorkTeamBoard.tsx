import React, {useCallback, useDeferredValue, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import dayjs from 'dayjs';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import EmployeeWorkService, {JobApprovalQueueItem, TeamBoardJobCard, WorkTask} from '../services/employeeWorkService';
import PermissionService from '../services/permissionService';
import {
  ChoiceRow,
  EmptyBlock,
  GlassCard,
  StatusPill,
  taskTitle,
  WorkScreen,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

const EmployeeWorkTeamBoard = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const validationMode = route.params?.mode === 'validation';
  const canCreateTask = PermissionService.canAccessEmployeeWorkCreate();
  const [tasks, setTasks] = useState<WorkTask[]>([]);
  const [jobs, setJobs] = useState<JobApprovalQueueItem[]>([]);
  const [boardJobs, setBoardJobs] = useState<TeamBoardJobCard[]>([]);
  const [expandedJobId, setExpandedJobId] = useState<number | null>(null);
  const [jobTasks, setJobTasks] = useState<WorkTask[]>([]);
  const [jobTaskPage, setJobTaskPage] = useState(1);
  const [jobTaskLastPage, setJobTaskLastPage] = useState(1);
  const [loadingJobTasks, setLoadingJobTasks] = useState(false);
  const expandedRequest = useRef(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [boardWarning, setBoardWarning] = useState('');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useState<string>(
    validationMode ? 'VALIDATION' : 'RUNNING',
  );
  const [workType, setWorkType] = useState<string>(validationMode ? '' : 'PACKING');
  const [dayScope, setDayScope] = useState('TODAY');

  const changeDayScope = (next: string) => {
    setDayScope(next);
    if (next === 'TOMORROW' || next === 'OLD_PENDING') setStatus('');
  };

  const load = useCallback(async () => {
    setLoading(true);
    setBoardWarning('');
    expandedRequest.current += 1;
    setExpandedJobId(null);
    setJobTasks([]);
    setLoadingJobTasks(false);
    try {
      if (validationMode) {
        const result = await EmployeeWorkService.getValidationJobCards({
          search: deferredSearch,
          work_type: workType || undefined,
          page: 1,
        });
        setJobs(result.items);
        setPage(result.currentPage);
        setLastPage(result.lastPage);
      } else {
        setBoardJobs([]);
        setTasks([]);
        const [jobResult, otherResult] = await Promise.allSettled([
          workType === 'OTHER'
            ? Promise.resolve({items: [] as TeamBoardJobCard[], currentPage: 1, lastPage: 1})
            : EmployeeWorkService.getTeamBoardJobCards({
              search: deferredSearch,
              status: status || undefined,
              day_scope: dayScope,
              work_type: workType || undefined,
              page: 1,
            }),
          EmployeeWorkService.getTasks({
              search: deferredSearch,
              status: status || undefined,
              day_scope: dayScope,
              work_type: workType || undefined,
              unlinked_only: true,
              per_page: 50,
            }),
        ]);
        if (jobResult.status === 'fulfilled') {
          setBoardJobs(jobResult.value.items);
          setPage(jobResult.value.currentPage);
          setLastPage(jobResult.value.lastPage);
          if (otherResult.status === 'fulfilled') {
            setTasks(otherResult.value.filter(task => !task.job_card_id));
          } else {
            setBoardWarning('Other work could not load. Tap Retry to try again.');
          }
        } else {
          setPage(1);
          setLastPage(1);
          setBoardWarning('Job-card summary is unavailable. Showing recent tasks instead; day filters require the updated server API.');
          try {
            setTasks(await EmployeeWorkService.getTasks({
              search: deferredSearch,
              status: status || undefined,
              day_scope: dayScope,
              work_type: workType || undefined,
              per_page: 50,
            }));
          } catch (fallbackError: any) {
            setTasks(otherResult.status === 'fulfilled' ? otherResult.value : []);
            setBoardWarning(`Unable to load team work: ${fallbackError?.message || 'Please try again.'}`);
          }
        }
      }
    } catch (error: any) {
      setBoardWarning(error?.message || 'Unable to load team board. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [deferredSearch, status, workType, dayScope, validationMode]);

  const loadMore = async () => {
    if (loading || page >= lastPage) return;
    setLoading(true);
    try {
      if (!validationMode) {
        const result = await EmployeeWorkService.getTeamBoardJobCards({
          search: deferredSearch,
          status: status || undefined,
          day_scope: dayScope,
          work_type: workType || undefined,
          page: page + 1,
        });
        setBoardJobs(current => [...current, ...result.items.filter(item => !current.some(old => old.job_card_id === item.job_card_id))]);
        setPage(result.currentPage);
        setLastPage(result.lastPage);
        return;
      }
      const result = await EmployeeWorkService.getValidationJobCards({
        search: deferredSearch,
        work_type: workType || undefined,
        page: page + 1,
      });
      setJobs((current) => [...current, ...result.items.filter((item) => !current.some((old) => old.job_card_id === item.job_card_id))]);
      setPage(result.currentPage);
      setLastPage(result.lastPage);
    } catch (error: any) {
      Alert.alert('Unable to load more job cards', error?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const toggleJob = async (jobCardId: number) => {
    const requestId = ++expandedRequest.current;
    if (expandedJobId === jobCardId) {
      setExpandedJobId(null);
      setJobTasks([]);
      return;
    }
    setExpandedJobId(jobCardId);
    setJobTasks([]);
    setLoadingJobTasks(true);
    try {
      const result = await EmployeeWorkService.getJobCardTasks(jobCardId, 1);
      if (requestId !== expandedRequest.current) return;
      setJobTasks(result.items);
      setJobTaskPage(result.currentPage);
      setJobTaskLastPage(result.lastPage);
    } catch (error: any) {
      if (requestId !== expandedRequest.current) return;
      Alert.alert('Unable to load processes', error?.message || 'Please try again.');
      setExpandedJobId(null);
    } finally {
      if (requestId === expandedRequest.current) setLoadingJobTasks(false);
    }
  };

  const loadMoreJobTasks = async () => {
    if (!expandedJobId || loadingJobTasks || jobTaskPage >= jobTaskLastPage) return;
    const requestId = expandedRequest.current;
    setLoadingJobTasks(true);
    try {
      const result = await EmployeeWorkService.getJobCardTasks(expandedJobId, jobTaskPage + 1);
      if (requestId !== expandedRequest.current) return;
      setJobTasks(current => [...current, ...result.items.filter(item => !current.some(old => old.work_task_id === item.work_task_id))]);
      setJobTaskPage(result.currentPage);
      setJobTaskLastPage(result.lastPage);
    } catch (error: any) {
      if (requestId === expandedRequest.current) Alert.alert('Unable to load more tasks', error?.message || 'Please try again.');
    } finally {
      if (requestId === expandedRequest.current) setLoadingJobTasks(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  return (
    <WorkScreen
      title={validationMode ? 'Validate Work' : 'Team Board'}
      subtitle={
        validationMode
          ? 'Review every process, then approve one partial or final batch'
          : 'Live production and packing work'
      }
      right={
        !validationMode && canCreateTask ? (
          <Pressable
            onPress={() => navigation.navigate('EmployeeWorkTaskCreate')}
            style={s.addButton}
          >
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </Pressable>
        ) : undefined
      }
    >
      <View style={s.searchBox}>
        <Ionicons name="search" size={19} color="rgba(255,255,255,0.5)" />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Job, batch, product or work..."
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={s.searchInput}
        />
        {!!search && (
          <Pressable onPress={() => setSearch('')}>
            <Ionicons
              name="close-circle"
              size={19}
              color="rgba(255,255,255,0.55)"
            />
          </Pressable>
        )}
      </View>
      {!validationMode && (
        <>
          <Text style={s.filterLabel}>Status</Text>
          <ChoiceRow
            options={dayScope === 'OLD_PENDING'
              ? ['', 'READY', 'RUNNING', 'VALIDATION']
              : ['', 'READY', 'RUNNING', 'VALIDATION', 'COMPLETED']}
            value={status}
            onChange={setStatus}
          />
        </>
      )}
      <Text style={s.filterLabel}>Work Area</Text>
      <ChoiceRow
        options={validationMode ? ['', 'PRODUCTION', 'PACKING'] : ['', 'PRODUCTION', 'PACKING', 'OTHER']}
        value={workType}
        onChange={setWorkType}
      />
      {!validationMode && <>
        <Text style={s.filterLabel}>Day</Text>
        <ChoiceRow
          options={['TODAY', 'YESTERDAY', 'TOMORROW', 'OLD_PENDING']}
          value={dayScope}
          onChange={changeDayScope}
        />
      </>}

      {!!boardWarning && <View style={s.warningCard}>
        <Text style={s.warningText}>{boardWarning}</Text>
        <Pressable onPress={load} style={s.retryButton}><Text style={s.retryText}>Retry</Text></Pressable>
      </View>}

      {validationMode && jobs.map((job) => (
        <Pressable key={job.job_card_id} onPress={() => navigation.navigate('EmployeeWorkJobApproval', {jobCardId: job.job_card_id})}>
          <GlassCard style={job.pending_task_count !== job.review_task_count ? s.runningJobCard : undefined}>
            <View style={s.rowBetween}>
              <View style={{flex: 1}}>
                <Text style={s.taskTitle}>{job.job_no}</Text>
                <Text style={s.meta}>{[job.batch_no, job.product_name].filter(Boolean).join('  |  ')}</Text>
              </View>
              <StatusPill value={job.pending_task_count === job.review_task_count ? 'VALIDATION' : 'RUNNING'} />
            </View>
            <Text style={s.product}>Processes ready: {job.review_task_count} / {job.pending_task_count}</Text>
            <View style={s.footer}>
              <Text style={s.target}>Job quantity: {Number(job.job_adjusted_qty || 0)}</Text>
              <Text style={s.openText}>Review job card  ›</Text>
            </View>
          </GlassCard>
        </Pressable>
      ))}
      {validationMode && !loading && jobs.length === 0 && <EmptyBlock message="No job cards waiting for review" />}
      {validationMode && page < lastPage && <Pressable style={s.moreButton} onPress={loadMore}><Text style={s.openText}>Load more job cards</Text></Pressable>}
      {!validationMode && (loading ? (
        <ActivityIndicator
          color="#FFFFFF"
          size="large"
          style={{marginTop: 50}}
        />
      ) : !boardJobs.length && !tasks.length ? (
        <EmptyBlock message={`No ${workType || 'team'} ${status || ''} work for ${dayScope.replaceAll('_', ' ').toLowerCase()}`} />
      ) : (
        <>
          {boardJobs.map(job => {
            const isExpanded = expandedJobId === job.job_card_id;
            const overallStatus = job.running_process_count > 0 ? 'RUNNING'
              : job.validation_process_count > 0 ? 'VALIDATION'
              : job.pending_process_count > 0 ? 'READY' : 'COMPLETED';
            return <View key={job.job_card_id}>
              <Pressable onPress={() => toggleJob(job.job_card_id)}>
                <GlassCard style={overallStatus === 'RUNNING' ? s.runningJobCard : undefined}>
                  <View style={s.rowBetween}>
                    <View style={{flex: 1}}>
                      <Text style={s.jobLabel}>JOB CARD</Text>
                      <Text style={s.jobNumber}>{job.job_no}</Text>
                    </View>
                    <StatusPill value={overallStatus} />
                  </View>
                  <Text style={s.jobProduct}>{job.product_name || 'Product not available'}</Text>
                  <View style={s.jobDetails}>
                    <View style={s.jobDetail}><Text style={s.detailLabel}>BATCH NUMBER</Text><Text style={s.detailValue}>{job.batch_no || 'Not set'}</Text></View>
                    <View style={s.jobDetail}><Text style={s.detailLabel}>JOB QUANTITY</Text><Text style={s.detailValue}>{Number(job.job_adjusted_qty || 0).toLocaleString('en-IN')}</Text></View>
                    <View style={s.jobDetail}><Text style={s.detailLabel}>CREATED</Text><Text style={s.detailValue}>{job.created_at ? dayjs(job.created_at).format('DD MMM YYYY') : 'Not available'}</Text></View>
                  </View>
                  <Text style={s.progressTitle}>PROCESS PROGRESS  |  {job.process_count} processes</Text>
                  <View style={s.progressRow}>
                    <ProgressCount label="Pending" count={job.pending_process_count} color={WORK_COLORS.amber} />
                    <ProgressCount label="Running" count={job.running_process_count} color={WORK_COLORS.cyan} />
                    <ProgressCount label="Review" count={job.validation_process_count} color={WORK_COLORS.violet} />
                    <ProgressCount label="Done" count={job.completed_process_count} color={WORK_COLORS.green} />
                  </View>
                  <View style={s.footer}>
                    <Text style={s.target}>{job.task_count} assigned tasks</Text>
                    <View style={s.openLink}>
                      <Text style={s.openText}>{isExpanded ? 'Hide processes' : 'View processes'}</Text>
                      <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="#FFFFFF" />
                    </View>
                  </View>
                </GlassCard>
              </Pressable>
              {isExpanded && <GlassCard style={s.processList}>
                {loadingJobTasks ? <ActivityIndicator color="#FFFFFF" /> : jobTasks.map(task => (
                  <Pressable key={task.work_task_id} style={s.processRow}
                    onPress={() => navigation.navigate('EmployeeWorkTaskDetail', {taskId: task.work_task_id})}>
                    <View style={{flex: 1}}>
                      <Text style={s.processName}>{task.work_type === 'PRODUCTION' ? 'Production' : task.process_level || 'Process'}  |  {task.process_name_snapshot || taskTitle(task)}</Text>
                      {!!task.created_at && <Text style={s.processCreated}>Created {dayjs(task.created_at).format('DD MMM YYYY, hh:mm A')}</Text>}
                      <Text style={s.processMeta}>{task.work_type === 'PRODUCTION'
                        ? `${task.selected_employees?.length ?? task.active_assignment_count ?? 0} employees | Time only`
                        : `Target ${Number(task.target_qty || 0)}  |  Approved ${Number(task.approved_employee_qty || 0)}  |  ${task.selected_employees?.length ?? task.active_assignment_count ?? 0} employees`}</Text>
                      <Text style={s.employeeNames} numberOfLines={1} ellipsizeMode="tail">
                        {task.selected_employees?.length
                          ? task.selected_employees.map(employee => employee.employee_name || `Employee ${employee.employee_id}`).join(', ')
                          : task.selected_employees ? 'No employees assigned' : 'Employee details unavailable'}
                      </Text>
                    </View>
                    <StatusPill value={task.status} />
                  </Pressable>
                ))}
                {!loadingJobTasks && jobTaskPage < jobTaskLastPage && (
                  <Pressable style={s.moreButton} onPress={loadMoreJobTasks}><Text style={s.openText}>Load more process tasks</Text></Pressable>
                )}
              </GlassCard>}
            </View>;
          })}
          {page < lastPage && <Pressable style={s.moreButton} onPress={loadMore}><Text style={s.openText}>Load more job cards</Text></Pressable>}
          {!!tasks.length && <Text style={s.otherHeading}>Other Work</Text>}
          {tasks.map((task) => (
          <Pressable
            key={task.work_task_id}
            onPress={() =>
              navigation.navigate('EmployeeWorkTaskDetail', {
                taskId: task.work_task_id,
              })
            }
          >
            <GlassCard style={task.status === 'RUNNING' && task.job_card_id ? s.runningJobCard : undefined}>
              <View style={s.rowBetween}>
                <View style={{flex: 1}}>
                  <Text style={s.taskTitle}>{taskTitle(task)}</Text>
                  <Text style={s.meta}>
                    {[task.job_no, task.process_level, task.batch_no, task.work_type]
                      .filter(Boolean)
                      .join('  |  ')}
                  </Text>
                </View>
                <StatusPill value={task.status} />
              </View>
              {!!task.product_name && (
                <Text style={s.product} numberOfLines={2}>
                  {task.product_name}
                </Text>
              )}
              <View style={s.metrics}>
                <Metric
                  icon="people-outline"
                  label="Assigned"
                  value={task.active_assignment_count || 0}
                  color={WORK_COLORS.violet}
                />
                <Metric
                  icon="timer-outline"
                  label="Working"
                  value={task.active_timer_count || 0}
                  color={WORK_COLORS.cyan}
                />
                {task.work_type !== 'PRODUCTION' && <Metric
                  icon="cube-outline"
                  label="Approved Qty"
                  value={Number(task.approved_employee_qty || 0)}
                  color={WORK_COLORS.green}
                />}
              </View>
              <View style={s.footer}>
                <Text style={s.target}>
                  {task.work_type === 'PRODUCTION' ? 'Production time tracking' : `Target: ${Number(task.target_qty || 0)}`}
                </Text>
                <View style={s.openLink}>
                  <Text style={s.openText}>Open task</Text>
                  <Ionicons name="chevron-forward" size={15} color="#FFFFFF" />
                </View>
              </View>
            </GlassCard>
          </Pressable>
          ))}
        </>
      ))}
      {validationMode && loading && <ActivityIndicator color="#FFFFFF" size="large" style={{marginTop: 20}} />}
    </WorkScreen>
  );
};

const Metric = ({
  icon,
  label,
  value,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: number;
  color: string;
}) => (
  <View style={s.metric}>
    <Ionicons name={icon} size={17} color={color} />
    <Text style={[s.metricValue, {color}]}>{value}</Text>
    <Text style={s.metricLabel}>{label}</Text>
  </View>
);

const ProgressCount = ({label, count, color}: {label: string; count: number; color: string}) => (
  <View style={[s.progressCount, {borderColor: `${color}55`, backgroundColor: `${color}16`}]}> 
    <Text style={[s.progressNumber, {color}]}>{count}</Text>
    <Text style={s.progressLabel}>{label}</Text>
  </View>
);

const s = StyleSheet.create({
  runningJobCard: {
    backgroundColor: 'rgba(16,185,129,0.2)',
    borderColor: WORK_COLORS.green,
    borderLeftWidth: 5,
  },
  jobLabel: {color: WORK_COLORS.cyan, fontSize: 10, fontWeight: '900', letterSpacing: 1.2},
  jobNumber: {color: '#FFFFFF', fontSize: 19, fontWeight: '900', marginTop: 3},
  jobProduct: {color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 12, lineHeight: 20},
  jobDetails: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14},
  jobDetail: {minWidth: 95, flexGrow: 1, padding: 10, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.08)'},
  detailLabel: {color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: '800'},
  detailValue: {color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginTop: 4},
  progressTitle: {color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '900', marginTop: 16, marginBottom: 8},
  progressRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  progressCount: {flex: 1, minWidth: 67, alignItems: 'center', borderWidth: 1, borderRadius: 10, paddingVertical: 8},
  progressNumber: {fontSize: 17, fontWeight: '900'},
  progressLabel: {color: 'rgba(255,255,255,0.72)', fontSize: 9, marginTop: 2},
  processList: {marginTop: -6},
  processRow: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)'},
  processName: {color: '#FFFFFF', fontSize: 14, fontWeight: '800'},
  processMeta: {color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 5},
  processCreated: {color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 6},
  employeeNames: {color: 'rgba(255,255,255,0.72)', fontSize: 11, marginTop: 7},
  otherHeading: {color: '#FFFFFF', fontSize: 15, fontWeight: '900', marginTop: 12, marginBottom: 10},
  warningCard: {flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,158,11,0.55)', backgroundColor: 'rgba(245,158,11,0.16)'},
  warningText: {flex: 1, color: '#FFF7ED', fontSize: 12, lineHeight: 18},
  retryButton: {paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, backgroundColor: '#D97706'},
  retryText: {color: '#FFFFFF', fontSize: 12, fontWeight: '900'},
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    marginBottom: 12,
  },
  searchInput: {flex: 1, color: '#FFFFFF', fontSize: 14},
  filterLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 7,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  taskTitle: {fontSize: 16, fontWeight: '900', color: '#FFFFFF'},
  meta: {fontSize: 11, color: 'rgba(255,255,255,0.58)', marginTop: 5},
  product: {fontSize: 13, color: 'rgba(255,255,255,0.82)', marginTop: 12},
  metrics: {flexDirection: 'row', gap: 8, marginTop: 14},
  metric: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 11,
    paddingVertical: 9,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  metricValue: {fontSize: 16, fontWeight: '900', marginTop: 3},
  metricLabel: {fontSize: 8, color: 'rgba(255,255,255,0.5)', marginTop: 2},
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 13,
  },
  target: {fontSize: 11, color: 'rgba(255,255,255,0.55)'},
  openLink: {flexDirection: 'row', alignItems: 'center'},
  openText: {fontSize: 11, fontWeight: '800', color: '#FFFFFF'},
  moreButton: {paddingVertical: 16, alignItems: 'center'},
});

export default EmployeeWorkTeamBoard;

import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import dayjs from 'dayjs';
import EmployeeWorkService, {
  MyWorkReport,
  MyWorkReportAssignment,
  MyWorkReportDay,
  MyWorkReportSession,
} from '../services/employeeWorkService';
import {
  ActionButton,
  GlassCard,
  StatusPill,
  WorkScreen,
  WORK_COLORS,
} from '../components/work/WorkTrackingUi';

type DateTarget = 'from' | 'to' | null;

const durationLabel = (seconds: number) => {
  const minutes = Math.max(0, Math.floor(Number(seconds || 0) / 60));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
};

const activityCategory = (session: MyWorkReportSession) => {
  if (session.activity_type === 'OUTSIDE_FACTORY') return 'Outside factory';
  if (session.activity_type === 'WAITING') return 'Waiting';
  if (session.activity_type === 'TEA_BREAK') return 'Tea break';
  if (session.activity_type === 'LUNCH_BREAK') return 'Lunch break';
  if (session.activity_type !== 'WORK') return 'Break';
  if (session.team_activity_uuid) return 'Team sub activity';
  if (session.reference_type === 'CUSTOM') return 'Unlisted work';
  return session.activity_class === 'SUB' ? 'Sub activity' : 'Major activity';
};

const workContext = (item: {
  job_no?: string | null;
  process_level?: string | null;
  process_name_snapshot?: string | null;
  custom_work_name?: string | null;
  reference_type?: string | null;
}) => {
  if (item.reference_type === 'CUSTOM' || !item.job_no) {
    return item.custom_work_name || 'Unlisted work';
  }
  const process = item.process_name_snapshot || item.process_level || 'Process';
  return `Job ${item.job_no} | ${process}`;
};

const assignmentStatus = (item: MyWorkReportAssignment) => {
  if (item.approval_status === 'PENDING') return 'Pending approval';
  if (item.task_status === 'COMPLETED') return 'Completed';
  if (
    item.planned_started_at &&
    dayjs(item.planned_started_at).isAfter(dayjs())
  ) {
    return 'Future assignment';
  }
  if (item.assignment_status === 'ACTIVE' || item.task_status === 'RUNNING') {
    return 'In progress';
  }
  return 'Assigned';
};

const AssignmentRow = ({item}: {item: MyWorkReportAssignment}) => (
  <View style={styles.entry}>
    <View style={styles.entryTop}>
      <Text style={styles.entryTitle}>{workContext(item)}</Text>
      <StatusPill value={assignmentStatus(item)} />
    </View>
    <Text style={styles.meta}>
      {item.reference_type === 'CUSTOM'
        ? 'Unlisted work'
        : item.work_type || 'Job card'}
      {item.planned_started_at
        ? ` | Planned ${dayjs(item.planned_started_at).format('DD MMM, hh:mm A')}`
        : ''}
    </Text>
    {item.target_qty != null && Number(item.target_qty) > 0 && (
      <Text style={styles.meta}>
        Task target: {Number(item.target_qty).toLocaleString()}
      </Text>
    )}
  </View>
);

const SessionRow = ({session}: {session: MyWorkReportSession}) => {
  const category = activityCategory(session);
  const isWork = session.activity_type === 'WORK';
  return (
    <View style={styles.entry}>
      <View style={styles.entryTop}>
        <Text style={styles.entryTitle}>
          {isWork
            ? session.activity_name_snapshot ||
              session.custom_work_name ||
              session.process_name_snapshot ||
              'Work'
            : category}
        </Text>
        <Text
          style={[
            styles.duration,
            {color: isWork ? WORK_COLORS.cyan : WORK_COLORS.amber},
          ]}
        >
          {durationLabel(session.duration_seconds)}
        </Text>
      </View>
      <Text style={styles.category}>{category}</Text>
      {isWork && <Text style={styles.meta}>{workContext(session)}</Text>}
      <Text style={styles.meta}>
        {dayjs(session.started_at).format('hh:mm A')} -
        {session.ended_at
          ? ` ${dayjs(session.ended_at).format('hh:mm A')}`
          : ' Running'}
      </Text>
      {isWork && session.claimed_qty > 0 && (
        <Text style={styles.meta}>
          Quantity: {session.claimed_qty.toLocaleString()} claimed,{' '}
          {session.approved_qty.toLocaleString()} approved
        </Text>
      )}
      {!!session.remarks && (
        <Text style={styles.remarks}>{session.remarks}</Text>
      )}
      {session.activity_type === 'OUTSIDE_FACTORY' && <Text style={styles.meta}>
        From: {session.start_address || `${session.start_latitude}, ${session.start_longitude}`}
        {'\n'}To: {session.end_address || (session.ended_at ? `${session.end_latitude}, ${session.end_longitude}` : 'Visit active')}
      </Text>}
      <View style={styles.badges}>
        <StatusPill value={session.validation_status} />
        {isWork && !!session.task_status && (
          <StatusPill value={session.task_status} />
        )}
      </View>
    </View>
  );
};

const DayCard = ({day}: {day: MyWorkReportDay}) => (
  <GlassCard>
    <Text style={styles.dayTitle}>
      {dayjs(day.date).format('dddd, DD MMM YYYY')}
    </Text>
    <Text style={styles.dayTotals}>
      Work {durationLabel(day.work_seconds)} | Break{' '}
      {durationLabel(day.break_seconds)} | Waiting{' '}
      {durationLabel(day.waiting_seconds)}
      {' | Outside '}{durationLabel(day.outside_seconds || 0)}
    </Text>
    {day.sessions.map((session) => (
      <SessionRow key={session.work_session_id} session={session} />
    ))}
    {day.quantities.map((quantity) => (
      <View style={styles.entry} key={`quantity-${quantity.quantity_entry_id}`}>
        <Text style={styles.entryTitle}>Quantity entry</Text>
        <Text style={styles.meta}>
          {quantity.job_no
            ? `Job ${quantity.job_no}`
            : quantity.custom_work_name || 'Unlisted work'}
          {' | '}
          {quantity.process_name_snapshot || 'Process'}
        </Text>
        <Text style={styles.meta}>
          {Number(quantity.claimed_qty).toLocaleString()} claimed,{' '}
          {Number(quantity.approved_qty || 0).toLocaleString()} approved
        </Text>
        <StatusPill value={quantity.status} />
      </View>
    ))}
    {day.assignments.length > 0 && (
      <Text style={styles.sectionLabel}>Assignments made this day</Text>
    )}
    {day.assignments.map((item) => (
      <AssignmentRow key={item.work_assignment_id} item={item} />
    ))}
  </GlassCard>
);

const EmployeeMyWorkReport = () => {
  const [rangeDays, setRangeDays] = useState<number | null>(30);
  const [from, setFrom] = useState(
    dayjs().subtract(29, 'day').format('YYYY-MM-DD'),
  );
  const [to, setTo] = useState(dayjs().format('YYYY-MM-DD'));
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [dateTarget, setDateTarget] = useState<DateTarget>(null);
  const [report, setReport] = useState<MyWorkReport | null>(null);
  const [days, setDays] = useState<MyWorkReportDay[]>([]);
  const [assignments, setAssignments] = useState<MyWorkReportAssignment[]>([]);
  const [dayPage, setDayPage] = useState(1);
  const [assignmentPage, setAssignmentPage] = useState(1);
  const [hasMoreDays, setHasMoreDays] = useState(false);
  const [hasMoreAssignments, setHasMoreAssignments] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const requestKey = useRef('');

  useEffect(() => {
    const key = `${from}|${to}|${refreshKey}`;
    requestKey.current = key;
    setLoading(true);
    EmployeeWorkService.getMyWorkReport({
      from_date: from,
      to_date: to,
      page: 1,
      assignment_page: 1,
    })
      .then((result) => {
        if (requestKey.current !== key) return;
        setReport(result);
        setDays(result.days);
        setAssignments(result.open_assignments);
        setDayPage(1);
        setAssignmentPage(1);
        setHasMoreDays(result.pagination.has_more);
        setHasMoreAssignments(result.open_assignments_has_more);
      })
      .catch((error: any) => {
        if (requestKey.current === key)
          Alert.alert(
            'Unable to load report',
            error?.message || 'Please try again.',
          );
      })
      .finally(() => {
        if (requestKey.current === key) setLoading(false);
      });
  }, [from, to, refreshKey]);

  const chooseRange = (length: number) => {
    const nextFrom = dayjs()
      .subtract(length - 1, 'day')
      .format('YYYY-MM-DD');
    const nextTo = dayjs().format('YYYY-MM-DD');
    setRangeDays(length);
    setDraftFrom(nextFrom);
    setDraftTo(nextTo);
    setFrom(nextFrom);
    setTo(nextTo);
  };

  const applyCustomRange = () => {
    if (
      dayjs(draftFrom).isAfter(dayjs(draftTo)) ||
      dayjs(draftTo).isAfter(dayjs(), 'day')
    ) {
      Alert.alert('Check dates', 'Select a valid past date range.');
      return;
    }
    if (dayjs(draftTo).diff(dayjs(draftFrom), 'day') > 365) {
      Alert.alert('Range too long', 'Select no more than 366 days at a time.');
      return;
    }
    setRangeDays(null);
    setFrom(draftFrom);
    setTo(draftTo);
  };

  const loadMoreDays = async () => {
    if (loadingMore || !hasMoreDays) return;
    setLoadingMore(true);
    const key = requestKey.current;
    try {
      const next = dayPage + 1;
      const result = await EmployeeWorkService.getMyWorkReport({
        from_date: from,
        to_date: to,
        page: next,
      });
      if (requestKey.current !== key) return;
      setDays((current) => [...current, ...result.days]);
      setDayPage(next);
      setHasMoreDays(result.pagination.has_more);
    } catch (error: any) {
      Alert.alert(
        'Unable to load older days',
        error?.message || 'Please try again.',
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const loadMoreAssignments = async () => {
    if (loadingMore || !hasMoreAssignments) return;
    setLoadingMore(true);
    const key = requestKey.current;
    try {
      const next = assignmentPage + 1;
      const result = await EmployeeWorkService.getMyWorkReport({
        from_date: from,
        to_date: to,
        assignment_page: next,
      });
      if (requestKey.current !== key) return;
      setAssignments((current) => [...current, ...result.open_assignments]);
      setAssignmentPage(next);
      setHasMoreAssignments(result.open_assignments_has_more);
    } catch (error: any) {
      Alert.alert(
        'Unable to load assignments',
        error?.message || 'Please try again.',
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const future = assignments.filter(
    (item) =>
      item.planned_started_at &&
      dayjs(item.planned_started_at).isAfter(dayjs()),
  );
  const current = assignments.filter(
    (item) =>
      !item.planned_started_at ||
      !dayjs(item.planned_started_at).isAfter(dayjs()),
  );

  return (
    <WorkScreen
      title="My Work Report"
      subtitle="Your time, output and upcoming work"
      right={
        <Pressable
          style={styles.refresh}
          onPress={() => setRefreshKey((value) => value + 1)}
        >
          <Ionicons name="refresh" size={21} color="#FFFFFF" />
        </Pressable>
      }
    >
      <GlassCard>
        <Text style={styles.heading}>Report period</Text>
        <View style={styles.rangeRow}>
          {[7, 30, 90, 365].map((length) => (
            <Pressable
              key={length}
              style={[
                styles.rangeChip,
                rangeDays === length && styles.rangeChipActive,
              ]}
              onPress={() => chooseRange(length)}
            >
              <Text style={styles.rangeText}>
                {length === 365 ? '1 year' : `${length} days`}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.dateRow}>
          <Pressable
            style={styles.dateButton}
            onPress={() => setDateTarget('from')}
          >
            <Text style={styles.dateLabel}>From</Text>
            <Text style={styles.dateValue}>
              {dayjs(draftFrom).format('DD MMM YYYY')}
            </Text>
          </Pressable>
          <Pressable
            style={styles.dateButton}
            onPress={() => setDateTarget('to')}
          >
            <Text style={styles.dateLabel}>To</Text>
            <Text style={styles.dateValue}>
              {dayjs(draftTo).format('DD MMM YYYY')}
            </Text>
          </Pressable>
        </View>
        {(draftFrom !== from || draftTo !== to) && (
          <ActionButton
            label="Apply dates"
            icon="filter-outline"
            onPress={applyCustomRange}
            compact
          />
        )}
      </GlassCard>

      {loading && (
        <ActivityIndicator
          style={styles.spinner}
          size="large"
          color="#FFFFFF"
        />
      )}
      {!!report && !loading && (
        <>
          <View style={styles.summaryGrid}>
            <View
              style={[styles.metric, {borderColor: 'rgba(34,211,238,0.5)'}]}
            >
              <Text style={styles.metricLabel}>Work</Text>
              <Text style={styles.metricValue}>
                {durationLabel(report.summary.work_seconds)}
              </Text>
            </View>
            <View
              style={[styles.metric, {borderColor: 'rgba(245,158,11,0.5)'}]}
            >
              <Text style={styles.metricLabel}>Break</Text>
              <Text style={styles.metricValue}>
                {durationLabel(report.summary.break_seconds)}
              </Text>
            </View>
            <View
              style={[styles.metric, {borderColor: 'rgba(167,139,250,0.5)'}]}
            >
              <Text style={styles.metricLabel}>Waiting</Text>
              <Text style={styles.metricValue}>
                {durationLabel(report.summary.waiting_seconds)}
              </Text>
            </View>
            <View style={[styles.metric, {borderColor: 'rgba(13,148,136,0.5)'}]}>
              <Text style={styles.metricLabel}>Outside</Text>
              <Text style={styles.metricValue}>{durationLabel(report.summary.outside_seconds || 0)}</Text>
            </View>
          </View>
          <GlassCard>
            <View style={styles.summaryLine}>
              <Text style={styles.summaryLabel}>Approved quantity</Text>
              <Text style={styles.summaryValue}>
                {Number(report.summary.approved_qty).toLocaleString()}
              </Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.summaryLabel}>Days with records</Text>
              <Text style={styles.summaryValue}>
                {report.summary.active_day_count}
              </Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.summaryLabel}>Open assignments</Text>
              <Text style={styles.summaryValue}>
                {report.summary.open_assignment_count}
              </Text>
            </View>
          </GlassCard>

          <Text style={styles.heading}>Current & future assignments</Text>
          {assignments.length === 0 ? (
            <GlassCard>
              <Text style={styles.empty}>No open assignments right now.</Text>
            </GlassCard>
          ) : (
            <GlassCard>
              {future.length > 0 && (
                <Text style={styles.sectionLabel}>Planned for later</Text>
              )}
              {future.map((item) => (
                <AssignmentRow key={item.work_assignment_id} item={item} />
              ))}
              {current.length > 0 && (
                <Text style={styles.sectionLabel}>Active or pending</Text>
              )}
              {current.map((item) => (
                <AssignmentRow key={item.work_assignment_id} item={item} />
              ))}
              {hasMoreAssignments && (
                <ActionButton
                  label={loadingMore ? 'Loading...' : 'Load more assignments'}
                  compact
                  disabled={loadingMore}
                  onPress={loadMoreAssignments}
                />
              )}
            </GlassCard>
          )}

          <Text style={styles.heading}>Daily work history</Text>
          {days.length === 0 ? (
            <GlassCard>
              <Text style={styles.empty}>
                No activity or assignments in this period.
              </Text>
            </GlassCard>
          ) : (
            days.map((day) => <DayCard key={day.date} day={day} />)
          )}
          {hasMoreDays && (
            <ActionButton
              label={loadingMore ? 'Loading...' : 'Load older days'}
              compact
              disabled={loadingMore}
              onPress={loadMoreDays}
            />
          )}
        </>
      )}

      <DateTimePickerModal
        isVisible={dateTarget !== null}
        mode="date"
        date={dayjs(dateTarget === 'from' ? draftFrom : draftTo).toDate()}
        maximumDate={new Date()}
        onConfirm={(date) => {
          if (dateTarget === 'from')
            setDraftFrom(dayjs(date).format('YYYY-MM-DD'));
          if (dateTarget === 'to') setDraftTo(dayjs(date).format('YYYY-MM-DD'));
          setDateTarget(null);
        }}
        onCancel={() => setDateTarget(null)}
      />
    </WorkScreen>
  );
};

const styles = StyleSheet.create({
  refresh: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 11,
    marginTop: 4,
  },
  rangeRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14},
  rangeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  rangeChipActive: {backgroundColor: '#0E7490', borderColor: '#22D3EE'},
  rangeText: {color: '#FFFFFF', fontSize: 12, fontWeight: '700'},
  dateRow: {flexDirection: 'row', gap: 9},
  dateButton: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.23)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  dateLabel: {color: 'rgba(255,255,255,0.63)', fontSize: 11},
  dateValue: {color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 4},
  spinner: {marginVertical: 28},
  summaryGrid: {flexDirection: 'row', gap: 8, marginBottom: 12},
  metric: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 9,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  metricLabel: {color: 'rgba(255,255,255,0.67)', fontSize: 11},
  metricValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 5,
  },
  summaryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },
  summaryLabel: {color: 'rgba(255,255,255,0.7)', fontSize: 13},
  summaryValue: {color: '#FFFFFF', fontSize: 15, fontWeight: '800'},
  empty: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 10,
  },
  dayTitle: {color: '#FFFFFF', fontSize: 16, fontWeight: '800'},
  dayTotals: {color: '#A5F3FC', fontSize: 12, marginTop: 5, marginBottom: 8},
  sectionLabel: {
    color: '#C4B5FD',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 12,
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  entry: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 12,
  },
  entryTop: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  entryTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  duration: {fontSize: 14, fontWeight: '800'},
  category: {
    alignSelf: 'flex-start',
    marginTop: 4,
    color: '#A5F3FC',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  meta: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  remarks: {color: '#FFFFFF', fontSize: 12, lineHeight: 18, marginTop: 6},
  badges: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8},
});

export default EmployeeMyWorkReport;

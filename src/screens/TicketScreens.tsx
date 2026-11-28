import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation, useRoute} from '@react-navigation/native';
import {LinearGradient} from 'expo-linear-gradient';
import {KeyboardAwareScrollView} from 'react-native-keyboard-aware-scroll-view';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import Svg, {Circle} from 'react-native-svg';
import {LineChart} from 'react-native-gifted-charts/dist/LineChart';
import TicketSystemService, {
  TicketSummary,
} from '../services/ticketSystemService';
import PermissionService from '../services/permissionService';
import fileUploadService, {PickedFile} from '../services/FileUploadService';
import SessionGuardService from '../services/SessionGuardService';
import {useAppInsets} from '../hooks/useAppInsets';

const TICKET_GRADIENT = ['#4A1D96', '#1E3A8A', '#312E81'] as const;
const CARD = 'rgba(255,255,255,0.10)';
const BORDER = 'rgba(255,255,255,0.18)';
const ACCENT = '#20C6B7';
const EMPTY_TICKET_FORM = {
  department_id: null,
  ticket_type_id: null,
  ticket_category_id: null,
  priority: 'Medium',
  issue_title: '',
  request_remarks: '',
  url: '',
};

const parseTicketDate = (value?: string | null) => {
  if (!value || value.startsWith('0000-00-00')) return new Date();
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const toTicketDate = (value: Date) => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const toTicketDateTime = (value: Date) => {
  const date = toTicketDate(value);
  const hours = String(value.getHours()).padStart(2, '0');
  const minutes = String(value.getMinutes()).padStart(2, '0');
  const seconds = String(value.getSeconds()).padStart(2, '0');
  return `${date} ${hours}:${minutes}:${seconds}`;
};

const ticketDateLabel = (value?: Date | null, withTime = false) => {
  if (!value) return 'Select date';
  return withTime ? value.toLocaleString() : value.toLocaleDateString();
};

const TicketSurface = ({children}: {children: React.ReactNode}) => (
  <LinearGradient colors={TICKET_GRADIENT} style={styles.gradient}>
    <View style={styles.surface}>{children}</View>
  </LinearGradient>
);

const Header = ({title, subtitle}: {title: string; subtitle?: string}) => {
  const navigation = useNavigation<any>();
  const {statusBarHeight} = useAppInsets();
  return (
    <View style={[styles.header, {paddingTop: statusBarHeight + 14}]}>
      <Pressable onPress={() => navigation.goBack()} style={styles.back}>
        <Ionicons name="arrow-back" size={21} color="#fff" />
      </Pressable>
      <View style={styles.headerIcon}>
        <Ionicons name="ticket-outline" size={20} color="#FFFFFF" />
      </View>
      <View style={styles.headerCopy}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.headerSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
};

const Status = ({value}: {value?: string}) => (
  <View
    style={[
      styles.status,
      value === 'Closed' || value === 'Verified'
        ? styles.statusDone
        : value === 'Raised'
          ? styles.statusRaised
          : null,
    ]}
  >
    <Text style={styles.statusText}>{value || 'Unknown'}</Text>
  </View>
);

const REPORT_COLORS: Record<string, string> = {
  Raised: '#60A5FA',
  Assigned: '#A78BFA',
  Open: '#38BDF8',
  Hold: '#FBBF24',
  Resolved: '#34D399',
  Rejected: '#FB7185',
  Closed: '#22C55E',
  Verified: '#2DD4BF',
};
const TREND_COLORS = ['#60A5FA', '#A78BFA', '#34D399', '#FBBF24', '#FB7185'];

const TicketPulse = ({rows, selectedStatus, onSelect}: any) => {
  const data = (Array.isArray(rows) ? rows : []).filter(
    (row: any) => Number(row.total) > 0,
  );
  const total = data.reduce(
    (sum: number, row: any) => sum + (Number(row.total) || 0),
    0,
  );
  const selected =
    data.find((row: any) => row.status === selectedStatus) || data[0];
  const radius = 68;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  if (!data.length || !selected) return null;

  return (
    <View style={styles.pulseCard}>
      <View style={styles.pulseHeading}>
        <View>
          <Text style={styles.pulseEyebrow}>LIVE WORKLOAD</Text>
          <Text style={styles.pulseTitle}>Ticket Pulse</Text>
        </View>
        <Ionicons name="pulse-outline" size={23} color="#5EEAD4" />
      </View>
      <View style={styles.pulseChartRow}>
        <View style={styles.pulseChartWrap}>
          <Svg width={172} height={172} viewBox="0 0 172 172">
            <Circle
              cx={86}
              cy={86}
              r={radius}
              stroke="rgba(255,255,255,.10)"
              strokeWidth={strokeWidth}
              fill="none"
            />
            {data.map((row: any) => {
              const segment = (Number(row.total) / total) * circumference;
              const dash = Math.max(segment - 2, 0);
              const circle = (
                <Circle
                  key={row.status}
                  cx={86}
                  cy={86}
                  r={radius}
                  stroke={REPORT_COLORS[row.status] || ACCENT}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="round"
                  fill="none"
                  rotation={-90}
                  origin="86, 86"
                  onPress={() => onSelect(row.status)}
                />
              );
              offset += segment;
              return circle;
            })}
          </Svg>
          <View pointerEvents="none" style={styles.pulseCenter}>
            <Text style={styles.pulseTotal}>{total}</Text>
            <Text style={styles.pulseTotalLabel}>TOTAL</Text>
          </View>
        </View>
        <View style={styles.pulseSelected}>
          <View
            style={[
              styles.pulseSelectedDot,
              {backgroundColor: REPORT_COLORS[selected.status] || ACCENT},
            ]}
          />
          <Text style={styles.pulseSelectedName}>{selected.status}</Text>
          <Text style={styles.pulseSelectedValue}>
            {selected.total} tickets
          </Text>
          <Text style={styles.pulseSelectedPercent}>
            {((Number(selected.total) / total) * 100).toFixed(1)}% of workload
          </Text>
        </View>
      </View>
      <View style={styles.pulseLegend}>
        {data.map((row: any) => {
          const active = row.status === selected.status;
          return (
            <Pressable
              key={row.status}
              onPress={() => onSelect(row.status)}
              style={[
                styles.pulseLegendItem,
                active ? styles.pulseLegendItemActive : null,
              ]}
            >
              <View
                style={[
                  styles.pulseLegendDot,
                  {backgroundColor: REPORT_COLORS[row.status] || ACCENT},
                ]}
              />
              <Text style={styles.pulseLegendLabel}>{row.status}</Text>
              <Text style={styles.pulseLegendValue}>{row.total}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const MetricCarousel = ({title, eyebrow, icon, rows, variant}: any) => {
  const data = (Array.isArray(rows) ? rows : []).filter(
    (row: any) => Number(row.total) > 0,
  );
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const maximum = Math.max(
    ...data.map((row: any) => Number(row.total) || 0),
    1,
  );
  const selected =
    data.find((row: any) => row.label === selectedLabel) || data[0];
  const total = data.reduce(
    (sum: number, row: any) => sum + (Number(row.total) || 0),
    0,
  );

  useEffect(() => {
    setSelectedLabel(data[0]?.label || null);
  }, [rows]);

  if (!data.length || !selected) return null;

  return (
    <View style={styles.metricCard}>
      <View style={styles.pulseHeading}>
        <View>
          <Text style={styles.pulseEyebrow}>{eyebrow}</Text>
          <Text style={styles.metricTitle}>{title}</Text>
        </View>
        <Ionicons name={icon} size={22} color="#93C5FD" />
      </View>
      <View style={styles.metricFocus}>
        <Text style={styles.metricFocusLabel} numberOfLines={1}>
          {selected.label}
        </Text>
        <Text style={styles.metricFocusValue}>
          {selected.total} tickets |{' '}
          {((Number(selected.total) / total) * 100).toFixed(1)}%
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.metricRail}
      >
        {data.map((row: any, index: number) => {
          const active = row.label === selected.label;
          const color = TREND_COLORS[index % TREND_COLORS.length];
          const share = Number(row.total) / maximum;
          const radius = variant === 'radial' ? 39 : 20 + share * 25;
          const circumference = 2 * Math.PI * 39;
          return (
            <Pressable
              key={String(row.id ?? row.label ?? index)}
              onPress={() => setSelectedLabel(row.label)}
              style={[
                styles.metricItem,
                active ? styles.metricItemActive : null,
              ]}
            >
              <View style={styles.metricVisual}>
                <Svg width={112} height={112} viewBox="0 0 112 112">
                  {variant === 'radial' ? (
                    <>
                      <Circle
                        cx={56}
                        cy={56}
                        r={39}
                        stroke="rgba(255,255,255,.10)"
                        strokeWidth={12}
                        fill="none"
                      />
                      <Circle
                        cx={56}
                        cy={56}
                        r={39}
                        stroke={color}
                        strokeWidth={12}
                        strokeDasharray={`${Math.max(circumference * share - 2, 0)} ${circumference}`}
                        strokeLinecap="round"
                        fill="none"
                        rotation={-90}
                        origin="56, 56"
                      />
                    </>
                  ) : (
                    <Circle
                      cx={56}
                      cy={56}
                      r={radius}
                      fill={color}
                      fillOpacity={0.7}
                    />
                  )}
                </Svg>
                <View pointerEvents="none" style={styles.metricValueCenter}>
                  <Text style={styles.metricValue}>{row.total}</Text>
                  <Text style={styles.metricValueLabel}>TICKETS</Text>
                </View>
              </View>
              <Text style={styles.metricItemLabel} numberOfLines={2}>
                {row.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const TicketTypeLineChart = ({rows}: any) => {
  const data = (Array.isArray(rows) ? rows : []).filter(
    (row: any) => Number(row.total) > 0,
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const total = data.reduce(
    (sum: number, row: any) => sum + (Number(row.total) || 0),
    0,
  );
  const selected = data[selectedIndex] || data[0];

  useEffect(() => {
    setSelectedIndex(0);
  }, [rows]);

  if (!data.length || !selected) return null;

  const chartWidth = 300;
  const lineData = data.map((row: any, index: number) => ({
    value: Number(row.total),
    label:
      String(row.label).length > 9
        ? `${String(row.label).slice(0, 8)}...`
        : String(row.label),
    dataPointColor: TREND_COLORS[index % TREND_COLORS.length],
  }));

  return (
    <View style={styles.metricCard}>
      <View style={styles.pulseHeading}>
        <View>
          <Text style={styles.pulseEyebrow}>REQUEST MIX</Text>
          <Text style={styles.metricTitle}>Ticket Type Chart</Text>
        </View>
        <Ionicons name="git-compare-outline" size={22} color="#67E8F9" />
      </View>
      <View style={styles.typeLineWrap}>
        <LineChart
          data={lineData}
          width={chartWidth}
          height={190}
          areaChart
          stepChart
          color="#67E8F9"
          thickness={2}
          startFillColor="#22D3EE"
          endFillColor="#22D3EE"
          startOpacity={0.24}
          endOpacity={0.01}
          initialSpacing={40}
          spacing={108}
          endSpacing={72}
          disableScroll={false}
          showScrollIndicator
          indicatorColor="white"
          dataPointsColor="#67E8F9"
          dataPointRadius={5}
          yAxisColor="rgba(125,211,252,.28)"
          xAxisColor="rgba(125,211,252,.28)"
          rulesColor="rgba(125,211,252,.14)"
          rulesType="solid"
          noOfSections={4}
          yAxisTextStyle={styles.typeLineAxisText}
          xAxisLabelTextStyle={styles.typeLineAxisText}
          backgroundColor="transparent"
          focusEnabled
          showDataPointOnFocus
          showStripOnFocus
          stripColor="rgba(103,232,249,.38)"
          onFocus={(_: unknown, index: number) => setSelectedIndex(index)}
          isAnimated
          animationDuration={700}
        />
      </View>
      <View style={styles.metricFocus}>
        <Text style={styles.metricFocusLabel} numberOfLines={1}>
          {selected.label}
        </Text>
        <Text style={styles.metricFocusValue}>
          {selected.total} tickets |{' '}
          {((Number(selected.total) / total) * 100).toFixed(1)}%
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.typeLegendRail}
      >
        {data.map((row: any, index: number) => {
          const active = index === selectedIndex;
          return (
            <Pressable
              key={String(row.id ?? row.label ?? index)}
              onPress={() => setSelectedIndex(index)}
              style={[
                styles.typeLegendItem,
                active ? styles.typeLegendItemActive : null,
              ]}
            >
              <View
                style={[
                  styles.pulseLegendDot,
                  {backgroundColor: TREND_COLORS[index % TREND_COLORS.length]},
                ]}
              />
              <Text style={styles.typeLegendLabel} numberOfLines={1}>
                {row.label}
              </Text>
              <Text style={styles.typeLegendValue}>{row.total}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

const ReportTable = ({title, columns, rows, totals, emptyText}: any) => (
  <View style={styles.reportTableSection}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator
      contentContainerStyle={styles.reportTableScroll}
    >
      <View style={styles.reportTable}>
        <View style={[styles.reportTableRow, styles.reportTableHeaderRow]}>
          {columns.map((column: any) => (
            <View
              key={column.key}
              style={[
                styles.reportTableCell,
                styles.reportTableHeaderCell,
                {width: column.width},
              ]}
            >
              <Text style={styles.reportTableHeaderText} numberOfLines={1}>
                {column.label}
              </Text>
            </View>
          ))}
        </View>
        {rows.length ? (
          rows.map((row: any, rowIndex: number) => (
            <View
              key={String(
                row.id ??
                  row.employee_id ??
                  row.category_id ??
                  row.ticket_id ??
                  rowIndex,
              )}
              style={[
                styles.reportTableRow,
                rowIndex % 2 ? styles.reportTableRowAlt : null,
              ]}
            >
              {columns.map((column: any) => (
                <View
                  key={column.key}
                  style={[styles.reportTableCell, {width: column.width}]}
                >
                  <Text style={styles.reportTableText} numberOfLines={1}>
                    {column.render
                      ? column.render(row)
                      : (row[column.key] ?? '-')}
                  </Text>
                </View>
              ))}
            </View>
          ))
        ) : (
          <View style={styles.reportTableEmpty}>
            <Text style={styles.reportMeta}>
              {emptyText || 'No records found.'}
            </Text>
          </View>
        )}
        {totals ? (
          <View style={[styles.reportTableRow, styles.reportTableTotalRow]}>
            {columns.map((column: any) => (
              <View
                key={column.key}
                style={[styles.reportTableCell, {width: column.width}]}
              >
                <Text style={styles.reportTableTotalText} numberOfLines={1}>
                  {column.key === columns[0].key
                    ? 'Grand Total'
                    : (totals[column.key] ?? '-')}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  </View>
);

const SelectSheet = ({visible, title, items, onSelect, onClose}: any) => {
  const {bottomBarHeight} = useAppInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={styles.sheetBackdrop} onPress={onClose}>
          <Pressable
            style={[styles.sheet, {paddingBottom: bottomBarHeight + 18}]}
            onPress={(event) => event.stopPropagation()}
          >
            <Text style={styles.sheetTitle}>{title}</Text>
            <FlatList
              data={items}
              keyExtractor={(item: any) => String(item.id ?? item)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{paddingBottom: bottomBarHeight + 12}}
              renderItem={({item}: any) => (
                <Pressable
                  style={styles.sheetItem}
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                >
                  <Text style={styles.sheetItemText}>
                    {item.label ?? item.name ?? item}
                  </Text>
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const TicketHub = () => {
  const navigation = useNavigation<any>();
  const {bottomBarHeight} = useAppInsets();
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [access, setAccess] = useState({
    dashboard: false,
    list: false,
    create: false,
    assign: false,
    update: false,
    close: false,
    verify: false,
    report: false,
  });
  const load = async () => {
    setLoading(true);
    await PermissionService.loadEmployeeAccess();
    const nextAccess = {
      dashboard: PermissionService.canAccessTicketDashboard(),
      list: PermissionService.canAccessTicketList(),
      create: PermissionService.canAccessTicketCreate(),
      assign: PermissionService.canAccessTicketAssign(),
      update: PermissionService.canAccessTicketUpdate(),
      close: PermissionService.canAccessTicketClose(),
      verify: PermissionService.canAccessTicketVerify(),
      report: PermissionService.canAccessTicketReport(),
    };
    setAccess(nextAccess);
    if (nextAccess.dashboard || nextAccess.list) {
      const result = await TicketSystemService.dashboard();
      if (result.success) setDashboard(result.data);
      else
        Alert.alert(
          'Ticket Management',
          result.message || 'Unable to load dashboard.',
        );
    } else {
      setDashboard(null);
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const firstStatus = dashboard?.status_series?.find(
      (row: any) => Number(row.total) > 0,
    )?.status;
    if (firstStatus) setSelectedStatus(firstStatus);
  }, [dashboard]);
  const cards = [
    [
      'Ticket List',
      'View your accessible tickets',
      'list-outline',
      'TicketList',
    ],
    [
      'Raise Ticket',
      'Create a new support request',
      'add-circle-outline',
      'TicketEditor',
    ],
    [
      'Assign Tickets',
      'Raised tickets awaiting allocation',
      'person-add-outline',
      'TicketList',
      {queue: 'assign'},
    ],
    [
      'My Work Queue',
      'Update assigned ticket progress',
      'construct-outline',
      'TicketList',
      {queue: 'work'},
    ],
    [
      'Close Tickets',
      'Close resolved tickets with completion remarks',
      'checkmark-circle-outline',
      'TicketList',
      {queue: 'close'},
    ],
    [
      'Verify Tickets',
      'Review only closed tickets awaiting your confirmation',
      'shield-checkmark-outline',
      'TicketList',
      {queue: 'verify'},
    ],
    [
      'Completed Tickets',
      'View closed and verified tickets',
      'checkmark-done-outline',
      'TicketList',
      {queue: 'completed'},
    ],
    [
      'Ticket Reports',
      'Engineer and category performance',
      'bar-chart-outline',
      'TicketReport',
    ],
  ];
  const actionTones: Record<string, {color: string; tint: string}> = {
    'Ticket List': {color: '#93C5FD', tint: 'rgba(59,130,246,.25)'},
    'Raise Ticket': {color: '#6EE7B7', tint: 'rgba(16,185,129,.25)'},
    'Assign Tickets': {color: '#C4B5FD', tint: 'rgba(139,92,246,.25)'},
    'My Work Queue': {color: '#67E8F9', tint: 'rgba(6,182,212,.25)'},
    'Close Tickets': {color: '#FDBA74', tint: 'rgba(249,115,22,.25)'},
    'Completed Tickets': {color: '#6EE7B7', tint: 'rgba(16,185,129,.25)'},
    'Verify Tickets': {color: '#86EFAC', tint: 'rgba(34,197,94,.24)'},
    'Ticket Reports': {color: '#F9A8D4', tint: 'rgba(236,72,153,.25)'},
  };
  return (
    <TicketSurface>
      <Header
        title="Ticket Management"
        subtitle="Raise, assign and track support requests"
      />
      <ScrollView
        contentContainerStyle={[
          styles.page,
          {paddingBottom: bottomBarHeight + 28},
        ]}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor="#fff"
          />
        }
      >
        {access.dashboard || access.list ? (
          <>
            <View style={styles.dashboardLead}>
              <Text style={styles.heroEyebrow}>SUPPORT OVERVIEW</Text>
              <Text style={styles.dashboardLeadText}>Ticket at a glance</Text>
            </View>
            <TicketPulse
              rows={dashboard?.status_series}
              selectedStatus={selectedStatus}
              onSelect={setSelectedStatus}
            />
          </>
        ) : null}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickGrid}>
          {cards
            .filter(([title, , , screen]) => {
              if (title === 'Ticket List') return access.list;
              if (screen === 'TicketEditor') return access.create;
              if (title === 'Assign Tickets') return access.assign;
              if (title === 'My Work Queue') return access.update;
              if (title === 'Close Tickets') return access.close;
              if (title === 'Completed Tickets') return access.list;
              if (title === 'Verify Tickets') return access.verify;
              if (screen === 'TicketReport') return access.report;
              return true;
            })
            .map(([title, subtitle, icon, screen, params]) => (
              <Pressable
                key={String(title)}
                style={styles.quickCard}
                onPress={() => navigation.navigate(screen as string, params)}
              >
                <View
                  style={[
                    styles.quickIcon,
                    {backgroundColor: actionTones[String(title)].tint},
                  ]}
                >
                  <Ionicons
                    name={icon as any}
                    size={21}
                    color={actionTones[String(title)].color}
                  />
                </View>
                <View style={styles.quickCopy}>
                  <Text style={styles.quickTitle}>{title}</Text>
                  <Text style={styles.quickText}>{subtitle}</Text>
                </View>
              </Pressable>
            ))}
        </View>
        {access.dashboard || access.list ? (
          <>
            <MetricCarousel
              title="Department Wise Ticket Chart"
              eyebrow="WORKLOAD DISTRIBUTION"
              icon="business-outline"
              rows={dashboard?.department_series}
              variant="radial"
            />
            <TicketTypeLineChart rows={dashboard?.type_series} />
          </>
        ) : null}
      </ScrollView>
    </TicketSurface>
  );
};

export const TicketList = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const queue = route.params?.queue || 'all';
  const emptyFilters = {
    status: null,
    priority: null,
    ticket_type_id: null,
    ticket_category_id: null,
    department_id: null,
    from_date: '',
    to_date: '',
  };
  const [rows, setRows] = useState<TicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<any>(emptyFilters);
  const [draftFilters, setDraftFilters] = useState<any>(emptyFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [picker, setPicker] = useState<string | null>(null);
  const [masters, setMasters] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const load = async (next = 1, append = false) => {
    setLoading(true);
    const result = await TicketSystemService.list({
      queue,
      search,
      ...filters,
      page: next,
      per_page: 20,
    });
    if (result.success) {
      setRows((current) =>
        append ? [...current, ...(result.data || [])] : result.data || [],
      );
      setPage(next);
      setLastPage(result.pagination?.last_page || 1);
    } else Alert.alert('Tickets', result.message || 'Unable to load tickets.');
    setLoading(false);
  };
  useEffect(() => {
    const timeout = setTimeout(() => load(), 350);
    return () => clearTimeout(timeout);
  }, [search, queue, filters]);
  const openFilters = async () => {
    if (!masters) {
      const result = await TicketSystemService.masters();
      if (!result.success) {
        Alert.alert(
          'Filters',
          result.message || 'Unable to load filter options.',
        );
        return;
      }
      setMasters(result.data);
    }
    setDraftFilters(filters);
    setFilterOpen(true);
  };
  const selectFilter = async (key: string, value: any) => {
    const id = value?.id ?? value;
    setDraftFilters((current: any) => ({
      ...current,
      [key]: id,
      ...(key === 'ticket_type_id' ? {ticket_category_id: null} : {}),
    }));
    if (key === 'ticket_type_id') {
      const result = await TicketSystemService.categories(id);
      setCategories(result.data || []);
    }
  };
  const optionLabel = (items: any[], id: any) =>
    items?.find((item) => item.id === id)?.label ||
    items?.find((item) => item.id === id)?.name ||
    '';
  const activeFilters = [
    filters.status && {key: 'status', label: filters.status},
    filters.priority && {key: 'priority', label: filters.priority},
    filters.ticket_type_id && {
      key: 'ticket_type_id',
      label: optionLabel(masters?.ticket_types || [], filters.ticket_type_id),
    },
    filters.ticket_category_id && {
      key: 'ticket_category_id',
      label: optionLabel(categories, filters.ticket_category_id),
    },
    filters.department_id && {
      key: 'department_id',
      label: optionLabel(masters?.departments || [], filters.department_id),
    },
    filters.from_date && {key: 'from_date', label: `From ${filters.from_date}`},
    filters.to_date && {key: 'to_date', label: `To ${filters.to_date}`},
  ].filter(Boolean) as Array<{key: string; label: string}>;
  const title =
    queue === 'assign'
      ? 'Assign Tickets'
      : queue === 'work'
        ? 'My Work Queue'
        : queue === 'close'
          ? 'Close Tickets'
          : queue === 'completed'
            ? 'Completed Tickets'
            : queue === 'verify'
              ? 'Verify Tickets'
              : 'Tickets';
  return (
    <TicketSurface>
      <Header title={title} subtitle="Search loads only the current page" />
      <View style={styles.listPage}>
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Ionicons name="search" size={18} color="rgba(255,255,255,.65)" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Ticket number or title"
              placeholderTextColor="rgba(255,255,255,.48)"
              style={styles.searchInput}
            />
          </View>
          <Pressable style={styles.filterButton} onPress={openFilters}>
            <Ionicons name="options-outline" size={21} color="#fff" />
            {activeFilters.length ? (
              <View style={styles.filterCount}>
                <Text style={styles.filterCountText}>
                  {activeFilters.length}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
        {activeFilters.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChips}
          >
            {activeFilters.map((filter) => (
              <Pressable
                key={filter.key}
                style={styles.filterChip}
                onPress={() =>
                  setFilters((current: any) => ({
                    ...current,
                    [filter.key]: '',
                  }))
                }
              >
                <Text style={styles.filterChipText}>{filter.label}</Text>
                <Ionicons name="close" size={14} color="#CFFAFE" />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <FlatList
          data={rows}
          keyExtractor={(item) => String(item.ticket_id)}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => load()}
              tintColor="#fff"
            />
          }
          renderItem={({item}) => (
            <Pressable
              style={styles.ticketCard}
              onPress={() =>
                navigation.navigate('TicketDetail', {
                  id: item.ticket_id,
                  ticketQueue: queue,
                })
              }
            >
              <View style={styles.ticketTop}>
                <Text style={styles.ticketNo}>{item.ticket_number}</Text>
                <Status value={item.ticket_status} />
              </View>
              <Text style={styles.ticketTitle} numberOfLines={2}>
                {item.issue_title}
              </Text>
              <View style={styles.ticketInfoRow}>
                <View style={styles.ticketDate}>
                  <Ionicons name="calendar-outline" size={14} color="#A5F3FC" />
                  <Text style={styles.ticketDateText}>
                    {item.ticket_date || 'Date unavailable'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.priorityPill,
                    item.priority === 'High'
                      ? styles.priorityHigh
                      : item.priority === 'Medium'
                        ? styles.priorityMedium
                        : styles.priorityLow,
                  ]}
                >
                  <Text style={styles.priorityText}>
                    {item.priority || 'No priority'}
                  </Text>
                </View>
              </View>
              <View style={styles.assigneeRow}>
                <Text style={styles.assigneeText} numberOfLines={1}>
                  {item.engineer_name || 'Unassigned'}
                </Text>
              </View>
              <View style={styles.ticketFooter}>
                <Text style={styles.typeText} numberOfLines={1}>
                  {item.ticket_type_name || 'Unclassified'}
                  {item.ticket_category_name
                    ? ` / ${item.ticket_category_name}`
                    : ''}
                </Text>
                <View style={styles.raisedCorner}>
                  <Text style={styles.raisedCaption}>by</Text>
                  <Text style={styles.raisedCornerName} numberOfLines={1}>
                    {item.creator_name || 'Not recorded'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.ticketMeta, {display: 'none'}]}>
                {item.ticket_type_name || 'Unclassified'} ·{' '}
                {item.priority || 'No priority'}
              </Text>
              <Text style={[styles.ticketMeta, {display: 'none'}]}>
                {item.engineer_name || 'Unassigned'}
              </Text>
            </Pressable>
          )}
          ListEmptyComponent={
            !loading ? (
              <Text style={styles.empty}>No tickets found.</Text>
            ) : null
          }
          onEndReached={() =>
            !loading && page < lastPage && load(page + 1, true)
          }
          onEndReachedThreshold={0.5}
          contentContainerStyle={{paddingBottom: bottomBarHeight + 24}}
        />
      </View>
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={styles.sheetBackdrop}
            onPress={() => setFilterOpen(false)}
          >
            <Pressable
              style={[
                styles.filterSheet,
                {paddingBottom: bottomBarHeight + 18},
              ]}
              onPress={(event) => event.stopPropagation()}
            >
              <View style={styles.filterSheetHeader}>
                <Text style={styles.sheetTitle}>Filter Tickets</Text>
                <Pressable onPress={() => setFilterOpen(false)}>
                  <Ionicons name="close" size={24} color="#fff" />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={
                  Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                }
                contentContainerStyle={styles.filterContent}
              >
                <Pressable
                  style={styles.select}
                  onPress={() => setPicker('status')}
                >
                  <Text style={styles.selectLabel}>Status</Text>
                  <Text style={styles.selectValue}>
                    {draftFilters.status || 'All statuses'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.select}
                  onPress={() => setPicker('priority')}
                >
                  <Text style={styles.selectLabel}>Priority</Text>
                  <Text style={styles.selectValue}>
                    {draftFilters.priority || 'All priorities'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.select}
                  onPress={() => setPicker('type')}
                >
                  <Text style={styles.selectLabel}>Ticket Type</Text>
                  <Text style={styles.selectValue}>
                    {optionLabel(
                      masters?.ticket_types || [],
                      draftFilters.ticket_type_id,
                    ) || 'All types'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.select}
                  onPress={() =>
                    draftFilters.ticket_type_id
                      ? setPicker('category')
                      : Alert.alert('Select a ticket type first.')
                  }
                >
                  <Text style={styles.selectLabel}>Category</Text>
                  <Text style={styles.selectValue}>
                    {optionLabel(categories, draftFilters.ticket_category_id) ||
                      'All categories'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.select}
                  onPress={() => setPicker('department')}
                >
                  <Text style={styles.selectLabel}>Department</Text>
                  <Text style={styles.selectValue}>
                    {optionLabel(
                      masters?.departments || [],
                      draftFilters.department_id,
                    ) || 'All departments'}
                  </Text>
                </Pressable>
                <TextInput
                  style={styles.input}
                  value={draftFilters.from_date}
                  onChangeText={(from_date) =>
                    setDraftFilters((current: any) => ({
                      ...current,
                      from_date,
                    }))
                  }
                  placeholder="From date (YYYY-MM-DD)"
                  placeholderTextColor="rgba(255,255,255,.48)"
                />
                <TextInput
                  style={styles.input}
                  value={draftFilters.to_date}
                  onChangeText={(to_date) =>
                    setDraftFilters((current: any) => ({
                      ...current,
                      to_date,
                    }))
                  }
                  placeholder="To date (YYYY-MM-DD)"
                  placeholderTextColor="rgba(255,255,255,.48)"
                />
              </ScrollView>
              <View style={styles.filterActions}>
                <Pressable
                  style={styles.clearFilters}
                  onPress={() => setDraftFilters(emptyFilters)}
                >
                  <Text style={styles.clearFiltersText}>Clear</Text>
                </Pressable>
                <Pressable
                  style={[styles.primaryButton, styles.filterApply]}
                  onPress={() => {
                    setFilters(draftFilters);
                    setFilterOpen(false);
                  }}
                >
                  <Text style={styles.primaryText}>Apply Filters</Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
      <SelectSheet
        visible={picker !== null}
        title={
          picker === 'status'
            ? 'Status'
            : picker === 'priority'
              ? 'Priority'
              : picker === 'type'
                ? 'Ticket Type'
                : picker === 'category'
                  ? 'Category'
                  : 'Department'
        }
        items={
          picker === 'status'
            ? masters?.statuses || []
            : picker === 'priority'
              ? masters?.priorities || []
              : picker === 'type'
                ? masters?.ticket_types || []
                : picker === 'category'
                  ? categories
                  : masters?.departments || []
        }
        onSelect={(item: any) =>
          selectFilter(
            picker === 'type'
              ? 'ticket_type_id'
              : picker === 'category'
                ? 'ticket_category_id'
                : picker === 'department'
                  ? 'department_id'
                  : picker || 'status',
            item,
          )
        }
        onClose={() => setPicker(null)}
      />
    </TicketSurface>
  );
};

export const TicketEditor = () => {
  const navigation = useNavigation<any>();
  const {bottomBarHeight} = useAppInsets();
  const formBottomSpacing = bottomBarHeight + 96;
  const [masters, setMasters] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<string | null>(null);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [form, setForm] = useState<any>(EMPTY_TICKET_FORM);
  useEffect(() => {
    TicketSystemService.masters().then((result) => {
      if (result.success) {
        setMasters(result.data);
        setForm((current: any) => {
          const defaultDepartment = (result.data?.departments || []).find(
            (department: any) =>
              String(department.id) ===
              String(result.data?.default_department_id),
          );

          if (current.department_id || !defaultDepartment) {
            return current;
          }

          return {
            ...current,
            // Preserve the master-list value so numeric and string IDs both display correctly.
            department_id: defaultDepartment.id,
          };
        });
      } else
        Alert.alert(
          'Ticket',
          result.message || 'Unable to load ticket fields.',
        );
    });
  }, []);
  const select = async (key: string, item: any) => {
    setForm((value: any) => ({
      ...value,
      [key]: item.id ?? item,
      ...(key === 'ticket_type_id' ? {ticket_category_id: null} : {}),
    }));
    if (key === 'ticket_type_id') {
      const result = await TicketSystemService.categories(item.id);
      setCategories(result.data || []);
    }
  };
  const label = (items: any[], id: any) =>
    items?.find((item) => String(item.id) === String(id))?.label ||
    items?.find((item) => String(item.id) === String(id))?.name ||
    'Select';
  const urlRequired = (masters?.url_required_ticket_type_ids || []).some(
    (id: any) => String(id) === String(form.ticket_type_id),
  );
  const addAttachments = async () => {
    const selectedFiles = await fileUploadService.pickFiles(true);
    if (!selectedFiles.length) {
      return;
    }

    const validFiles = selectedFiles.filter(
      (file) => fileUploadService.validateFile(file).valid,
    );
    const invalidFile = selectedFiles.find(
      (file) => !fileUploadService.validateFile(file).valid,
    );

    if (invalidFile) {
      const validation = fileUploadService.validateFile(invalidFile);
      Alert.alert('Attachment skipped', validation.error || 'Invalid file.');
    }

    if (!validFiles.length) {
      return;
    }

    setFiles((current) => [
      ...current,
      ...validFiles.filter(
        (file) => !current.some((existing) => existing.uri === file.uri),
      ),
    ]);
  };
  const removeAttachment = (uri: string) => {
    setFiles((current) => current.filter((file) => file.uri !== uri));
  };
  const submit = async () => {
    if (!form.department_id) {
      Alert.alert(
        'Department unavailable',
        'Your employee profile does not have a valid department mapping. Please contact the administrator.',
      );
      return;
    }

    if (
      !form.ticket_type_id ||
      !form.ticket_category_id ||
      !form.issue_title.trim() ||
      (urlRequired && !form.url.trim())
    ) {
      Alert.alert(
        'Required fields',
        urlRequired
          ? 'Department, type, category, issue title and related URL are required.'
          : 'Department, type, category and issue title are required.',
      );
      return;
    }
    setSaving(true);
    const result = await TicketSystemService.create(form, files);
    setSaving(false);
    if (result.success) {
      // Keep the user on Raise Ticket, ready for the next request.
      setFiles([]);
      setCategories([]);
      setForm((current: any) => ({
        ...EMPTY_TICKET_FORM,
        department_id: current.department_id,
      }));
      Alert.alert(
        'Ticket raised',
        result.message || 'Ticket and attachments saved successfully.',
      );
    } else
      Alert.alert(
        'Unable to raise ticket',
        result.message || 'Please try again.',
      );
  };
  return (
    <TicketSurface>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Header
          title="Raise Ticket"
          subtitle="Only required details are sent"
        />
        <ScrollView
          style={styles.flex}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          contentContainerStyle={[
            styles.form,
            {paddingBottom: formBottomSpacing},
          ]}
        >
          <Text style={styles.sectionTitle}>Request Details</Text>
          <View style={[styles.select, styles.readOnlySelect]}>
            <Text style={styles.selectLabel}>Department</Text>
            <Text style={styles.selectValue}>
              {form.department_id
                ? label(masters?.departments || [], form.department_id)
                : 'Loading profile department...'}
            </Text>
          </View>
          <Pressable style={styles.select} onPress={() => setSheet('type')}>
            <Text style={styles.selectLabel}>Ticket Type</Text>
            <Text style={styles.selectValue}>
              {label(masters?.ticket_types || [], form.ticket_type_id)}
            </Text>
          </Pressable>
          <Pressable
            style={styles.select}
            onPress={() =>
              form.ticket_type_id
                ? setSheet('category')
                : Alert.alert('Select type first')
            }
          >
            <Text style={styles.selectLabel}>Category</Text>
            <Text style={styles.selectValue}>
              {label(categories, form.ticket_category_id)}
            </Text>
          </Pressable>
          <Pressable style={styles.select} onPress={() => setSheet('priority')}>
            <Text style={styles.selectLabel}>Priority</Text>
            <Text style={styles.selectValue}>{form.priority}</Text>
          </Pressable>
          <TextInput
            style={styles.input}
            value={form.issue_title}
            onChangeText={(issue_title) =>
              setForm((v: any) => ({...v, issue_title}))
            }
            placeholder="Issue title"
            placeholderTextColor="rgba(255,255,255,.48)"
          />
          <TextInput
            style={[styles.input, styles.area]}
            multiline
            value={form.request_remarks}
            onChangeText={(request_remarks) =>
              setForm((v: any) => ({...v, request_remarks}))
            }
            placeholder="Describe the issue"
            placeholderTextColor="rgba(255,255,255,.48)"
          />
          <TextInput
            style={styles.input}
            value={form.url}
            onChangeText={(url) => setForm((v: any) => ({...v, url}))}
            placeholder={
              urlRequired ? 'Related URL (required)' : 'Related URL (optional)'
            }
            placeholderTextColor="rgba(255,255,255,.48)"
          />
          <Pressable style={styles.select} onPress={addAttachments}>
            <Text style={styles.selectLabel}>Attachments</Text>
            <Text style={styles.selectValue}>
              {files.length
                ? `Add more files (${files.length} selected)`
                : 'Select file(s) (optional)'}
            </Text>
          </Pressable>
          {files.length ? (
            <View style={styles.attachmentList}>
              {files.map((file) => (
                <View key={file.uri} style={styles.attachmentRow}>
                  <Ionicons name="document-outline" size={18} color="#A5F3FC" />
                  <View style={styles.attachmentCopy}>
                    <Text style={styles.attachmentName} numberOfLines={1}>
                      {file.name}
                    </Text>
                    <Text style={styles.attachmentMeta}>
                      {fileUploadService.formatFileSize(file.size)}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.attachmentRemove}
                    onPress={() => removeAttachment(file.uri)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${file.name}`}
                  >
                    <Ionicons name="close" size={18} color="#FECACA" />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          <Pressable
            style={styles.primaryButton}
            onPress={submit}
            disabled={saving}
          >
            <Text style={styles.primaryText}>
              {saving ? 'Raising...' : 'Raise Ticket'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
      <SelectSheet
        visible={sheet !== null}
        title={
          sheet === 'department'
            ? 'Department'
            : sheet === 'type'
              ? 'Ticket Type'
              : sheet === 'category'
                ? 'Category'
                : 'Priority'
        }
        items={
          sheet === 'department'
            ? masters?.departments || []
            : sheet === 'type'
              ? masters?.ticket_types || []
              : sheet === 'category'
                ? categories
                : masters?.priorities || []
        }
        onSelect={(item: any) =>
          select(
            sheet === 'department'
              ? 'department_id'
              : sheet === 'type'
                ? 'ticket_type_id'
                : sheet === 'category'
                  ? 'ticket_category_id'
                  : 'priority',
            item,
          )
        }
        onClose={() => setSheet(null)}
      />
    </TicketSurface>
  );
};

export const TicketDetail = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    const result = await TicketSystemService.detail(route.params.id);
    if (result.success) setTicket(result.data);
    else Alert.alert('Ticket', result.message || 'Unable to load ticket.');
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [route.params.id]);
  const openAttachment = async (attachment: any) => {
    if (!attachment?.url) {
      Alert.alert(
        'Attachment unavailable',
        'This attachment does not have a valid file link.',
      );
      return;
    }

    try {
      await SessionGuardService.runExternalActivity(
        'ticket_attachment_viewer',
        async () => {
          const supported = await Linking.canOpenURL(attachment.url);
          if (!supported) throw new Error('Unsupported file link');
          await Linking.openURL(attachment.url);
        },
      );
    } catch {
      Alert.alert(
        'Unable to open attachment',
        'Please try again or contact support if the file is no longer available.',
      );
    }
  };
  if (loading)
    return (
      <TicketSurface>
        <Header title="Ticket" />
        <ActivityIndicator color="#fff" style={styles.loader} />
      </TicketSurface>
    );
  if (!ticket) return null;
  const actions = [
    ['can_assign', 'Assign', 'assign'],
    ['can_update', 'Update', 'update'],
    ['can_close', 'Close', 'close'],
    ['can_verify', 'Verify', 'verify'],
  ];
  const actionKeyByQueue: Record<string, string> = {
    assign: 'can_assign',
    work: 'can_update',
    close: 'can_close',
    verify: 'can_verify',
  };
  const allowedAction = actionKeyByQueue[route.params?.ticketQueue];
  return (
    <TicketSurface>
      <Header title={ticket.ticket_number} subtitle={ticket.ticket_status} />
      <ScrollView
        contentContainerStyle={[
          styles.form,
          {paddingBottom: bottomBarHeight + 32},
        ]}
      >
        <View style={styles.detailCard}>
          <View style={styles.ticketTop}>
            <Text style={styles.ticketTitle}>{ticket.issue_title}</Text>
            <Status value={ticket.ticket_status} />
          </View>
          <Text style={styles.ticketMeta}>
            {ticket.ticket_type_name || 'Unclassified'} ·{' '}
            {ticket.ticket_category_name || 'No category'}
          </Text>
          <Text style={styles.detailLabel}>Priority</Text>
          <Text style={styles.detailValue}>{ticket.priority || 'Not set'}</Text>
          <Text style={styles.detailLabel}>Raised by</Text>
          <Text style={styles.detailValue}>
            {ticket.creator_name || 'Not recorded'}
          </Text>
          <Text style={styles.detailLabel}>Assigned to</Text>
          <Text style={styles.detailValue}>
            {ticket.engineer_first_name
              ? `${ticket.engineer_first_name} ${ticket.engineer_last_name || ''}`
              : 'Unassigned'}
          </Text>
          <Text style={styles.detailLabel}>Remarks</Text>
          <Text style={styles.detailValue}>
            {ticket.request_remarks || 'No remarks'}
          </Text>
          <Text style={styles.detailLabel}>Closing remarks</Text>
          <Text style={styles.detailValue}>
            {ticket.close_remarks || 'Not closed'}
          </Text>
          <Text style={styles.detailLabel}>Requested date</Text>
          <Text style={styles.detailValue}>
            {ticket.requested_date || 'Not assigned'}
          </Text>
          <Text style={styles.detailLabel}>Work started</Text>
          <Text style={styles.detailValue}>
            {ticket.start_date || 'Not started'}
          </Text>
          <Text style={styles.detailLabel}>Work completed</Text>
          <Text style={styles.detailValue}>
            {ticket.end_date || 'Not completed'}
          </Text>
        </View>
        {(ticket.attachments || []).length ? (
          <>
            <Text style={styles.sectionTitle}>Attachments</Text>
            <View style={styles.attachmentList}>
              {ticket.attachments.map((attachment: any, index: number) => (
                <Pressable
                  key={`${attachment.path || attachment.name}-${index}`}
                  style={styles.attachmentRow}
                  onPress={() => openAttachment(attachment)}
                >
                  <Ionicons name="document-outline" size={18} color="#A5F3FC" />
                  <View style={styles.attachmentCopy}>
                    <Text style={styles.attachmentName} numberOfLines={1}>
                      {attachment.name || 'Attachment'}
                    </Text>
                    <Text style={styles.attachmentMeta}>
                      Tap to view or download
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={18} color="#A5F3FC" />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        <Text style={styles.sectionTitle}>Timeline</Text>
        {(ticket.history || []).map((event: any) => (
          <View key={event.ticket_status_history_id} style={styles.timeline}>
            <View style={styles.dot} />
            <View>
              <Text style={styles.timelineStatus}>{event.to_status}</Text>
              <Text style={styles.timelineText}>
                {event.remarks || 'No remarks'} · {event.action_at}
              </Text>
            </View>
          </View>
        ))}
        {actions
          .filter(([key]) => ticket.permissions?.[key] && key === allowedAction)
          .map(([, label, action]) => (
            <Pressable
              key={action}
              style={styles.primaryButton}
              onPress={() =>
                navigation.navigate('TicketAction', {
                  id: ticket.ticket_id,
                  action,
                })
              }
            >
              <Text style={styles.primaryText}>{label} Ticket</Text>
            </Pressable>
          ))}
      </ScrollView>
    </TicketSurface>
  );
};

export const TicketAction = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const action = route.params.action;
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState('Open');
  const [engineers, setEngineers] = useState<any[]>([]);
  const [engineerId, setEngineerId] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'engineer' | 'status' | null>(null);
  const [saving, setSaving] = useState(false);
  const [ticket, setTicket] = useState<any>(null);
  const [datePickerTarget, setDatePickerTarget] = useState<
    'requested' | 'expected' | 'start' | 'end' | null
  >(null);
  const [requestedDate, setRequestedDate] = useState(new Date());
  const [expectedDate, setExpectedDate] = useState<Date | null>(null);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const submitInFlight = useRef(false);
  useEffect(() => {
    TicketSystemService.detail(route.params.id).then((result) => {
      if (!result.success || !result.data) return;
      const detail = result.data;
      setTicket(detail);
      setRequestedDate(parseTicketDate(detail.requested_date));
      setExpectedDate(
        detail.expected_date && !String(detail.expected_date).startsWith('0000')
          ? parseTicketDate(detail.expected_date)
          : null,
      );
      setStartDate(
        detail.start_date && !String(detail.start_date).startsWith('0000')
          ? parseTicketDate(detail.start_date)
          : null,
      );
      setEndDate(
        detail.end_date && !String(detail.end_date).startsWith('0000')
          ? parseTicketDate(detail.end_date)
          : null,
      );
    });

    if (action === 'assign') {
      setStatus('Assigned');
      TicketSystemService.masters().then((result) =>
        setEngineers(result.data?.engineers || []),
      );
    }
  }, [action]);
  const submit = async () => {
    if (submitInFlight.current || saving) {
      return;
    }

    if (action === 'assign' && !engineerId) {
      Alert.alert('Select engineer', 'Choose an engineer before assigning.');
      return;
    }

    if (action === 'close' && (!startDate || !endDate)) {
      Alert.alert(
        'Dates required',
        'Select both the work start and work completed dates.',
      );
      return;
    }

    if (action === 'close' && startDate && endDate && endDate < startDate) {
      Alert.alert(
        'Invalid dates',
        'Work completed date cannot be before the start date.',
      );
      return;
    }

    submitInFlight.current = true;
    setSaving(true);
    try {
      let result: any;
      if (action === 'assign')
        result = await TicketSystemService.assign(route.params.id, {
          engineer_id: engineerId,
          requested_date: toTicketDate(requestedDate),
          status,
          remarks,
        });
      else if (action === 'close')
        result = await TicketSystemService.close(route.params.id, {
          start_date: toTicketDateTime(startDate!),
          end_date: toTicketDateTime(endDate!),
          closing_remarks: remarks,
        });
      else if (action === 'verify')
        result = await TicketSystemService.verify(route.params.id, {
          result: status === 'Verified' ? 'accepted' : 'reopen',
          feedback: remarks,
        });
      else
        result = await TicketSystemService.update(route.params.id, {
          status,
          remarks,
          expected_date: expectedDate ? toTicketDate(expectedDate) : undefined,
        });

      if (result.success) {
        Alert.alert('Ticket', result.message || 'Saved successfully.');
        const queueByAction: Record<string, string> = {
          assign: 'assign',
          update: 'work',
          close: 'close',
          verify: 'verify',
        };
        // Remove the completed action/detail stack, then mount a fresh workflow queue.
        navigation.reset({
          index: 1,
          routes: [
            {name: 'TicketHub'},
            {
              name: 'TicketList',
              params: {
                queue: queueByAction[action] || 'all',
                refreshAt: Date.now(),
              },
            },
          ],
        });
        return;
      }

      Alert.alert('Ticket', result.message || 'Unable to save.');
    } catch (error: any) {
      Alert.alert(
        'Ticket',
        error?.message || 'Unable to save. Please try again.',
      );
    } finally {
      setSaving(false);
      submitInFlight.current = false;
    }
  };
  const title =
    action === 'assign'
      ? 'Assign Ticket'
      : action === 'close'
        ? 'Close Ticket'
        : action === 'verify'
          ? 'Verify Ticket'
          : 'Update Ticket';
  const selectedPickerDate =
    datePickerTarget === 'requested'
      ? requestedDate
      : datePickerTarget === 'expected'
        ? expectedDate || new Date()
        : datePickerTarget === 'start'
          ? startDate || new Date()
          : endDate || startDate || new Date();
  const selectDate = (value: Date) => {
    if (datePickerTarget === 'requested') setRequestedDate(value);
    if (datePickerTarget === 'expected') setExpectedDate(value);
    if (datePickerTarget === 'start') setStartDate(value);
    if (datePickerTarget === 'end') setEndDate(value);
    setDatePickerTarget(null);
  };
  return (
    <TicketSurface>
      <Header title={title} />
      <KeyboardAwareScrollView
        enableOnAndroid
        extraScrollHeight={28}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.form,
          {paddingBottom: bottomBarHeight + 32},
        ]}
      >
        {action === 'assign' ? (
          <>
            <Pressable
              style={styles.select}
              onPress={() => setSheet('engineer')}
            >
              <Text style={styles.selectLabel}>Engineer</Text>
              <Text style={styles.selectValue}>
                {engineers.find((item) => item.id === engineerId)?.label ||
                  'Select engineer'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.select}
              onPress={() => setDatePickerTarget('requested')}
            >
              <Text style={styles.selectLabel}>Request date</Text>
              <Text style={styles.selectValue}>
                {ticketDateLabel(requestedDate)}
              </Text>
            </Pressable>
            <Pressable style={styles.select} onPress={() => setSheet('status')}>
              <Text style={styles.selectLabel}>Assignment status</Text>
              <Text style={styles.selectValue}>{status}</Text>
            </Pressable>
          </>
        ) : null}
        {action === 'update' ? (
          <>
            <Pressable style={styles.select} onPress={() => setSheet('status')}>
              <Text style={styles.selectLabel}>Update status</Text>
              <Text style={styles.selectValue}>{status}</Text>
            </Pressable>
            <Pressable
              style={styles.select}
              onPress={() => setDatePickerTarget('expected')}
            >
              <Text style={styles.selectLabel}>
                Expected delivery date (optional)
              </Text>
              <Text style={styles.selectValue}>
                {ticketDateLabel(expectedDate)}
              </Text>
            </Pressable>
          </>
        ) : null}
        {action === 'close' ? (
          <>
            <Pressable
              style={styles.select}
              onPress={() => setDatePickerTarget('start')}
            >
              <Text style={styles.selectLabel}>Work start date and time</Text>
              <Text style={styles.selectValue}>
                {ticketDateLabel(startDate, true)}
              </Text>
            </Pressable>
            <Pressable
              style={styles.select}
              onPress={() => setDatePickerTarget('end')}
            >
              <Text style={styles.selectLabel}>
                Work completed date and time
              </Text>
              <Text style={styles.selectValue}>
                {ticketDateLabel(endDate, true)}
              </Text>
            </Pressable>
          </>
        ) : null}
        {action === 'verify' ? (
          <Pressable
            style={styles.select}
            onPress={() =>
              setStatus(status === 'Verified' ? 'Open' : 'Verified')
            }
          >
            <Text style={styles.selectLabel}>Tap to choose result</Text>
            <Text style={styles.selectValue}>
              {status === 'Verified' ? 'Accept resolution' : 'Reopen ticket'}
            </Text>
          </Pressable>
        ) : null}
        <TextInput
          style={[styles.input, styles.area]}
          multiline
          value={remarks}
          onChangeText={setRemarks}
          placeholder={
            action === 'close' ? 'Closing remarks are required' : 'Remarks'
          }
          placeholderTextColor="rgba(255,255,255,.48)"
        />
        <Pressable
          style={styles.primaryButton}
          onPress={submit}
          disabled={saving || (action === 'assign' && !engineerId)}
        >
          <Text style={styles.primaryText}>{saving ? 'Saving...' : title}</Text>
        </Pressable>
      </KeyboardAwareScrollView>
      <SelectSheet
        visible={sheet !== null}
        title={sheet === 'engineer' ? 'Assign engineer' : 'Ticket status'}
        items={
          sheet === 'engineer'
            ? engineers
            : (action === 'assign'
                ? ['Assigned', 'Hold', 'Rejected']
                : ['Open', 'Resolved', 'Rejected']
              ).map((value) => ({id: value, label: value}))
        }
        onSelect={(item: any) => {
          if (sheet === 'engineer') setEngineerId(item.id);
          else setStatus(item.id);
        }}
        onClose={() => setSheet(null)}
      />
      <DateTimePickerModal
        isVisible={datePickerTarget !== null}
        mode={
          datePickerTarget === 'requested' || datePickerTarget === 'expected'
            ? 'date'
            : 'datetime'
        }
        date={selectedPickerDate}
        minimumDate={
          datePickerTarget === 'requested'
            ? new Date()
            : datePickerTarget === 'expected'
              ? requestedDate
              : datePickerTarget === 'end' && startDate
                ? startDate
                : ticket?.ticket_date
                  ? parseTicketDate(ticket.ticket_date)
                  : undefined
        }
        maximumDate={
          datePickerTarget === 'requested'
            ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            : datePickerTarget === 'start' || datePickerTarget === 'end'
              ? new Date()
              : undefined
        }
        onCancel={() => setDatePickerTarget(null)}
        onConfirm={selectDate}
      />
    </TicketSurface>
  );
};

export const TicketReport = () => {
  const {bottomBarHeight} = useAppInsets();
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showTeamPerformance, setShowTeamPerformance] = useState(false);
  const [ticketDetails, setTicketDetails] = useState<any[]>([]);
  const [detailsPagination, setDetailsPagination] = useState<any>(null);
  const [loadingMoreDetails, setLoadingMoreDetails] = useState(false);
  const load = async () => {
    setLoading(true);
    const [result, detailsResult] = await Promise.all([
      TicketSystemService.report(from, to),
      TicketSystemService.reportTickets(from, to),
    ]);
    setLoading(false);
    if (result.success) {
      setReport(result.data);
      setShowTeamPerformance(false);
    } else
      Alert.alert('Ticket reports', result.message || 'Unable to load report.');
    if (detailsResult.success) {
      setTicketDetails(detailsResult.data || []);
      setDetailsPagination(detailsResult.pagination);
    } else {
      setTicketDetails([]);
      setDetailsPagination(null);
    }
  };
  const loadMoreDetails = async () => {
    if (
      loadingMoreDetails ||
      !detailsPagination ||
      detailsPagination.current_page >= detailsPagination.last_page
    )
      return;
    setLoadingMoreDetails(true);
    const result = await TicketSystemService.reportTickets(
      from,
      to,
      detailsPagination.current_page + 1,
    );
    setLoadingMoreDetails(false);
    if (result.success) {
      setTicketDetails((current) => [...current, ...(result.data || [])]);
      setDetailsPagination(result.pagination);
    } else
      Alert.alert(
        'Ticket reports',
        result.message || 'Unable to load more tickets.',
      );
  };
  const totalFor = (rows: any[], key: string) =>
    rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
  const teamColumns = [
    {key: 'employee_name', label: 'Employee Name', width: 180},
    {key: 'total', label: 'Total', width: 76},
    {key: 'in_progress', label: 'Progress', width: 90},
    {key: 'hold', label: 'Hold', width: 70},
    {key: 'rejected', label: 'Rejected', width: 88},
    {key: 'completed', label: 'Closed', width: 96},
  ];
  const categoryColumns = [
    {key: 'category', label: 'Category', width: 190},
    {key: 'raised', label: 'Raised', width: 74},
    {key: 'assigned', label: 'Assigned', width: 84},
    {key: 'open', label: 'Open', width: 70},
    {key: 'hold', label: 'Hold', width: 70},
    {key: 'resolved', label: 'Resolved', width: 88},
    {key: 'rejected', label: 'Rejected', width: 88},
    {key: 'closed', label: 'Closed', width: 96},
    {key: 'total', label: 'Total', width: 76},
  ];
  const ticketColumns = [
    {key: 'ticket_number', label: 'Ticket No', width: 125},
    {key: 'ticket_date', label: 'Ticket Date', width: 108},
    {key: 'raised_by', label: 'Raised By', width: 145},
    {key: 'department', label: 'Department', width: 160},
    {key: 'ticket_type', label: 'Ticket Type', width: 150},
    {key: 'category', label: 'Category', width: 160},
    {key: 'assigned_to', label: 'Assigned To', width: 150},
    {key: 'status', label: 'Status', width: 105},
    {key: 'resolution_date', label: 'Resolution Date', width: 132},
    {key: 'closed_date', label: 'Closed Date', width: 112},
  ];
  return (
    <TicketSurface>
      <Header
        title="Ticket Reports"
        subtitle="Charts and performance by date"
      />
      <KeyboardAwareScrollView
        enableOnAndroid
        extraHeight={bottomBarHeight + 24}
        extraScrollHeight={bottomBarHeight + 56}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.form,
          {paddingBottom: bottomBarHeight + 84},
        ]}
      >
        <Text style={styles.sectionTitle}>Date Range</Text>
        <TextInput
          style={styles.input}
          value={from}
          onChangeText={setFrom}
          placeholder="From (YYYY-MM-DD)"
          placeholderTextColor="rgba(255,255,255,.48)"
        />
        <TextInput
          style={styles.input}
          value={to}
          onChangeText={setTo}
          placeholder="To (YYYY-MM-DD)"
          placeholderTextColor="rgba(255,255,255,.48)"
        />
        <Pressable
          style={styles.primaryButton}
          onPress={load}
          disabled={loading}
        >
          <Text style={styles.primaryText}>
            {loading ? 'Loading...' : 'Load Report'}
          </Text>
        </Pressable>
        {report ? (
          <>
            {report.permissions?.can_team_performance ? (
              <Pressable
                style={styles.teamPerformanceButton}
                onPress={() => setShowTeamPerformance((value) => !value)}
              >
                <Ionicons name="people-outline" size={19} color="#05231F" />
                <Text style={styles.primaryText}>
                  {showTeamPerformance
                    ? 'Hide Team Performance'
                    : 'Team Performance'}
                </Text>
              </Pressable>
            ) : null}
            {showTeamPerformance ? (
              <ReportTable
                title="Employee Tickets"
                columns={teamColumns}
                rows={report.team_performance || []}
                totals={{
                  total: totalFor(report.team_performance || [], 'total'),
                  in_progress: totalFor(
                    report.team_performance || [],
                    'in_progress',
                  ),
                  hold: totalFor(report.team_performance || [], 'hold'),
                  rejected: totalFor(report.team_performance || [], 'rejected'),
                  completed: totalFor(
                    report.team_performance || [],
                    'completed',
                  ),
                }}
              />
            ) : null}
            <ReportTable
              title="Ticket Category Summary"
              columns={categoryColumns}
              rows={report.categories || []}
              totals={{
                raised: totalFor(report.categories || [], 'raised'),
                assigned: totalFor(report.categories || [], 'assigned'),
                open: totalFor(report.categories || [], 'open'),
                hold: totalFor(report.categories || [], 'hold'),
                resolved: totalFor(report.categories || [], 'resolved'),
                rejected: totalFor(report.categories || [], 'rejected'),
                closed: totalFor(report.categories || [], 'closed'),
                total: totalFor(report.categories || [], 'total'),
              }}
            />
            <ReportTable
              title={`Ticket Details (${detailsPagination?.total || 0})`}
              columns={ticketColumns}
              rows={ticketDetails}
              emptyText="No tickets found for this date range."
            />
            {detailsPagination &&
            detailsPagination.current_page < detailsPagination.last_page ? (
              <Pressable
                style={styles.loadMoreButton}
                onPress={loadMoreDetails}
                disabled={loadingMoreDetails}
              >
                <Text style={styles.loadMoreText}>
                  {loadingMoreDetails ? 'Loading...' : 'Load More Tickets'}
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </KeyboardAwareScrollView>
    </TicketSurface>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  surface: {flex: 1},
  flex: {flex: 1},
  page: {padding: 18, paddingBottom: 42},
  listPage: {flex: 1, paddingHorizontal: 18},
  header: {
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,.42)',
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    backgroundColor: '#0D9488',
  },
  back: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: CARD,
  },
  headerCopy: {marginLeft: 10, flex: 1},
  headerTitle: {fontSize: 19, fontWeight: '800', color: '#fff'},
  headerSubtitle: {fontSize: 12, color: 'rgba(255,255,255,.65)', marginTop: 2},
  hero: {paddingVertical: 20},
  dashboardLead: {paddingTop: 6, paddingBottom: 14},
  dashboardLeadText: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '800',
    marginTop: 4,
  },
  heroEyebrow: {
    color: ACCENT,
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: '800',
  },
  heroTitle: {color: '#fff', fontSize: 29, fontWeight: '800', marginTop: 5},
  heroText: {
    color: 'rgba(255,255,255,.7)',
    fontSize: 14,
    marginTop: 7,
    lineHeight: 20,
  },
  kpiRail: {gap: 10, paddingRight: 18},
  kpiCard: {
    width: 142,
    minHeight: 78,
    backgroundColor: 'rgba(15,23,42,.32)',
    borderWidth: 1,
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {fontSize: 23, fontWeight: '900', lineHeight: 26},
  kpiLabel: {fontSize: 11, color: 'rgba(255,255,255,.68)', marginTop: 2},
  pulseCard: {
    marginTop: 16,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(94,234,212,.30)',
    backgroundColor: 'rgba(15,23,42,.34)',
  },
  pulseHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pulseEyebrow: {
    color: '#5EEAD4',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  pulseTitle: {color: '#fff', fontSize: 20, fontWeight: '900', marginTop: 3},
  pulseChartRow: {
    minHeight: 190,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pulseChartWrap: {
    width: 172,
    height: 172,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseCenter: {position: 'absolute', alignItems: 'center'},
  pulseTotal: {color: '#fff', fontSize: 29, fontWeight: '900'},
  pulseTotalLabel: {
    color: 'rgba(255,255,255,.64)',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  pulseSelected: {flex: 1, minWidth: 102, paddingRight: 4},
  pulseSelectedDot: {width: 10, height: 10, borderRadius: 5, marginBottom: 9},
  pulseSelectedName: {color: '#fff', fontSize: 17, fontWeight: '900'},
  pulseSelectedValue: {
    color: '#D1FAE5',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 5,
  },
  pulseSelectedPercent: {
    color: 'rgba(255,255,255,.66)',
    fontSize: 11,
    marginTop: 3,
  },
  pulseLegend: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4},
  pulseLegendItem: {
    width: '48.6%',
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,.05)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  pulseLegendItemActive: {
    backgroundColor: 'rgba(45,212,191,.18)',
    borderWidth: 1,
    borderColor: 'rgba(94,234,212,.42)',
  },
  pulseLegendDot: {width: 8, height: 8, borderRadius: 4, marginRight: 7},
  pulseLegendLabel: {
    flex: 1,
    color: 'rgba(255,255,255,.84)',
    fontSize: 11,
    fontWeight: '700',
  },
  pulseLegendValue: {color: '#fff', fontSize: 12, fontWeight: '900'},
  metricCard: {
    marginTop: 20,
    padding: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,.27)',
    backgroundColor: 'rgba(15,23,42,.34)',
  },
  metricTitle: {color: '#fff', fontSize: 18, fontWeight: '900', marginTop: 3},
  metricFocus: {
    marginTop: 15,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(96,165,250,.14)',
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,.24)',
  },
  metricFocusLabel: {color: '#DBEAFE', fontSize: 14, fontWeight: '900'},
  metricFocusValue: {
    color: 'rgba(255,255,255,.72)',
    fontSize: 12,
    marginTop: 3,
  },
  metricRail: {gap: 10, paddingTop: 14, paddingRight: 10},
  metricItem: {
    width: 136,
    minHeight: 174,
    padding: 10,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,.05)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  metricItemActive: {
    backgroundColor: 'rgba(96,165,250,.14)',
    borderColor: 'rgba(147,197,253,.42)',
  },
  metricVisual: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValueCenter: {position: 'absolute', alignItems: 'center'},
  metricValue: {color: '#fff', fontSize: 20, fontWeight: '900'},
  metricValueLabel: {
    color: 'rgba(255,255,255,.62)',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  metricItemLabel: {
    color: 'rgba(255,255,255,.88)',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
    marginTop: 6,
    textAlign: 'center',
  },
  typeLineWrap: {paddingTop: 18, overflow: 'hidden'},
  typeLineAxisText: {color: 'rgba(165,243,252,.72)', fontSize: 9},
  typeLegendRail: {gap: 8, paddingTop: 14, paddingRight: 12},
  typeLegendItem: {
    width: 148,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,.05)',
  },
  typeLegendItemActive: {
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,.52)',
    backgroundColor: 'rgba(139,92,246,.18)',
  },
  typeLegendLabel: {
    flex: 1,
    color: 'rgba(255,255,255,.84)',
    fontSize: 11,
    fontWeight: '700',
  },
  typeLegendValue: {color: '#fff', fontSize: 12, fontWeight: '900'},
  sectionTitle: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 17,
    marginTop: 24,
    marginBottom: 11,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  quickCard: {
    width: '48.2%',
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 18,
    padding: 14,
    minHeight: 148,
    marginBottom: 11,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCopy: {marginTop: 13},
  quickTitle: {color: '#fff', fontSize: 14, fontWeight: '800'},
  quickText: {
    color: 'rgba(255,255,255,.63)',
    fontSize: 11,
    marginTop: 5,
    lineHeight: 16,
  },
  recentHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewAll: {color: '#A5F3FC', fontSize: 12, fontWeight: '800', marginTop: 15},
  recentPanel: {
    backgroundColor: 'rgba(15,23,42,.29)',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 18,
    overflow: 'hidden',
  },
  recentRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,.08)',
  },
  recentCopy: {flex: 1, marginRight: 10},
  recentNo: {color: '#A5F3FC', fontSize: 10, fontWeight: '800'},
  recentTitle: {color: '#fff', fontSize: 13, fontWeight: '700', marginTop: 3},
  searchRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  search: {
    flex: 1,
    height: 46,
    marginVertical: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: CARD,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
  },
  searchInput: {flex: 1, color: '#fff', marginLeft: 8, fontSize: 14},
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(32,198,183,.22)',
    borderColor: 'rgba(165,243,252,.42)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterCount: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FB7185',
    borderWidth: 1,
    borderColor: '#fff',
  },
  filterCountText: {color: '#fff', fontSize: 10, fontWeight: '900'},
  filterChips: {paddingBottom: 12, gap: 8},
  filterChip: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: 'rgba(32,198,183,.17)',
    borderColor: 'rgba(165,243,252,.32)',
    borderWidth: 1,
  },
  filterChipText: {color: '#CFFAFE', fontSize: 11, fontWeight: '700'},
  ticketCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 15,
    marginBottom: 10,
  },
  ticketTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  ticketNo: {color: '#A5F3FC', fontWeight: '900', fontSize: 15},
  ticketTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
    marginTop: 7,
  },
  ticketMeta: {color: 'rgba(255,255,255,.66)', fontSize: 12, marginTop: 6},
  ticketInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 11,
  },
  ticketDate: {flexDirection: 'row', alignItems: 'center', gap: 5},
  ticketDateText: {
    color: 'rgba(255,255,255,.76)',
    fontSize: 12,
    fontWeight: '600',
  },
  priorityPill: {paddingHorizontal: 9, paddingVertical: 5, borderRadius: 11},
  priorityHigh: {backgroundColor: 'rgba(244,63,94,.28)'},
  priorityMedium: {backgroundColor: 'rgba(245,158,11,.27)'},
  priorityLow: {backgroundColor: 'rgba(16,185,129,.24)'},
  priorityText: {color: '#fff', fontSize: 11, fontWeight: '800'},
  ticketFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 6,
  },
  raisedCorner: {maxWidth: '40%', alignItems: 'flex-end'},
  raisedCaption: {
    color: 'rgba(255,255,255,.42)',
    fontSize: 9,
    lineHeight: 11,
  },
  raisedCornerName: {
    color: 'rgba(255,255,255,.66)',
    fontSize: 11,
    lineHeight: 14,
  },
  assigneeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  assigneeText: {flex: 1, color: '#fff', fontSize: 13, fontWeight: '700'},
  typeText: {flex: 1, color: 'rgba(255,255,255,.59)', fontSize: 11},
  status: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(245,158,11,.25)',
  },
  statusRaised: {backgroundColor: 'rgba(59,130,246,.26)'},
  statusDone: {backgroundColor: 'rgba(16,185,129,.25)'},
  statusText: {color: '#fff', fontSize: 11, fontWeight: '800'},
  empty: {color: 'rgba(255,255,255,.65)', textAlign: 'center', marginTop: 48},
  form: {padding: 18, paddingBottom: 42},
  select: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    padding: 14,
    marginBottom: 11,
  },
  readOnlySelect: {
    backgroundColor: 'rgba(15,23,42,.26)',
    borderColor: 'rgba(94,234,212,.28)',
  },
  selectLabel: {color: 'rgba(255,255,255,.65)', fontSize: 11},
  selectValue: {color: '#fff', fontSize: 15, marginTop: 4, fontWeight: '700'},
  attachmentList: {
    marginTop: -2,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(165,243,252,.24)',
    backgroundColor: 'rgba(15,23,42,.24)',
    overflow: 'hidden',
  },
  attachmentRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,.09)',
  },
  attachmentCopy: {flex: 1, marginHorizontal: 9},
  attachmentName: {color: '#fff', fontSize: 13, fontWeight: '700'},
  attachmentMeta: {color: 'rgba(255,255,255,.58)', fontSize: 11, marginTop: 2},
  attachmentRemove: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(244,63,94,.16)',
  },
  input: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    color: '#fff',
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 11,
    fontSize: 14,
  },
  area: {height: 112, paddingTop: 14, textAlignVertical: 'top'},
  primaryButton: {
    backgroundColor: ACCENT,
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingHorizontal: 15,
  },
  primaryText: {color: '#05231F', fontSize: 15, fontWeight: '900'},
  detailCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 15,
  },
  detailLabel: {fontSize: 11, color: 'rgba(255,255,255,.55)', marginTop: 14},
  detailValue: {fontSize: 14, color: '#fff', marginTop: 3, lineHeight: 20},
  timeline: {flexDirection: 'row', gap: 10, marginBottom: 15},
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: ACCENT,
    marginTop: 4,
  },
  timelineStatus: {color: '#fff', fontWeight: '800'},
  timelineText: {
    color: 'rgba(255,255,255,.65)',
    fontSize: 12,
    marginTop: 3,
    maxWidth: '95%',
  },
  loader: {marginTop: 60},
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,.6)',
  },
  sheet: {
    height: '62%',
    backgroundColor: '#102536',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },
  filterSheet: {
    maxHeight: '82%',
    backgroundColor: '#102536',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },
  filterSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterContent: {paddingBottom: 12},
  filterActions: {flexDirection: 'row', gap: 10, marginTop: 4},
  clearFilters: {
    minHeight: 52,
    minWidth: 94,
    borderColor: BORDER,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearFiltersText: {color: '#fff', fontSize: 14, fontWeight: '800'},
  filterApply: {flex: 1, marginTop: 0},
  sheetTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12,
  },
  sheetItem: {
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  sheetItemText: {color: '#fff', fontSize: 15},
  reportRow: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    padding: 13,
    marginBottom: 9,
  },
  reportName: {color: '#fff', fontSize: 15, fontWeight: '800'},
  reportMeta: {color: 'rgba(255,255,255,.68)', fontSize: 12, marginTop: 5},
  chartCard: {
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    padding: 14,
    marginTop: 10,
  },
  chartTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  chartRow: {marginBottom: 11},
  chartLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 5,
  },
  chartLabel: {color: 'rgba(255,255,255,.82)', flex: 1, fontSize: 12},
  chartValue: {color: '#fff', fontSize: 13, fontWeight: '900'},
  chartTrack: {
    height: 9,
    overflow: 'hidden',
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,.12)',
  },
  chartFill: {height: '100%', borderRadius: 5},
  teamPerformanceButton: {
    minHeight: 50,
    marginTop: 14,
    borderRadius: 14,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  reportTableSection: {marginTop: 4},
  reportTableScroll: {paddingBottom: 8, paddingRight: 18},
  reportTable: {
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: 'rgba(15,23,42,.28)',
  },
  reportTableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,.12)',
  },
  reportTableHeaderRow: {backgroundColor: '#D9F2EC'},
  reportTableRowAlt: {backgroundColor: 'rgba(255,255,255,.05)'},
  reportTableTotalRow: {backgroundColor: 'rgba(32,198,183,.20)'},
  reportTableCell: {
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255,255,255,.12)',
  },
  reportTableHeaderCell: {minHeight: 48, backgroundColor: '#D9F2EC'},
  reportTableHeaderText: {color: '#134E4A', fontSize: 11, fontWeight: '900'},
  reportTableText: {color: '#fff', fontSize: 11},
  reportTableTotalText: {color: '#fff', fontSize: 11, fontWeight: '900'},
  reportTableEmpty: {width: 320, padding: 18, alignItems: 'center'},
  loadMoreButton: {
    minHeight: 48,
    marginTop: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(165,243,252,.45)',
    backgroundColor: 'rgba(32,198,183,.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {color: '#E6FFFB', fontSize: 14, fontWeight: '800'},
});

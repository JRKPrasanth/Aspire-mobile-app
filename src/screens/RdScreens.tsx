import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation, useRoute} from '@react-navigation/native';
import {LinearGradient} from 'expo-linear-gradient';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import {Block, Text} from '../components';
import RdFeedbackModal, {RdFeedbackState} from '../components/RdFeedbackModal';
import RdService, {
  RdEntryPayload,
  RdParameterGroup,
  RdProcess,
} from '../services/rdService';
import PermissionService from '../services/permissionService';
import fileUploadService, {PickedFile} from '../services/FileUploadService';
import useTheme from '../hooks/useTheme';
import {useAppInsets} from '../hooks/useAppInsets';

const emptyParameter = (): RdParameterGroup => ({
  source_type: 'custom',
  test_mode: 'EXPERIMENT',
  result_input_type: 'TEXT',
  runs: [
    {run_no: 1, processes: [{source_type: 'custom', custom_process_name: ''}]},
  ],
  equipments: [],
});
const input = (
  value: any,
  onChangeText: (v: string) => void,
  placeholder: string,
  multiline = false,
  style?: any,
) => (
  <TextInput
    value={String(value || '')}
    onChangeText={onChangeText}
    placeholder={placeholder}
    placeholderTextColor="rgba(255,255,255,0.48)"
    multiline={multiline}
    style={[styles.input, multiline && styles.area, style]}
  />
);

// Keep every R&D route on the same visual foundation as Work In Progress.
const RD_GRADIENT = ['#4A1D96', '#1E3A8A', '#312E81'] as const;
const RD_OUTPUT_STATUSES = ['Success', 'Requires Improvement', 'Failed'] as const;
type RdListMode = 'view' | 'edit' | 'approve';
type RdDatePickerTarget =
  | {scope: 'entry'; field: 'start' | 'end'}
  | {scope: 'equipment'; equipmentIndex: number; field: 'start' | 'end'};

const parseDateTime = (value?: string) => {
  if (!value) return new Date();
  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (!match) return new Date(value);

  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4] || 0),
    Number(match[5] || 0),
    Number(match[6] || 0),
  );
};

const toApiDate = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
};

const displayDateTime = (value?: string) => {
  if (!value) return 'Not recorded';
  const date = parseDateTime(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const displayDuration = (minutes?: number | string | null) => {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total < 0) return 'Not recorded';
  const hours = Math.floor(total / 60);
  const remainingMinutes = total % 60;
  return hours ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
};

const durationPart = (minutes: number | null, part: 'hours' | 'minutes') => {
  if (minutes === null) return '';
  return String(part === 'hours' ? Math.floor(minutes / 60) : minutes % 60);
};

const durationValue = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const oneMonthAgo = () => {
  const date = new Date();
  date.setMonth(date.getMonth() - 1);
  date.setHours(0, 0, 0, 0);
  return date;
};

const validationDetails = (errors?: Record<string, string[]>) =>
  Object.values(errors || {})
    .flat()
    .map((message) =>
      message
        .replace(/parameter_groups\.(\d+)\./g, (_match, index) =>
          `Parameter ${Number(index) + 1}: `,
        )
        .replace(/_/g, ' '),
    );

const normalizedOutputStatus = (
  value?: string,
): RdEntryPayload['output_status'] =>
  RD_OUTPUT_STATUSES.includes(value as (typeof RD_OUTPUT_STATUSES)[number])
    ? (value as RdEntryPayload['output_status'])
    : '';

const hasAttachment = (draft: RdEntryPayload, newFiles: PickedFile[]) => {
  if (newFiles.length) return true;
  const attachments = (draft as any).attachments;
  if (Array.isArray(attachments)) return attachments.length > 0;
  if (typeof attachments !== 'string') return false;
  try {
    const parsed = JSON.parse(attachments);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
};

const parameterValidationDetails = (
  groups: RdParameterGroup[],
  finalSubmit: boolean,
) => {
  const errors: string[] = [];

  groups.forEach((group, groupIndex) => {
    const label = `Parameter ${groupIndex + 1}`;
    const processData = group.runs.some((run) =>
      run.processes.some((process) =>
        [
          process.custom_process_name,
          process.process_name_snapshot,
          process.qc_element_id,
          process.specification,
          process.result_value,
          process.observation,
          process.remarks,
        ].some((value) => String(value ?? '').trim() !== ''),
      ),
    );
    const hasContent =
      processData ||
      group.equipments.length > 0 ||
      Boolean(group.performed_by_emp_id) ||
      Boolean(group.final_result_value) ||
      Boolean(group.final_numeric_value) ||
      Boolean(group.final_observation);
    const hasParameter =
      group.source_type === 'mapped'
        ? Boolean(group.qc_parameter_id)
        : Boolean(group.custom_parameter_name?.trim());

    if ((hasContent || finalSubmit) && !hasParameter) {
      errors.push(
        group.source_type === 'mapped'
          ? `${label}: select an existing parameter.`
          : `${label}: enter a custom parameter name.`,
      );
    }
    if (finalSubmit && !group.runs.length) {
      errors.push(`${label}: add at least one experiment.`);
    }

    group.runs.forEach((run, runIndex) => {
      if (finalSubmit && !run.processes.length) {
        errors.push(`${label}, Experiment ${runIndex + 1}: add a process.`);
      }
      run.processes.forEach((process, processIndex) => {
        const hasProcessContent = [
          process.specification,
          process.result_value,
          process.observation,
          process.remarks,
        ].some((value) => String(value ?? '').trim() !== '');
        const hasProcessName =
          process.source_type === 'mapped'
            ? Boolean(process.qc_element_id)
            : Boolean(process.custom_process_name?.trim());
        if ((hasProcessContent || finalSubmit) && !hasProcessName) {
          errors.push(
            `${label}, Experiment ${runIndex + 1}, Process ${processIndex + 1}: ${
              process.source_type === 'mapped'
                ? 'select an existing process.'
                : 'enter a custom process name.'
            }`,
          );
        }
      });
    });

    group.equipments.forEach((equipment, equipmentIndex) => {
      const equipmentLabel = `${label}, Equipment ${equipmentIndex + 1}`;
      if (!equipment.machine_hdr_id) {
        errors.push(`${equipmentLabel}: select lab equipment.`);
      }
      if (finalSubmit && !equipment.usage_started_at) {
        errors.push(`${equipmentLabel}: usage start date is required.`);
      }
      if (finalSubmit && !equipment.usage_completed_at) {
        errors.push(`${equipmentLabel}: usage end date is required.`);
      }
      if (finalSubmit && Number(equipment.duration_minutes || 0) <= 0) {
        errors.push(`${equipmentLabel}: usage duration is required.`);
      }
    });
  });

  if (finalSubmit && !groups.length) {
    errors.push('Add at least one existing or custom parameter.');
  }
  return errors;
};

const durationInputs = (
  duration: number | null,
  onHoursChange: (value: string) => void,
  onMinutesChange: (value: string) => void,
) => (
  <View style={styles.durationInputRow}>
    <Text size={11} semibold style={styles.durationLabel}>
      Duration
    </Text>
    <TextInput
      value={durationPart(duration, 'hours')}
      onChangeText={onHoursChange}
      placeholder="Hours"
      placeholderTextColor="rgba(255,255,255,0.48)"
      keyboardType="number-pad"
      style={styles.durationInput}
    />
    <Text style={styles.durationUnit}>h</Text>
    <TextInput
      value={durationPart(duration, 'minutes')}
      onChangeText={onMinutesChange}
      placeholder="Minutes"
      placeholderTextColor="rgba(255,255,255,0.48)"
      keyboardType="number-pad"
      style={styles.durationInput}
    />
    <Text style={styles.durationUnit}>m</Text>
  </View>
);

const RD_LIST_CONFIG: Record<
  RdListMode,
  {title: string; subtitle: string; emptyMessage: string}
> = {
  view: {
    title: 'R&D Entries',
    subtitle: 'All saved research entries',
    emptyMessage: 'No R&D entries found.',
  },
  edit: {
    title: 'Edit R&D Entry',
    subtitle: 'Entries available for editing',
    emptyMessage: 'No editable R&D entries found.',
  },
  approve: {
    title: 'Approve R&D Entry',
    subtitle: 'Pending R&D entries awaiting review',
    emptyMessage: 'No R&D entries are pending approval.',
  },
};

const RdPageHeader = ({
  title,
  subtitle,
  onBack,
  rightAction,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  rightAction?: React.ReactNode;
}) => {
  const {sizes} = useTheme();
  const {statusBarHeight} = useAppInsets();

  return (
    <Block
      flex={0}
      row
      align="center"
      paddingHorizontal={sizes.padding}
      style={[
        styles.glassHeader,
        {paddingTop: statusBarHeight + 14, paddingBottom: 14},
      ]}
    >
      <Pressable onPress={onBack} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
      </Pressable>
      <View style={styles.headerIcon}>
        <Ionicons name="flask-outline" size={21} color="#FFFFFF" />
      </View>
      <Block flex={1} marginLeft={10}>
        <Text h5 semibold style={styles.headerTitle}>
          {title}
        </Text>
        <Text size={11} style={styles.headerSubtitle}>
          {subtitle}
        </Text>
      </Block>
      {rightAction ? (
        <View style={styles.headerAction}>{rightAction}</View>
      ) : null}
    </Block>
  );
};

const RdGlassSection = ({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) => (
  <View style={styles.glassSection}>
    {title ? (
      <Text h5 semibold style={styles.glassSectionTitle}>
        {title}
      </Text>
    ) : null}
    {children}
  </View>
);

const RdDateTimeField = ({
  label,
  value,
  onPress,
}: {
  label: string;
  value?: string;
  onPress: () => void;
}) => (
  <View style={styles.dateTimeField}>
    <Text size={11} semibold style={styles.glassFieldLabel}>
      {label}
    </Text>
    <Pressable onPress={onPress} style={styles.dateTimeButton}>
      <Ionicons name="calendar-outline" size={17} color="#C4B5FD" />
      <Text style={styles.dateTimeValue}>{displayDateTime(value)}</Text>
      <Ionicons
        name="chevron-forward"
        size={16}
        color="rgba(255,255,255,0.60)"
      />
    </Pressable>
  </View>
);

const RdDetailRow = ({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) => (
  <View style={styles.detailRow}>
    <Text size={11} style={styles.detailLabel}>
      {label}
    </Text>
    <Text size={12} semibold style={styles.detailValue}>
      {value === null || value === undefined || value === '' ? '-' : value}
    </Text>
  </View>
);

const RdWorkspaceHeader = ({
  onClose,
  onDelete,
}: {
  onClose: () => void;
  onDelete: () => void;
}) => {
  const {statusBarHeight} = useAppInsets();

  return (
    <View style={[styles.workspaceHeader, {paddingTop: statusBarHeight + 12}]}>
      <Pressable onPress={onClose} style={styles.workspaceHeaderButton}>
        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
      </Pressable>
      <View style={styles.workspaceHeaderIcon}>
        <Ionicons name="flask-outline" size={20} color="#FFFFFF" />
      </View>
      <View style={styles.workspaceHeaderText}>
        <Text h5 semibold style={styles.workspaceTitle}>
          Parameter Workspace
        </Text>
        <Text size={11} style={styles.workspaceSubtitle}>
          Configure processes and experiments
        </Text>
      </View>
      <Pressable onPress={onDelete} style={styles.workspaceDeleteButton}>
        <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
      </Pressable>
    </View>
  );
};

const RdWorkflowCard = ({
  title,
  description,
  icon,
  color,
  onPress,
}: {
  title: string;
  description: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  onPress: () => void;
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  return (
    <Pressable
      style={styles.workflowColumn}
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: 1.04,
          useNativeDriver: true,
          speed: 50,
          bounciness: 5,
        }).start()
      }
      onPressOut={() =>
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          speed: 50,
          bounciness: 5,
        }).start()
      }
    >
      <Animated.View style={{transform: [{scale}]}}>
        <View style={styles.workflowCard}>
          <View style={[styles.workflowIcon, {backgroundColor: color}]}>
            <Ionicons name={icon} size={22} color="#FFFFFF" />
          </View>
          <Text h5 semibold style={styles.workflowTitle}>
            {title}
          </Text>
          <Text size={12} style={styles.workflowDescription}>
            {description}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
};

export const RdHub = () => {
  const navigation = useNavigation<any>();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [permissions, setPermissions] = useState({
    list: false,
    create: false,
    edit: false,
    approve: false,
  });

  useEffect(() => {
    let active = true;

    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      if (!active) return;

      setPermissions({
        list: PermissionService.canAccessRdList(),
        create: PermissionService.canAccessRdCreate(),
        edit: PermissionService.canAccessRdEdit(),
        approve: PermissionService.canAccessRdApprove(),
      });
    };

    void loadPermissions();
    return () => {
      active = false;
    };
  }, []);

  const cards = [
    {
      title: 'R&D Entries',
      description: 'Browse saved entries, drafts and review status',
      icon: 'list-outline' as const,
      color: '#0EA5E9',
      route: 'RdEntryList',
      show: permissions.list,
    },
    {
      title: 'Create R&D',
      description: 'Create a new research and development entry',
      icon: 'add-circle-outline' as const,
      color: '#14B8A6',
      route: 'RdEntryEditor',
      show: permissions.create,
    },
    {
      title: 'Edit R&D',
      description: 'Open an entry and continue its research work',
      icon: 'create-outline' as const,
      color: '#8B5CF6',
      route: 'RdEntryEditList',
      show: permissions.edit,
    },
    {
      title: 'Approve R&D',
      description: 'Review pending entries and record approval remarks',
      icon: 'checkmark-done-outline' as const,
      color: '#F59E0B',
      route: 'RdEntryApprovalList',
      show: permissions.approve,
    },
  ].filter((card) => card.show);

  return (
    <LinearGradient colors={RD_GRADIENT} style={styles.gradient}>
      <Block flex={1}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[
            styles.glassHeader,
            {paddingTop: statusBarHeight + 14, paddingBottom: 14},
          ]}
        >
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[styles.headerIcon, {backgroundColor: '#7C3AED'}]}>
            <Ionicons name="flask-outline" size={21} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={styles.headerTitle}>
              R&D Management
            </Text>
            <Text size={11} style={styles.headerSubtitle}>
              Research, experiments and product development
            </Text>
          </Block>
        </Block>

        <Block
          scroll
          paddingHorizontal={sizes.padding}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingTop: sizes.sm,
            paddingBottom: sizes.l + bottomBarHeight,
          }}
        >
          <Text h5 semibold style={styles.workflowHeading}>
            Workflows
          </Text>
          <Block flex={0} row wrap="wrap" justify="space-between">
            {cards.map((card) => (
              <RdWorkflowCard
                key={card.title}
                title={card.title}
                description={card.description}
                icon={card.icon}
                color={card.color}
                onPress={() => navigation.navigate(card.route)}
              />
            ))}
          </Block>
          {cards.length === 0 ? (
            <View style={styles.workflowEmpty}>
              <Text semibold style={styles.headerTitle}>
                No R&D workflow access
              </Text>
              <Text size={12} style={styles.workflowDescription}>
                Enable the R&D entry permissions for this employee.
              </Text>
            </View>
          ) : null}
        </Block>
      </Block>
    </LinearGradient>
  );
};

export const RdEntryList = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const mode: RdListMode =
    route.params?.mode === 'edit' || route.params?.mode === 'approve'
      ? route.params.mode
      : 'view';
  const config = RD_LIST_CONFIG[mode];
  const [items, setItems] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const load = async (next = 1, append = false, query = search) => {
    if (loading) return;
    setLoading(true);
    const params = {page: next, per_page: 20, search: query};
    const r =
      mode === 'approve'
        ? await RdService.pendingApprovalList(params)
        : mode === 'edit'
          ? await RdService.editableList(params)
          : await RdService.list(params);
    if (r.success) {
      const rows = Array.isArray(r.data) ? r.data : [];
      setItems((current) => (append ? [...current, ...rows] : rows));
      setPage(next);
      setMore(next < (r.pagination?.last_page || 1));
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);
  return (
    <LinearGradient colors={RD_GRADIENT} style={styles.gradient}>
      <View style={styles.darkPage}>
        <RdPageHeader
          title={config.title}
          subtitle={config.subtitle}
          onBack={() => navigation.goBack()}
        />
        <View style={styles.searchPanel}>
          <View style={styles.listSearchBar}>
            <Ionicons name="search" size={18} color="rgba(255,255,255,0.50)" />
            <TextInput
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={() => load(1, false)}
              placeholder="Search project, batch or product"
              placeholderTextColor="rgba(255,255,255,0.40)"
              returnKeyType="search"
              style={styles.listSearchInput}
            />
            {search.length ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setSearch('');
                  void load(1, false, '');
                }}
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color="rgba(255,255,255,0.50)"
                />
              </Pressable>
            ) : null}
          </View>
        </View>
        <FlatList
          data={items}
          keyExtractor={(x) => String(x.id)}
          onEndReached={() => more && load(page + 1, true)}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            !loading ? (
              <Text style={styles.empty}>{config.emptyMessage}</Text>
            ) : null
          }
          renderItem={({item}) => (
            <Pressable
              style={styles.glassEntry}
              onPress={() =>
                navigation.navigate('RdEntryDetail', {id: item.id, mode})
              }
            >
              <View>
                <Text semibold style={styles.lightText}>
                  {item.project_name}
                </Text>
                <Text size={12} style={styles.glassMutedText}>
                  {item.batch_no} | {item.product_name}
                </Text>
                <Text size={11} style={styles.glassMutedText}>
                  {item.parameter_count} parameters • {item.experiment_count}{' '}
                  experiments
                </Text>
              </View>
              <View style={styles.alignEnd}>
                <Text
                  size={11}
                  style={[
                    styles.badge,
                    item.approval_status === 'Approved' && styles.good,
                  ]}
                >
                  {item.approval_status}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color="rgba(255,255,255,0.62)"
                />
              </View>
            </Pressable>
          )}
          ListFooterComponent={
            loading ? <ActivityIndicator style={{margin: 16}} /> : null
          }
          contentContainerStyle={[
            styles.list,
            {paddingBottom: bottomBarHeight + 24},
          ]}
        />
      </View>
    </LinearGradient>
  );
};

export const RdEntryEditor = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const id = route.params?.id;
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<RdFeedbackState | null>(null);
  const [datePickerTarget, setDatePickerTarget] =
    useState<RdDatePickerTarget | null>(null);
  const [workspace, setWorkspace] = useState<number | null>(null);
  const [parameterQuery, setParameterQuery] = useState('');
  const [matches, setMatches] = useState<any[]>([]);
  const parameterSearchRequest = useRef(0);
  const [performers, setPerformers] = useState<any[]>([]);
  const [performerOpen, setPerformerOpen] = useState(false);
  const [equipmentQuery, setEquipmentQuery] = useState('');
  const [equipmentMatches, setEquipmentMatches] = useState<any[]>([]);
  const equipmentSearchRequest = useRef(0);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [draft, setDraft] = useState<RdEntryPayload>({
    project_name: '',
    batch_no: '',
    product_name: '',
    rd_status: 'DRAFT',
    parameter_groups: [],
  });
  useEffect(() => {
    if (id)
      RdService.detail(id).then((r) => {
        if (r.success) {
          const e = r.data;
          if (!e) return;
          setDraft({
            ...e,
            // Old records can contain retired labels such as "Requires Improv".
            // Treat them as unselected instead of blocking a draft update.
            output_status: normalizedOutputStatus(e.output_status),
            parameter_groups: (e.parameters || []).map((p: any) => ({
              source_type: p.source_type,
              qc_parameter_id: p.qc_parameter_id,
              parameter_name_snapshot:
                p.source_type === 'mapped' ? p.parameter_name_snapshot : '',
              custom_parameter_name:
                p.source_type === 'custom' ? p.parameter_name_snapshot : '',
              test_mode: p.test_mode_snapshot,
              result_input_type: p.result_input_type_snapshot,
              performed_by_emp_id: p.performed_by_emp_id,
              final_result_value: p.final_result_value,
              final_numeric_value: p.final_numeric_value,
              final_observation: p.final_observation,
              runs: (p.runs || []).map((run: any) => ({
                ...run,
                processes: (run.processes || []).map((process: any) =>
                  process.source_type === 'custom'
                    ? {
                        ...process,
                        custom_process_name:
                          process.custom_process_name ||
                          process.process_name_snapshot ||
                          '',
                      }
                    : process,
                ),
              })),
              equipments: p.equipments || [],
            })),
          });
        }
      });
  }, [id]);
  useEffect(() => {
    if (workspace === null || performers.length) return;

    RdService.performers().then((result) => {
      setPerformers(Array.isArray(result.data) ? result.data : []);
    });
  }, [performers.length, workspace]);
  const update = (key: string, value: any) =>
    setDraft((d) => ({...d, [key]: value}));
  const updateEntryDuration = (hours: string, minutes: string) => {
    const duration = durationValue(hours) * 60 + durationValue(minutes);
    update('total_rd_duration_minutes', duration);
  };
  const updateParam = (index: number, next: RdParameterGroup) =>
    setDraft((d) => ({
      ...d,
      parameter_groups: d.parameter_groups.map((p, i) =>
        i === index ? next : p,
      ),
    }));
  const chooseMapped = async (index: number, item: any) => {
    const r = await RdService.parameterProcesses(item.qc_parameter_id);
    const payload = r.data;
    if (!r.success || !payload) return;
    const processRows: RdProcess[] = (payload.processes || []).map(
      (p: any) => ({
        source_type: 'mapped',
        qc_element_id: p.qc_element_id,
        process_name_snapshot: p.element_name,
        specification: p.description || '',
      }),
    );
    updateParam(index, {
      ...draft.parameter_groups[index],
      source_type: 'mapped',
      qc_parameter_id: item.qc_parameter_id,
      parameter_name_snapshot: item.parameter_name || '',
      custom_parameter_name: '',
      test_mode: payload.test_mode,
      result_input_type: payload.result_input_type,
      runs: [{run_no: 1, processes: processRows}],
    });
    setParameterQuery(item.parameter_name || '');
    setMatches([]);
  };
  const save = async (status: RdEntryPayload['rd_status']) => {
    const finalSubmit = status === 'COMPLETED';
    const missing = [
      !draft.project_name.trim() && 'Project is required.',
      !draft.product_name.trim() && 'Product is required.',
      ...parameterValidationDetails(draft.parameter_groups, finalSubmit),
      finalSubmit && !draft.rd_started_at && 'R&D start date is required.',
      finalSubmit && !draft.rd_completed_at && 'R&D end date is required.',
      finalSubmit && Number(draft.total_rd_duration_minutes || 0) <= 0 &&
        'R&D duration is required.',
      finalSubmit && !normalizedOutputStatus(draft.output_status) &&
        'Output status is required.',
      finalSubmit && !draft.output_summary?.trim() &&
        'Output summary is required.',
      finalSubmit && !draft.rd_summary_remarks?.trim() &&
        'R&D summary remarks are required.',
      finalSubmit && !hasAttachment(draft, files) &&
        'Attach at least one file before final submission.',
    ].filter(Boolean) as string[];
    if (missing.length) {
      setFeedback({
        kind: 'warning',
        title: finalSubmit
          ? 'Complete final submission'
          : 'Complete required fields',
        message: finalSubmit
          ? 'Please complete the following before final submission.'
          : 'Please correct the parameter details before saving this draft.',
        details: missing,
        actionLabel: 'Review form',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...draft,
        output_status: normalizedOutputStatus(draft.output_status),
        rd_status: status,
      };
      const r = id
        ? await RdService.update(id, payload)
        : await RdService.create(payload);
      const entryId = r.data?.id || id;
      if (!r.success) {
        setFeedback({
          kind: 'error',
          title: 'Unable to save entry',
          message: r.message || r.error || 'Please review the form and try again.',
          details: validationDetails(r.validationErrors),
          actionLabel: 'Review form',
        });
        return;
      }

      if (entryId) {
        for (const file of files) {
          await fileUploadService.uploadFile(file, String(entryId), 'rd_entry');
        }
      }
      setFeedback({
        kind: 'success',
        title: 'Entry saved',
        message: r.message || 'Your R&D entry was saved successfully.',
        actionLabel: 'View entry',
        onAction: () => navigation.replace('RdEntryDetail', {id: entryId}),
      });
    } catch (error: any) {
      setFeedback({
        kind: 'error',
        title: 'Unable to save entry',
        message: error?.message || 'A network error occurred. Please try again.',
        actionLabel: 'Okay',
      });
    } finally {
      setSaving(false);
    }
  };
  const active = workspace === null ? null : draft.parameter_groups[workspace];
  const changeProcess = (
    ri: number,
    pi: number,
    key: keyof RdProcess,
    value: string,
  ) => {
    if (!active) return;
    const runs = [...active.runs];
    runs[ri] = {
      ...runs[ri],
      processes: runs[ri].processes.map((x, j) =>
        j === pi ? {...x, [key]: value} : x,
      ),
    };
    updateParam(workspace!, {...active, runs});
  };
  const removeProcess = (runIndex: number, processIndex: number) => {
    if (!active) return;
    const runs = [...active.runs];
    runs[runIndex] = {
      ...runs[runIndex],
      processes: runs[runIndex].processes.filter(
        (_, index) => index !== processIndex,
      ),
    };
    updateParam(workspace!, {...active, runs});
  };
  const addEquipment = (equipment: any) => {
    if (!active || !equipment?.machine_hdr_id) return;
    if (
      active.equipments.some(
        (item) => item.machine_hdr_id === equipment.machine_hdr_id,
      )
    ) {
      return;
    }
    updateParam(workspace!, {
      ...active,
      equipments: [
        ...active.equipments,
        {
          machine_hdr_id: equipment.machine_hdr_id,
          equipment_name_snapshot:
            equipment.machine_name || equipment.machine_code,
          usage_started_at: toApiDate(new Date()),
        },
      ],
    });
    setEquipmentQuery('');
    setEquipmentMatches([]);
  };
  const removeEquipment = (machineHdrId?: number) => {
    if (!active || !machineHdrId) return;
    updateParam(workspace!, {
      ...active,
      equipments: active.equipments.filter(
        (equipment) => equipment.machine_hdr_id !== machineHdrId,
      ),
    });
  };
  const updateEquipment = (
    equipmentIndex: number,
    key: keyof RdParameterGroup['equipments'][number],
    value: string,
  ) => {
    if (!active) return;
    updateParam(workspace!, {
      ...active,
      equipments: active.equipments.map((equipment, index) =>
        index === equipmentIndex ? {...equipment, [key]: value} : equipment,
      ),
    });
  };
  const updateEquipmentDuration = (
    equipmentIndex: number,
    hours: string,
    minutes: string,
  ) => {
    if (!active) return;
    const duration = durationValue(hours) * 60 + durationValue(minutes);
    updateParam(workspace!, {
      ...active,
      equipments: active.equipments.map((equipment, index) => {
        if (index !== equipmentIndex) return equipment;
        return {
          ...equipment,
          duration_minutes: duration,
        };
      }),
    });
  };
  const entryDuration = Number.isFinite(Number(draft.total_rd_duration_minutes))
    ? Number(draft.total_rd_duration_minutes)
    : null;
  const pickerEquipment =
    datePickerTarget?.scope === 'equipment'
      ? active?.equipments[datePickerTarget.equipmentIndex]
      : undefined;
  const pickerValue =
    datePickerTarget?.scope === 'entry'
      ? datePickerTarget.field === 'start'
        ? draft.rd_started_at
        : draft.rd_completed_at
      : datePickerTarget?.field === 'start'
        ? pickerEquipment?.usage_started_at
        : pickerEquipment?.usage_completed_at;
  const pickerStartDate =
    datePickerTarget?.scope === 'entry'
      ? draft.rd_started_at
      : pickerEquipment?.usage_started_at;
  return (
    <LinearGradient colors={RD_GRADIENT} style={styles.gradient}>
      <KeyboardAvoidingView
        style={styles.darkPage}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.darkPage}>
          <RdPageHeader
            title={id ? 'Edit R&D Entry' : 'Create R&D Entry'}
            subtitle="Research details, parameters and experiments"
            onBack={() => navigation.goBack()}
          />
          <ScrollView
            contentContainerStyle={[
              styles.content,
              {paddingBottom: bottomBarHeight + 82},
            ]}
          >
            <RdGlassSection title="R&D Details">
              {input(
                draft.project_name,
                (v) => update('project_name', v),
                'Project name',
                false,
                styles.glassInput,
              )}
              {input(
                draft.batch_no,
                (v) => update('batch_no', v),
                'Batch number',
                false,
                styles.glassInput,
              )}
              {input(
                draft.product_name,
                (v) => update('product_name', v),
                'Product name',
                false,
                styles.glassInput,
              )}
            </RdGlassSection>
            <RdGlassSection title="Parameters">
              {draft.parameter_groups.map((p, i) => (
                <Pressable
                  key={i}
                  style={styles.glassEntry}
                  onPress={() => setWorkspace(i)}
                >
                  <View>
                    <Text semibold style={styles.lightText}>
                      {p.source_type === 'mapped' ? 'Existing' : 'Custom'}:{' '}
                      {(p.source_type === 'mapped'
                        ? p.parameter_name_snapshot
                        : p.custom_parameter_name) ||
                        `Parameter #${p.qc_parameter_id || ''}`}
                    </Text>
                    <Text size={12} style={styles.glassMutedText}>
                      {p.runs.length} experiments •{' '}
                      {p.runs.reduce((n, r) => n + r.processes.length, 0)}{' '}
                      processes
                    </Text>
                  </View>
                  <Ionicons name="create-outline" size={20} color="#C4B5FD" />
                </Pressable>
              ))}
              <Pressable
                style={styles.secondary}
                onPress={() => {
                  setDraft((d) => ({
                    ...d,
                    parameter_groups: [...d.parameter_groups, emptyParameter()],
                  }));
                  setWorkspace(draft.parameter_groups.length);
                }}
              >
                <Text semibold style={styles.secondaryText}>
                  Add Custom Parameter
                </Text>
              </Pressable>
              <Pressable
                style={styles.secondary}
                onPress={() => {
                  setDraft((d) => ({
                    ...d,
                    parameter_groups: [
                      ...d.parameter_groups,
                      {
                        ...emptyParameter(),
                        source_type: 'mapped',
                        custom_parameter_name: '',
                      },
                    ],
                  }));
                  setWorkspace(draft.parameter_groups.length);
                }}
              >
                <Text semibold style={styles.secondaryText}>
                  Add Existing Parameter
                </Text>
              </Pressable>
            </RdGlassSection>
            <RdGlassSection title="R&D Schedule">
              <RdDateTimeField
                label="R&D Start Date"
                value={draft.rd_started_at}
                onPress={() =>
                  setDatePickerTarget({scope: 'entry', field: 'start'})
                }
              />
              <RdDateTimeField
                label="R&D End Date"
                value={draft.rd_completed_at}
                onPress={() =>
                  setDatePickerTarget({scope: 'entry', field: 'end'})
                }
              />
              {durationInputs(
                entryDuration,
                (hours) =>
                  updateEntryDuration(hours, durationPart(entryDuration, 'minutes')),
                (minutes) =>
                  updateEntryDuration(durationPart(entryDuration, 'hours'), minutes),
              )}
            </RdGlassSection>
            <RdGlassSection title="Attachments and Summary">
              <Text size={12} semibold style={styles.glassFieldLabel}>
                Output Status
              </Text>
              <View style={styles.statusChoiceRow}>
                {['Success', 'Requires Improvement', 'Failed'].map((status) => (
                  <Pressable
                    key={status}
                    onPress={() => update('output_status', status)}
                    style={[
                      styles.statusChoice,
                      draft.output_status === status &&
                        styles.statusChoiceSelected,
                    ]}
                  >
                    <Text
                      size={11}
                      semibold
                      style={
                        draft.output_status === status
                          ? styles.statusChoiceSelectedText
                          : styles.statusChoiceText
                      }
                    >
                      {status}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                style={styles.secondary}
                onPress={async () => {
                  const file = await fileUploadService.pickFile();
                  if (file) setFiles((f) => [...f, file]);
                }}
              >
                <Text semibold style={styles.secondaryText}>
                  Attach File {files.length ? `(${files.length})` : ''}
                </Text>
              </Pressable>
              {input(
                draft.output_summary,
                (v) => update('output_summary', v),
                'Output summary',
                true,
                styles.glassInput,
              )}
              {input(
                draft.rd_summary_remarks,
                (v) => update('rd_summary_remarks', v),
                'R&D summary remarks',
                true,
                styles.glassInput,
              )}
            </RdGlassSection>
          </ScrollView>
          <View style={[styles.bottom, {paddingBottom: bottomBarHeight + 10}]}>
            <Pressable
              style={styles.draft}
              disabled={saving}
              onPress={() => save('DRAFT')}>
              <Text semibold style={styles.bottomDraftText}>
                Save Draft
              </Text>
            </Pressable>
            <Pressable
              style={[styles.primary, styles.bottomPrimary]}
              onPress={() => save('COMPLETED')}
              disabled={saving}
            >
              <Text semibold style={styles.bottomPrimaryText}>
                {saving ? 'Saving...' : 'Final Submit'}
              </Text>
            </Pressable>
          </View>
          <Modal visible={workspace !== null} animationType="slide">
            <KeyboardAvoidingView
              style={styles.workspacePage}
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
              <RdWorkspaceHeader
                onClose={() => setWorkspace(null)}
                onDelete={() => {
                  if (workspace === null) return;
                  setDraft((d) => ({
                    ...d,
                    parameter_groups: d.parameter_groups.filter(
                      (_, i) => i !== workspace,
                    ),
                  }));
                  setWorkspace(null);
                }}
              />
              {active && (
                <ScrollView
                  contentContainerStyle={[
                    styles.content,
                    {paddingBottom: bottomBarHeight + 28},
                  ]}
                >
                  <Text size={12} semibold style={styles.workspaceSectionLabel}>
                    PARAMETER SOURCE
                  </Text>
                  <View style={styles.parameterSourceSummary}>
                    <Ionicons
                      name={
                        active.source_type === 'mapped'
                          ? 'library-outline'
                          : 'create-outline'
                      }
                      size={20}
                      color="#C4B5FD"
                    />
                    <View style={styles.parameterSourceText}>
                      <Text
                        size={10}
                        semibold
                        style={[styles.workspaceLabel, styles.parameterSourceLabel]}
                      >
                        {active.source_type === 'mapped'
                          ? 'EXISTING PARAMETER'
                          : 'CUSTOM PARAMETER'}
                      </Text>
                      <Text semibold style={styles.workspaceValue}>
                        {active.source_type === 'mapped'
                          ? active.parameter_name_snapshot ||
                            'Select an existing parameter below'
                          : active.custom_parameter_name ||
                            'Enter a custom parameter name below'}
                      </Text>
                    </View>
                  </View>
                  {active.source_type === 'custom' || active.qc_parameter_id ? (
                    <View style={styles.parameterMetaGrid}>
                      <View style={styles.parameterMetaField}>
                        <Text size={10} semibold style={styles.workspaceLabel}>
                          TEST MODE
                        </Text>
                        {active.source_type === 'mapped' ? (
                          <View style={styles.workspaceReadonly}>
                            <Text style={styles.workspaceValue}>
                              {active.test_mode || 'DIRECT'}
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.workspaceOptionRow}>
                            {(['DIRECT', 'EXPERIMENT'] as const).map((mode) => (
                              <Pressable
                                key={mode}
                                onPress={() =>
                                  updateParam(workspace!, {
                                    ...active,
                                    test_mode: mode,
                                  })
                                }
                                style={[
                                  styles.workspaceOption,
                                  active.test_mode === mode &&
                                    styles.workspaceOptionSelected,
                                ]}
                              >
                                <Text
                                  size={10}
                                  semibold
                                  style={styles.workspaceOptionText}
                                >
                                  {mode}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        )}
                      </View>
                      <View style={styles.parameterMetaField}>
                        <Text size={10} semibold style={styles.workspaceLabel}>
                          INPUT TYPE
                        </Text>
                        {active.source_type === 'mapped' ? (
                          <View style={styles.workspaceReadonly}>
                            <Text style={styles.workspaceValue}>
                              {active.result_input_type || 'TEXT'}
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.workspaceOptionRow}>
                            {(['TEXT', 'NUMBER', 'VISUAL'] as const).map(
                              (type) => (
                                <Pressable
                                  key={type}
                                  onPress={() =>
                                    updateParam(workspace!, {
                                      ...active,
                                      result_input_type: type,
                                    })
                                  }
                                  style={[
                                    styles.workspaceOption,
                                    active.result_input_type === type &&
                                      styles.workspaceOptionSelected,
                                  ]}
                                >
                                  <Text
                                    size={10}
                                    semibold
                                    style={styles.workspaceOptionText}
                                  >
                                    {type}
                                  </Text>
                                </Pressable>
                              ),
                            )}
                          </View>
                        )}
                      </View>
                    </View>
                  ) : null}
                  {active.source_type === 'mapped' ? (
                    <>
                      <TextInput
                        value={parameterQuery}
                        onFocus={() => {
                          if (matches.length) return;
                          void RdService.parameters('', 1, 5).then((result) => {
                            setMatches(
                              result.success && Array.isArray(result.data)
                                ? result.data
                                : [],
                            );
                          });
                        }}
                        onChangeText={(v) => {
                          setParameterQuery(v);
                          const requestId = ++parameterSearchRequest.current;
                          if (v.trim().length < 2) {
                            setMatches([]);
                            return;
                          }

                          void (async () => {
                            try {
                              const result = await RdService.parameters(
                                v.trim(),
                                1,
                                5,
                              );
                              if (requestId !== parameterSearchRequest.current)
                                return;
                              setMatches(
                                result.success && Array.isArray(result.data)
                                  ? result.data
                                  : [],
                              );
                            } catch {
                              if (
                                requestId === parameterSearchRequest.current
                              ) {
                                setMatches([]);
                              }
                            }
                          })();
                        }}
                        placeholder="Search existing parameter"
                        placeholderTextColor="rgba(255,255,255,0.48)"
                        style={styles.workspaceInput}
                      />
                      {matches.map((m) => (
                        <Pressable
                          key={m.qc_parameter_id}
                          style={styles.row}
                          onPress={() => chooseMapped(workspace!, m)}
                        >
                          <Text style={styles.workspaceValue}>
                            {m.parameter_name}
                          </Text>
                          <Ionicons
                            name="add-circle-outline"
                            size={20}
                            color="#C4B5FD"
                          />
                        </Pressable>
                      ))}
                    </>
                  ) : (
                    input(
                      active.custom_parameter_name,
                      (v) =>
                        updateParam(workspace!, {
                          ...active,
                          custom_parameter_name: v,
                        }),
                      'Custom parameter name',
                    )
                  )}
                  <Text h5 semibold style={styles.workspaceHeading}>
                    Experiments
                  </Text>
                  {active.runs.map((run, ri) => (
                    <View key={ri} style={styles.run}>
                      <View style={styles.runHeader}>
                        <Text semibold style={styles.workspaceValue}>
                          Exp {ri + 1}
                        </Text>
                        <Pressable
                          onPress={() =>
                            updateParam(workspace!, {
                              ...active,
                              runs: active.runs.filter((_, i) => i !== ri),
                            })
                          }
                        >
                          <Text style={styles.danger}>Remove</Text>
                        </Pressable>
                      </View>
                      {run.processes.map((p, pi) => (
                        <View key={pi} style={styles.process}>
                          <View style={styles.processHeader}>
                            <View style={styles.processName}>
                              {p.source_type === 'mapped' ? (
                                <Text semibold style={styles.workspaceValue}>
                                  {p.process_name_snapshot}
                                </Text>
                              ) : (
                                input(
                                  p.custom_process_name,
                                  (v) =>
                                    changeProcess(
                                      ri,
                                      pi,
                                      'custom_process_name',
                                      v,
                                    ),
                                  'Custom process',
                                )
                              )}
                            </View>
                            <Pressable
                              onPress={() => removeProcess(ri, pi)}
                              style={styles.processRemoveButton}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={17}
                                color="#DC2626"
                              />
                            </Pressable>
                          </View>
                          {input(
                            p.result_value,
                            (v) => changeProcess(ri, pi, 'result_value', v),
                            'Result',
                          )}
                          {input(
                            p.observation,
                            (v) => changeProcess(ri, pi, 'observation', v),
                            'Observation',
                          )}
                        </View>
                      ))}
                      <Pressable
                        onPress={() => {
                          const runs = [...active.runs];
                          runs[ri] = {
                            ...run,
                            processes: [
                              ...run.processes,
                              {source_type: 'custom', custom_process_name: ''},
                            ],
                          };
                          updateParam(workspace!, {...active, runs});
                        }}
                      >
                        <Text semibold style={styles.inlineActionText}>
                          + Add Custom Process
                        </Text>
                      </Pressable>
                    </View>
                  ))}
                  <Pressable
                    style={styles.secondary}
                    onPress={() =>
                      updateParam(workspace!, {
                        ...active,
                        runs: [
                          ...active.runs,
                          {
                            run_no: active.runs.length + 1,
                            // Repeat mapped elements for a fresh experiment,
                            // but never carry over entered result values.
                            processes:
                              active.source_type === 'mapped'
                                ? (active.runs[0]?.processes || [])
                                    .filter(
                                      (process) =>
                                        process.source_type === 'mapped',
                                    )
                                    .map((process) => ({
                                      source_type: 'mapped' as const,
                                      qc_element_id: process.qc_element_id,
                                      process_name_snapshot:
                                        process.process_name_snapshot,
                                      specification: process.specification,
                                      result_value: '',
                                      observation: '',
                                    }))
                                : [
                                    {
                                      source_type: 'custom' as const,
                                      custom_process_name: '',
                                    },
                                  ],
                          },
                        ],
                      })
                    }
                  >
                    <Text semibold style={styles.secondaryText}>
                      + Add Experiment
                    </Text>
                  </Pressable>

                  <Text h5 semibold style={styles.workspaceHeading}>
                    Lab Equipments
                  </Text>
                  <TextInput
                    value={equipmentQuery}
                    onFocus={() => {
                      if (equipmentMatches.length) return;
                      void RdService.equipments('', 1, 5).then((result) => {
                        setEquipmentMatches(
                          result.success && Array.isArray(result.data)
                            ? result.data
                            : [],
                        );
                      });
                    }}
                    onChangeText={(value) => {
                      setEquipmentQuery(value);
                      const requestId = ++equipmentSearchRequest.current;
                      if (value.trim().length < 2) {
                        setEquipmentMatches([]);
                        return;
                      }

                      void (async () => {
                        try {
                          const result = await RdService.equipments(
                            value.trim(),
                            1,
                            5,
                          );
                          if (requestId !== equipmentSearchRequest.current)
                            return;
                          setEquipmentMatches(
                            result.success && Array.isArray(result.data)
                              ? result.data
                              : [],
                          );
                        } catch {
                          if (requestId === equipmentSearchRequest.current) {
                            setEquipmentMatches([]);
                          }
                        }
                      })();
                    }}
                    placeholder="Search lab equipment name or code"
                    placeholderTextColor="rgba(255,255,255,0.48)"
                    style={styles.workspaceInput}
                  />
                  {equipmentMatches.map((equipment) => (
                    <Pressable
                      key={equipment.machine_hdr_id}
                      style={styles.workspaceSearchResult}
                      onPress={() => addEquipment(equipment)}
                    >
                      <View>
                        <Text semibold style={styles.workspaceValue}>
                          {equipment.machine_name}
                        </Text>
                        <Text size={11} style={styles.glassMutedText}>
                          {equipment.machine_code}
                        </Text>
                      </View>
                      <Ionicons
                        name="add-circle-outline"
                        size={20}
                        color="#C4B5FD"
                      />
                    </Pressable>
                  ))}
                  {active.equipments.length ? (
                    <View style={styles.equipmentTable}>
                      <View style={styles.equipmentTableHeader}>
                        <Text
                          size={10}
                          semibold
                          style={styles.equipmentHeaderText}
                        >
                          EQUIPMENT
                        </Text>
                        <Text
                          size={10}
                          semibold
                          style={styles.equipmentHeaderText}
                        >
                          USAGE DETAILS
                        </Text>
                      </View>
                      {active.equipments.map((equipment, equipmentIndex) => {
                        const usageDuration = Number.isFinite(
                          Number(equipment.duration_minutes),
                        )
                          ? Number(equipment.duration_minutes)
                          : null;
                        return (
                          <View
                          key={`${equipment.machine_hdr_id}-${equipmentIndex}`}
                          style={styles.equipmentTableRow}
                        >
                          <View style={styles.equipmentRowTitle}>
                            <Text semibold style={styles.workspaceValue}>
                              {equipment.equipment_name_snapshot ||
                                'Lab Equipment'}
                            </Text>
                            <Pressable
                              onPress={() =>
                                removeEquipment(equipment.machine_hdr_id)
                              }
                            >
                              <Ionicons
                                name="trash-outline"
                                size={18}
                                color="#DC2626"
                              />
                            </Pressable>
                          </View>
                          <RdDateTimeField
                            label="Usage Start Date"
                            value={equipment.usage_started_at}
                            onPress={() =>
                              setDatePickerTarget({
                                scope: 'equipment',
                                equipmentIndex,
                                field: 'start',
                              })
                            }
                          />
                          <RdDateTimeField
                            label="Usage End Date"
                            value={equipment.usage_completed_at}
                            onPress={() =>
                              setDatePickerTarget({
                                scope: 'equipment',
                                equipmentIndex,
                                field: 'end',
                              })
                            }
                          />
                          {durationInputs(
                            usageDuration,
                            (hours) =>
                              updateEquipmentDuration(
                                equipmentIndex,
                                hours,
                                durationPart(usageDuration, 'minutes'),
                              ),
                            (minutes) =>
                              updateEquipmentDuration(
                                equipmentIndex,
                                durationPart(usageDuration, 'hours'),
                                minutes,
                              ),
                          )}
                          {input(
                            equipment.usage_notes,
                            (value) =>
                              updateEquipment(
                                equipmentIndex,
                                'usage_notes',
                                value,
                              ),
                            'Usage notes',
                            true,
                          )}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  <Text h5 semibold style={styles.workspaceHeading}>
                    Parameter Result
                  </Text>
                  <Text size={10} semibold style={styles.workspaceLabel}>
                    PERFORMED BY
                  </Text>
                  <Pressable
                    style={styles.workspaceSelect}
                    onPress={() => setPerformerOpen((open) => !open)}
                  >
                    <Text style={styles.workspaceValue}>
                      {performers.find(
                        (person) =>
                          Number(person.employee_id) ===
                          Number(active.performed_by_emp_id),
                      )?.display_name || 'Select employee'}
                    </Text>
                    <Ionicons
                      name={performerOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color="rgba(255,255,255,0.72)"
                    />
                  </Pressable>
                  {performerOpen
                    ? performers.map((person) => (
                        <Pressable
                          key={person.employee_id}
                          style={styles.workspaceSearchResult}
                          onPress={() => {
                            updateParam(workspace!, {
                              ...active,
                              performed_by_emp_id: Number(person.employee_id),
                            });
                            setPerformerOpen(false);
                          }}
                        >
                          <Text style={styles.workspaceValue}>
                            {person.display_name}
                          </Text>
                        </Pressable>
                      ))
                    : null}
                  {input(
                    active.final_numeric_value,
                    (value) =>
                      updateParam(workspace!, {
                        ...active,
                        final_numeric_value: value,
                      }),
                    'Numeric value',
                  )}
                  {input(
                    active.final_result_value,
                    (value) =>
                      updateParam(workspace!, {
                        ...active,
                        final_result_value: value,
                      }),
                    'Final result',
                    true,
                  )}
                  {input(
                    active.final_observation,
                    (value) =>
                      updateParam(workspace!, {
                        ...active,
                        final_observation: value,
                      }),
                    'Observation',
                    true,
                  )}
                </ScrollView>
              )}
            </KeyboardAvoidingView>
          </Modal>
          <DateTimePickerModal
            isVisible={datePickerTarget !== null}
            mode="date"
            date={parseDateTime(pickerValue)}
            minimumDate={
              datePickerTarget?.field === 'end' && pickerStartDate
                ? parseDateTime(pickerStartDate)
                : datePickerTarget?.scope === 'entry'
                  ? oneMonthAgo()
                  : undefined
            }
            onCancel={() => setDatePickerTarget(null)}
            onConfirm={(date) => {
              if (!datePickerTarget) return;
              const field =
                datePickerTarget.field === 'start'
                  ? 'usage_started_at'
                  : 'usage_completed_at';

              if (datePickerTarget.scope === 'entry') {
                update(
                  datePickerTarget.field === 'start'
                    ? 'rd_started_at'
                    : 'rd_completed_at',
                  toApiDate(date),
                );
              } else {
                updateEquipment(
                  datePickerTarget.equipmentIndex,
                  field,
                  toApiDate(date),
                );
              }
              setDatePickerTarget(null);
            }}
          />
          <RdFeedbackModal
            feedback={feedback}
            onClose={() => setFeedback(null)}
          />
        </View>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};

export const RdEntryDetail = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {bottomBarHeight} = useAppInsets();
  const mode: RdListMode =
    route.params?.mode === 'edit' || route.params?.mode === 'approve'
      ? route.params.mode
      : 'view';
  const [entry, setEntry] = useState<any>();
  const [remarks, setRemarks] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [feedback, setFeedback] = useState<RdFeedbackState | null>(null);
  useEffect(() => {
    RdService.detail(route.params.id).then((r) => setEntry(r.data));
  }, [route.params.id]);
  if (!entry)
    return (
      <LinearGradient colors={RD_GRADIENT} style={styles.gradient}>
        <View style={styles.darkPage}>
          <RdPageHeader
            title="R&D Entry Details"
            subtitle="Research entry information"
            onBack={() => navigation.goBack()}
          />
          <ActivityIndicator style={styles.loading} color="#FFFFFF" />
        </View>
      </LinearGradient>
    );
  const canEdit = mode === 'edit' && PermissionService.canAccessRdEdit();
  const canApprove =
    mode === 'approve' && PermissionService.canAccessRdApprove();
  const refresh = async () => {
    const result = await RdService.detail(entry.id);
    if (result.success) setEntry(result.data);
  };
  const review = async (action: 'approve' | 'reject') => {
    if (action === 'reject' && !remarks.trim()) {
      setFeedback({
        kind: 'warning',
        title: 'Remarks required',
        message: 'Enter rejection remarks before returning this entry to draft.',
        actionLabel: 'Add remarks',
      });
      return;
    }

    setReviewing(true);
    try {
      const result =
        action === 'approve'
          ? await RdService.approve(entry.id, remarks)
          : await RdService.reject(entry.id, remarks);
      if (!result.success) {
        setFeedback({
          kind: 'error',
          title: `Unable to ${action} entry`,
          message: result.message || result.error || 'Please try again.',
          details: validationDetails(result.validationErrors),
          actionLabel: 'Review entry',
        });
        return;
      }
      await refresh();
      setFeedback({
        kind: 'success',
        title: action === 'approve' ? 'Entry approved' : 'Entry returned to draft',
        message:
          result.message ||
          (action === 'approve'
            ? 'The R&D entry is now approved.'
            : 'The R&D entry was returned to draft for changes.'),
      });
    } catch (error: any) {
      setFeedback({
        kind: 'error',
        title: `Unable to ${action} entry`,
        message: error?.message || 'A network error occurred. Please try again.',
        actionLabel: 'Okay',
      });
    } finally {
      setReviewing(false);
    }
  };
  return (
    <LinearGradient colors={RD_GRADIENT} style={styles.gradient}>
      <KeyboardAvoidingView
        style={styles.darkPage}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.darkPage}>
          <RdPageHeader
            title="R&D Entry Details"
            subtitle={entry.project_name || 'Research entry information'}
            onBack={() => navigation.goBack()}
          />
          <ScrollView
            contentContainerStyle={[
              styles.content,
              {paddingBottom: bottomBarHeight + 28},
            ]}
          >
            <RdGlassSection title="Research Overview">
              <RdDetailRow label="Project" value={entry.project_name} />
              <RdDetailRow label="Batch Number" value={entry.batch_no} />
              <RdDetailRow label="Product" value={entry.product_name} />
              <RdDetailRow label="R&D Status" value={entry.rd_status} />
              <RdDetailRow
                label="Approval Status"
                value={entry.approval_status}
              />
              <RdDetailRow label="Output Status" value={entry.output_status} />
            </RdGlassSection>

            <RdGlassSection title="R&D Timeline">
              <RdDetailRow
                label="R&D Start Date"
                value={displayDateTime(entry.rd_started_at)}
              />
              <RdDetailRow
                label="R&D End Date"
                value={displayDateTime(entry.rd_completed_at)}
              />
              <RdDetailRow
                label="Total R&D Duration"
                value={displayDuration(entry.total_rd_duration_minutes)}
              />
            </RdGlassSection>

            <Text h5 semibold style={styles.heading}>
              Parameter Workspaces
            </Text>
            {(entry.parameters || []).map(
              (parameter: any, parameterIndex: number) => (
                <RdGlassSection
                  key={parameter.id}
                  title={`Parameter ${parameter.line_no || parameterIndex + 1}: ${parameter.parameter_name_snapshot || 'Unnamed Parameter'}`}
                >
                  <RdDetailRow
                    label="Source"
                    value={
                      parameter.source_type === 'mapped'
                        ? 'Existing Parameter'
                        : 'Custom Parameter'
                    }
                  />
                  <RdDetailRow
                    label="Test Mode"
                    value={parameter.test_mode_snapshot}
                  />
                  <RdDetailRow
                    label="Input Type"
                    value={parameter.result_input_type_snapshot}
                  />
                  <RdDetailRow
                    label="Performed By"
                    value={
                      parameter.performed_by_name ||
                      parameter.performed_by_emp_id
                    }
                  />
                  {parameter.parameter_description_snapshot ? (
                    <RdDetailRow
                      label="Parameter Description"
                      value={parameter.parameter_description_snapshot}
                    />
                  ) : null}

                  <Text size={11} semibold style={styles.reportSubheading}>
                    EXPERIMENTS AND PROCESSES
                  </Text>
                  {(parameter.runs || []).length ? (
                    parameter.runs.map((run: any) => (
                      <View
                        key={run.id || run.run_no}
                        style={styles.experimentCard}
                      >
                        <View style={styles.experimentHeader}>
                          <Text semibold style={styles.lightText}>
                            Exp {run.run_no}
                          </Text>
                          <Text size={10} style={styles.experimentStatus}>
                            {run.run_status || 'DRAFT'}
                          </Text>
                        </View>
                        {(run.processes || []).length ? (
                          run.processes.map(
                            (process: any, processIndex: number) => (
                              <View
                                key={
                                  process.id || `${run.run_no}-${processIndex}`
                                }
                                style={styles.processDetailCard}
                              >
                                <Text semibold style={styles.lightText}>
                                  {processIndex + 1}.{' '}
                                  {process.process_name_snapshot ||
                                    'Unnamed Process'}
                                </Text>
                                <RdDetailRow
                                  label="Result Value"
                                  value={process.result_value}
                                />
                                <RdDetailRow
                                  label="Observation"
                                  value={process.observation}
                                />
                                <RdDetailRow
                                  label="Remarks"
                                  value={process.remarks}
                                />
                              </View>
                            ),
                          )
                        ) : (
                          <Text size={12} style={styles.glassMutedText}>
                            No process or element was recorded for this
                            experiment.
                          </Text>
                        )}
                      </View>
                    ))
                  ) : (
                    <Text size={12} style={styles.glassMutedText}>
                      No experiments were recorded for this parameter.
                    </Text>
                  )}

                  <Text size={11} semibold style={styles.reportSubheading}>
                    LAB EQUIPMENTS
                  </Text>
                  {(parameter.equipments || []).length ? (
                    parameter.equipments.map(
                      (equipment: any, equipmentIndex: number) => (
                        <View
                          key={
                            equipment.id || `${parameter.id}-${equipmentIndex}`
                          }
                          style={styles.equipmentDetailCard}
                        >
                          <Text semibold style={styles.lightText}>
                            {equipment.equipment_name_snapshot ||
                              'Lab Equipment'}
                          </Text>
                          <Text size={11} style={styles.glassMutedText}>
                            {equipment.equipment_code_snapshot ||
                              'Equipment code not recorded'}
                          </Text>
                          <RdDetailRow
                            label="Usage Start"
                            value={displayDateTime(equipment.usage_started_at)}
                          />
                          <RdDetailRow
                            label="Usage End"
                            value={displayDateTime(
                              equipment.usage_completed_at,
                            )}
                          />
                          <RdDetailRow
                            label="Usage Duration"
                            value={displayDuration(equipment.duration_minutes)}
                          />
                          <RdDetailRow
                            label="Usage Notes"
                            value={equipment.usage_notes}
                          />
                        </View>
                      ),
                    )
                  ) : (
                    <Text size={12} style={styles.glassMutedText}>
                      No lab equipment was recorded for this parameter.
                    </Text>
                  )}

                  <Text size={11} semibold style={styles.reportSubheading}>
                    PARAMETER RESULT
                  </Text>
                  <RdDetailRow
                    label="Numeric Value"
                    value={parameter.final_numeric_value}
                  />
                  <RdDetailRow
                    label="Final Result"
                    value={parameter.final_result_value}
                  />
                  <RdDetailRow
                    label="Observation"
                    value={parameter.final_observation}
                  />
                </RdGlassSection>
              ),
            )}

            <RdGlassSection title="Output and Attachments">
              <RdDetailRow
                label="Output Summary"
                value={entry.output_summary}
              />
              <RdDetailRow
                label="R&D Summary Remarks"
                value={entry.rd_summary_remarks}
              />
              <RdDetailRow
                label="Attachments"
                value={`${entry.attachments?.length || 0} file(s)`}
              />
              {entry.review_comments ? (
                <RdDetailRow
                  label="Review Remarks"
                  value={entry.review_comments}
                />
              ) : null}
            </RdGlassSection>

            {false && (
              <>
                <Text style={styles.lightText}>
                  {entry.batch_no} | {entry.product_name}
                </Text>
                <Text style={styles.muted}>
                  {entry.rd_status} • {entry.approval_status}
                </Text>
                {(entry.parameters || []).map((p: any) => (
                  <View key={p.id} style={styles.glassEntry}>
                    <View>
                      <Text semibold style={styles.lightText}>
                        {p.parameter_name_snapshot}
                      </Text>
                      <Text size={12} style={styles.glassMutedText}>
                        {p.runs?.length || 0} experiments •{' '}
                        {p.equipments?.length || 0} equipment
                      </Text>
                      {p.runs?.map((r: any) => (
                        <Text
                          key={r.id}
                          size={11}
                          style={styles.glassMutedText}
                        >
                          Exp{r.run_no}:{' '}
                          {r.processes
                            ?.map((x: any) => x.process_name_snapshot)
                            .join(', ') || 'No processes'}
                        </Text>
                      ))}
                    </View>
                  </View>
                ))}
                <Text h5 semibold style={styles.heading}>
                  Output Summary
                </Text>
                <Text style={styles.lightText}>
                  {entry.output_summary || '-'}
                </Text>
                <Text size={12} style={styles.muted}>
                  Attachments: {entry.attachments?.length || 0}. Files can be
                  opened from the attachment service after upload.
                </Text>
              </>
            )}
            {canEdit && entry.approval_status !== 'Approved' && (
              <Pressable
                style={styles.secondary}
                onPress={() =>
                  navigation.navigate('RdEntryEditor', {id: entry.id})
                }
              >
                <Text semibold style={styles.secondaryText}>
                  Edit Entry
                </Text>
              </Pressable>
            )}
            {canApprove && entry.approval_status !== 'Approved' && (
              <>
                <TextInput
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder="Review remarks"
                  multiline
                  style={[styles.input, styles.area]}
                />
                <Pressable
                  style={styles.primary}
                  disabled={reviewing}
                  onPress={() => review('approve')}
                >
                  <Text semibold style={styles.white}>
                    {reviewing ? 'Processing...' : 'Approve'}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.reject}
                  disabled={reviewing}
                  onPress={() => review('reject')}
                >
                  <Text semibold style={styles.white}>
                    Reject
                  </Text>
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <RdFeedbackModal feedback={feedback} onClose={() => setFeedback(null)} />
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  darkPage: {flex: 1},
  glassHeader: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.20)',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    backgroundColor: '#7C3AED',
  },
  headerAction: {marginLeft: 8},
  headerAddButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerDeleteButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {color: '#FFFFFF'},
  headerSubtitle: {color: 'rgba(255,255,255,0.68)'},
  workflowHeading: {
    color: 'rgba(255,255,255,0.84)',
    marginBottom: 10,
  },
  workflowColumn: {width: '48%', marginBottom: 12},
  workflowCard: {
    minHeight: 156,
    padding: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  workflowIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workflowTitle: {color: '#FFFFFF', marginTop: 12},
  workflowDescription: {
    color: 'rgba(255,255,255,0.65)',
    marginTop: 5,
    lineHeight: 17,
  },
  workflowEmpty: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  glassSection: {
    marginBottom: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  glassSectionTitle: {color: '#FFFFFF', marginBottom: 8},
  glassFieldLabel: {color: 'rgba(255,255,255,0.78)', marginTop: 4},
  glassInput: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.28)',
    color: '#FFFFFF',
  },
  glassEntry: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  glassMutedText: {color: 'rgba(255,255,255,0.68)', marginTop: 4},
  statusChoiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  statusChoice: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },
  statusChoiceSelected: {backgroundColor: '#0EA5E9', borderColor: '#38BDF8'},
  statusChoiceText: {color: 'rgba(255,255,255,0.80)'},
  statusChoiceSelectedText: {color: '#FFFFFF'},
  searchPanel: {paddingHorizontal: 16, paddingBottom: 2},
  listSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    marginTop: 12,
  },
  listSearchInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
    color: '#FFFFFF',
    fontSize: 14,
  },
  loading: {marginTop: 32},
  workspacePage: {flex: 1, backgroundColor: '#1E1B4B'},
  workspaceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  workspaceHeaderButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  workspaceHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  workspaceHeaderText: {flex: 1},
  workspaceTitle: {color: '#FFFFFF'},
  workspaceSubtitle: {color: 'rgba(255,255,255,0.58)'},
  workspaceDeleteButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workspaceHeading: {marginTop: 24, marginBottom: 10, color: '#FFFFFF'},
  workspaceSectionLabel: {
    color: '#C4B5FD',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  workspaceLabel: {
    color: 'rgba(255,255,255,0.62)',
    marginTop: 10,
    marginBottom: 5,
  },
  workspaceValue: {color: '#FFFFFF'},
  parameterSourceSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(196,181,253,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.28)',
  },
  parameterSourceText: {flex: 1},
  parameterSourceLabel: {marginTop: 0},
  parameterMetaGrid: {flexDirection: 'row', gap: 10, marginTop: 4},
  parameterMetaField: {flex: 1},
  workspaceReadonly: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  workspaceOptionRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  workspaceOption: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  workspaceOptionSelected: {
    backgroundColor: 'rgba(139,92,246,0.32)',
    borderColor: '#A78BFA',
  },
  workspaceOptionText: {color: 'rgba(255,255,255,0.72)'},
  workspaceOptionSelectedText: {color: '#FFFFFF'},
  workspaceSearchResult: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  workspaceSelect: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  equipmentTable: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 10,
    overflow: 'hidden',
  },
  equipmentTableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(139,92,246,0.20)',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  equipmentHeaderText: {color: '#DDD6FE'},
  equipmentTableRow: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  equipmentRowTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
  },
  processHeader: {flexDirection: 'row', alignItems: 'flex-start'},
  processName: {flex: 1},
  processRemoveButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  page: {flex: 1, backgroundColor: '#1E1B4B'},
  content: {padding: 16, paddingBottom: 110},
  hero: {padding: 24, paddingTop: 56, backgroundColor: '#0F766E'},
  white: {color: '#fff'},
  heroSub: {color: '#D1FAE5', marginTop: 4},
  grid: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  metric: {
    width: '47%',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 14,
  },
  primary: {
    minHeight: 46,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: '#8B5CF6',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
  },
  reject: {
    minHeight: 46,
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: {
    minHeight: 46,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.46)',
    backgroundColor: 'rgba(139,92,246,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  heading: {marginTop: 22, marginBottom: 8, color: '#FFFFFF'},
  lightText: {color: '#FFFFFF'},
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  runHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#FFFFFF',
    marginTop: 10,
  },
  area: {height: 84, textAlignVertical: 'top', paddingTop: 10},
  toolbar: {
    padding: 16,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  searchBtn: {
    alignSelf: 'flex-end',
    backgroundColor: '#8B5CF6',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    margin: 10,
  },
  list: {padding: 12, paddingBottom: 40},
  entry: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  alignEnd: {alignItems: 'flex-end', gap: 8},
  badge: {
    backgroundColor: 'rgba(245,158,11,0.20)',
    color: '#FCD34D',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  good: {backgroundColor: 'rgba(16,185,129,0.20)', color: '#6EE7B7'},
  muted: {color: 'rgba(255,255,255,0.58)', marginTop: 4},
  empty: {textAlign: 'center', marginTop: 40, color: 'rgba(255,255,255,0.58)'},
  bottom: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: 'rgba(30,27,75,0.94)',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  draft: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.46)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDraftText: {color: '#FFFFFF'},
  bottomPrimaryText: {color: '#FFFFFF'},
  bottomPrimary: {backgroundColor: '#8B5CF6', minHeight: 42, marginTop: 0},
  choice: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginTop: 8,
    borderRadius: 10,
  },
  teal: {color: '#C4B5FD', fontWeight: '700'},
  secondaryText: {color: '#EDE9FE'},
  inlineActionText: {color: '#C4B5FD', paddingVertical: 8},
  danger: {color: '#DC2626'},
  run: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  process: {
    borderLeftWidth: 3,
    borderLeftColor: '#A78BFA',
    paddingLeft: 10,
    marginVertical: 8,
  },
  dateTimeField: {marginTop: 4, marginBottom: 8},
  dateTimeButton: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 5,
  },
  dateTimeValue: {flex: 1, color: '#FFFFFF'},
  durationInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  durationLabel: {color: 'rgba(255,255,255,0.78)', marginRight: 4},
  durationInput: {
    width: 64,
    minHeight: 40,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 9,
    color: '#FFFFFF',
  },
  durationUnit: {color: 'rgba(255,255,255,0.72)'},
  detailRow: {
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.10)',
  },
  detailLabel: {color: 'rgba(255,255,255,0.58)', marginBottom: 3},
  detailValue: {color: '#FFFFFF', lineHeight: 18},
  reportSubheading: {
    color: '#C4B5FD',
    letterSpacing: 0.6,
    marginTop: 18,
    marginBottom: 8,
  },
  experimentCard: {
    padding: 12,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(139,92,246,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(196,181,253,0.24)',
  },
  experimentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  experimentStatus: {
    color: '#DDD6FE',
    backgroundColor: 'rgba(139,92,246,0.28)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  processDetailCard: {
    padding: 10,
    marginTop: 10,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#A78BFA',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  equipmentDetailCard: {
    padding: 10,
    marginBottom: 8,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#38BDF8',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  workspaceInput: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#FFFFFF',
    marginTop: 8,
  },
});

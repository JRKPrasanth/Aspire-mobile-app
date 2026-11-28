import React, {useCallback, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components';
import QcWorkflowService, {QcWorkflowKey, QcWorkflowRow} from '../services/QcWorkflowService';
import QcTestProcessModal from '../components/qc/QcTestProcessModal';
import QcTestProcessService, {QcTestContext} from '../services/QcTestProcessService';
import PermissionService from '../services/permissionService';

type WorkflowRouteParams = {
  workflow: QcWorkflowKey;
  title: string;
  subtitle: string;
  listParams?: Record<string, any>;
  sourceParams?: Record<string, any>;
  showCreateButton?: boolean;
  productionActionMode?: 'view' | 'approval';
};

const EMPTY_PARAMS: Record<string, any> = {};

const WORKFLOW_DETAIL_PARAMS: Record<QcWorkflowKey, Record<string, any>> = {
  purchaseQc: {},
  productionQc: {type: 'QCAPPROVE'},
  qualityIndent: {},
  purchaseMove: {},
  productionMove: {status: 'movetoinventoryqa'},
};

const extractTrailingNumber = (value: any) => {
  const text = String(value ?? '').trim();
  const match = text.match(/(\d+)\s*$/);

  if (!match) {
    return 0;
  }

  return Number(match[1]) || 0;
};

const QcWorkflowList = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const {sizes, colors} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {
    workflow,
    title,
    subtitle,
    listParams = EMPTY_PARAMS,
    sourceParams = EMPTY_PARAMS,
    showCreateButton: requestedCreateButton,
    productionActionMode = 'view',
  } = (route.params || {}) as WorkflowRouteParams;

  const canCreate =
    workflow === 'purchaseQc'
      ? PermissionService.canAccessCreatePurchaseQc()
      : workflow === 'productionQc'
        ? PermissionService.canAccessProductionQc()
        : false;
  const showCreateButton =
    (requestedCreateButton ?? (workflow === 'purchaseQc' || workflow === 'productionQc')) &&
    canCreate;

  const [rows, setRows] = useState<QcWorkflowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const searchRef = useRef('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortKey, setSortKey] = useState<'latest' | 'oldest' | 'title'>('latest');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedData, setSelectedData] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [processReminders, setProcessReminders] = useState<any[]>([]);
  const [showProcessReminders, setShowProcessReminders] = useState(false);
  const [activeProcessReminder, setActiveProcessReminder] = useState<any | null>(null);

  const workflowColor = useMemo(() => {
    switch (workflow) {
      case 'purchaseQc':
        return '#0EA5E9';
      case 'productionQc':
        return '#14B8A6';
      case 'qualityIndent':
        return '#F59E0B';
      case 'purchaseMove':
        return '#8B5CF6';
      case 'productionMove':
        return '#EF4444';
      default:
        return '#64748B';
    }
  }, [workflow]);

  const fetchRows = useCallback(async (keyword?: string) => {
    const normalizedKeyword = (keyword ?? searchRef.current).trim();
    setLoading(true);
    try {
      const response = await QcWorkflowService.list(workflow, {
        ...listParams,
        ...(normalizedKeyword ? {search: normalizedKeyword} : {}),
      });
      if (response.success && response.data) {
        const data = Array.isArray(response.data.data) ? response.data.data : response.data;
        setRows(QcWorkflowService.normalizeRows(workflow, Array.isArray(data) ? data : []));
      } else {
        setRows([]);
      }
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to load workflow data');
      setRows([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [listParams, workflow]);

  const fetchProcessReminders = useCallback(async () => {
    if (workflow !== 'purchaseQc') {
      setProcessReminders([]);
      return;
    }
    try {
      const reminders = await QcTestProcessService.pendingReminders();
      setProcessReminders(reminders);
      setShowProcessReminders(reminders.length > 0);
    } catch {
      setProcessReminders([]);
    }
  }, [workflow]);

  useFocusEffect(
    useCallback(() => {
      fetchRows();
      fetchProcessReminders();
    }, [fetchProcessReminders, fetchRows])
  );

  const updateSearch = (value: string) => {
    searchRef.current = value;
    setSearch(value);
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchRows();
  };

  const onSearchSubmit = () => {
    fetchRows(search);
  };

  const statusOptions = useMemo(() => {
    const options = Array.from(
      new Set(
        rows
          .map(row => row.status?.trim())
          .filter((status): status is string => Boolean(status))
      )
    );

    return ['all', ...options];
  }, [rows]);

  const sortOptions = useMemo(
    () => [
      {key: 'latest', label: workflow === 'purchaseQc' ? 'QC Desc' : 'Latest First'},
      {key: 'oldest', label: workflow === 'purchaseQc' ? 'QC Asc' : 'Oldest First'},
      {key: 'title', label: 'A-Z'},
    ],
    [workflow]
  );

  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    const filtered = rows.filter(row => {
      const matchesStatus =
        statusFilter === 'all' ||
        (row.status || '').trim().toLowerCase() === statusFilter.toLowerCase();

      if (!matchesStatus) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const haystack = [
        row.title,
        row.subtitle,
        row.status,
        ...(row.meta || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });

    return filtered.sort((left, right) => {
      if (sortKey === 'title') {
        return left.title.localeCompare(right.title);
      }

      const leftReference =
        workflow === 'purchaseQc'
          ? extractTrailingNumber(left.raw?.qc_number ?? left.title)
          : Number(
              workflow === 'productionQc'
                ? left.raw?.qa_submitstage_trx_hdr_id ?? left.raw?.quality_spec_trx_hdr_id
                : left.id
            ) || 0;
      const rightReference =
        workflow === 'purchaseQc'
          ? extractTrailingNumber(right.raw?.qc_number ?? right.title)
          : Number(
              workflow === 'productionQc'
                ? right.raw?.qa_submitstage_trx_hdr_id ?? right.raw?.quality_spec_trx_hdr_id
                : right.id
            ) || 0;

      if (leftReference !== rightReference) {
        return sortKey === 'oldest'
          ? leftReference - rightReference
          : rightReference - leftReference;
      }

      const leftId = Number(left.id) || 0;
      const rightId = Number(right.id) || 0;
      return sortKey === 'oldest' ? leftId - rightId : rightId - leftId;
    });
  }, [rows, search, sortKey, statusFilter, workflow]);

  const openCreateFlow = () => {
    if (workflow !== 'purchaseQc' && workflow !== 'productionQc') {
      Alert.alert('Info', 'Create flow for this workflow will be added in the next phase.');
      return;
    }

    (navigation as any).navigate('QcWorkflowSourceList', {
      workflow,
      title,
      subtitle,
      sourceParams,
      actionMode: workflow === 'productionQc' && productionActionMode === 'approval' ? 'approval' : 'create',
    });
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setSortKey('latest');
    updateSearch('');
    setShowFilters(false);
  };

  const openActionScreen = (item: QcWorkflowRow, action: 'view' | 'edit' | 'approval') => {
    if (workflow === 'purchaseQc') {
      (navigation as any).navigate('PurchaseQcAction', {
        mode: action,
        recordId: item.id,
      });
      return;
    }

    if (workflow === 'productionQc') {
      (navigation as any).navigate('ProductionQcAction', {
        mode: productionActionMode === 'approval' ? 'approval' : action === 'edit' ? 'create' : action,
        recordId: item.id,
      });
      return;
    }

    openDetail(item);
  };

  const openDetail = async (item: QcWorkflowRow) => {
    setDetailLoading(true);
    setShowDetail(true);

    try {
      let detailResponse;
      if (workflow === 'purchaseMove') {
        const qualityCheck = item.raw?.quality_check === 'Yes' ? 'Yes' : 'No';
        const [context, moveLines] = await Promise.all([
          QcWorkflowService.getDetail(workflow, item.id, {quality_check: qualityCheck === 'Yes' ? 'QC' : 'No'}),
          QcWorkflowService.getPurchaseMoveLines(item.id, qualityCheck),
        ]);
        detailResponse = {
          success: context.success && moveLines.success,
          data: {
            context: context.data?.data || context.data,
            lines: moveLines.data?.data || moveLines.data,
          },
        };
      } else {
        detailResponse = await QcWorkflowService.getDetail(
          workflow,
          item.id,
          WORKFLOW_DETAIL_PARAMS[workflow] || {}
        );
      }

      if (detailResponse.success) {
        setSelectedData(detailResponse.data?.data || detailResponse.data || item.raw);
      } else {
        setSelectedData(item.raw);
      }
    } catch (error: any) {
      setSelectedData(item.raw);
      Alert.alert('Warning', error?.message || 'Unable to load full detail, showing summary only.');
    } finally {
      setDetailLoading(false);
    }
  };

  const getStatusColor = (status?: string | null) => {
    const normalized = String(status || '').trim().toUpperCase();

    switch (normalized) {
      case 'APPROVED':
      case 'ACCEPTED':
        return colors.success;
      case 'REJECTED':
      case 'FAILED':
        return colors.danger;
      case 'INITIATED':
      case 'PENDING':
        return colors.info;
      case 'DRAFT':
        return colors.warning;
      default:
        return workflowColor;
    }
  };

  const renderCard = ({item}: {item: QcWorkflowRow}) => (
    <Pressable
      onPress={() => {
        if (workflow === 'purchaseQc' || workflow === 'productionQc') {
          openActionScreen(item, workflow === 'productionQc' && productionActionMode === 'approval' ? 'approval' : 'view');
          return;
        }
        openDetail(item);
      }}
      style={styles.cardWrap}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderLeftColor: getStatusColor(item.status),
            shadowColor: '#000000',
          },
        ]}>
        <View style={styles.cardTopRow}>
          {workflow === 'purchaseQc' || workflow === 'productionQc' ? (
            <Text semibold style={[styles.compactCardTitle, {color: '#FFFFFF'}]}>
              {item.title}
            </Text>
          ) : (
            <View style={[styles.badge, {backgroundColor: workflowColor}]}>
              <Ionicons name="layers-outline" size={16} color="#FFFFFF" />
            </View>
          )}
          {item.status ? (
            <View
              style={[
                styles.statusPill,
                {backgroundColor: `${String(getStatusColor(item.status))}20`},
              ]}>
              <Text size={11} semibold style={{color: getStatusColor(item.status)}}>
                {item.status}
              </Text>
            </View>
          ) : null}
        </View>
        {workflow !== 'purchaseQc' && workflow !== 'productionQc' ? (
          <>
            <Text size={11} semibold style={[styles.cardCaption, {color: workflowColor}]}>
              Reference
            </Text>
            <Text semibold style={[styles.cardTitle, {color: '#FFFFFF'}]}>
              {item.title}
            </Text>
          </>
        ) : null}
        {item.subtitle ? (
          <Text size={12} style={[styles.cardSubtitle, {color: 'rgba(255,255,255,0.88)'}]}>
            {item.subtitle}
          </Text>
        ) : null}
        <View style={styles.metaWrap}>
          {item.meta?.map(meta => (
            <Text key={meta} size={11} style={[styles.metaText, {color: 'rgba(255,255,255,0.68)'}]}>
              {meta}
            </Text>
          ))}
        </View>
      </View>
    </Pressable>
  );

  const visibleMetaCount = filteredRows.length;

  const renderKeyValue = (label: string, value: any) => {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    const formatted =
      typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);

    return (
      <View key={label} style={styles.detailRow}>
        <Text semibold size={12} style={styles.detailLabel}>
          {label}
        </Text>
        <Text size={12} style={styles.detailValue}>
          {formatted}
        </Text>
      </View>
    );
  };

  const renderDetailSections = () => {
    if (!selectedData) {
      return null;
    }

    if (selectedData.header || selectedData.lines || selectedData.context) {
      const sections: React.ReactNode[] = [];

      if (selectedData.header) {
        sections.push(
          <View key="header" style={styles.detailSection}>
            <Text h5 semibold style={styles.sectionTitle}>
              Header
            </Text>
            {Object.entries(selectedData.header).map(([key, value]) => renderKeyValue(key, value))}
          </View>
        );
      }

      if (selectedData.context) {
        sections.push(
          <View key="context" style={styles.detailSection}>
            <Text h5 semibold style={styles.sectionTitle}>
              Context
            </Text>
            {Object.entries(selectedData.context).map(([key, value]) => renderKeyValue(key, value))}
          </View>
        );
      }

      if (Array.isArray(selectedData.lines)) {
        sections.push(
          <View key="lines" style={styles.detailSection}>
            <Text h5 semibold style={styles.sectionTitle}>
              Lines
            </Text>
            {selectedData.lines.map((line: any, index: number) => (
              <View key={index} style={styles.lineCard}>
                <Text semibold size={12} style={styles.lineTitle}>
                  Line {line.line_no || index + 1}
                </Text>
                {Object.entries(line).map(([key, value]) => renderKeyValue(key, value))}
              </View>
            ))}
          </View>
        );
      }

      return sections;
    }

    return (
      <View style={styles.detailSection}>
        <Text h5 semibold style={styles.sectionTitle}>
          Details
        </Text>
        {Object.entries(selectedData).map(([key, value]) => renderKeyValue(key, value))}
      </View>
    );
  };

  const renderFilterModal = () => (
    <Modal
      visible={showFilters}
      animationType="slide"
      transparent
      onRequestClose={() => setShowFilters(false)}>
      <Block flex={1} style={{backgroundColor: 'rgba(0,0,0,0.5)'}} justify="flex-end">
        <Block
          style={[
            styles.filterModalCard,
            {
              backgroundColor: '#0F172A',
              paddingBottom: bottomBarHeight + sizes.sm,
            },
          ]}>
          <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.sm}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>
              Filters
            </Text>
            <Pressable onPress={() => setShowFilters(false)}>
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </Pressable>
          </Block>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Block marginBottom={sizes.sm}>
              <Text semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                Status
              </Text>
              <Block row wrap="wrap">
                {statusOptions.map(option => (
                  <Pressable
                    key={`modal-status-${option}`}
                    onPress={() => setStatusFilter(option)}
                    style={[
                      styles.modalChip,
                      {
                        backgroundColor:
                          statusFilter === option ? 'rgba(14,165,233,0.95)' : 'rgba(255,255,255,0.08)',
                        borderColor:
                          statusFilter === option ? 'rgba(125,211,252,0.95)' : 'rgba(255,255,255,0.12)',
                      },
                    ]}>
                    <Text
                      size={12}
                      semibold
                      style={{color: statusFilter === option ? '#08111F' : '#FFFFFF'}}>
                      {option === 'all' ? 'All' : option}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            <Block marginBottom={sizes.l}>
              <Text semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                Sort By
              </Text>
              <Block row wrap="wrap">
                {sortOptions.map(option => (
                  <Pressable
                    key={`modal-sort-${option.key}`}
                    onPress={() => setSortKey(option.key as 'latest' | 'oldest' | 'title')}
                    style={[
                      styles.modalChip,
                      {
                        backgroundColor:
                          sortKey === option.key ? 'rgba(14,165,233,0.95)' : 'rgba(255,255,255,0.08)',
                        borderColor:
                          sortKey === option.key ? 'rgba(125,211,252,0.95)' : 'rgba(255,255,255,0.12)',
                      },
                    ]}>
                    <Text
                      size={12}
                      semibold
                      style={{color: sortKey === option.key ? '#08111F' : '#FFFFFF'}}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </Block>
            </Block>

            <Block flex={0} row>
              <Pressable onPress={clearFilters} style={[styles.modalActionBtn, styles.modalActionGhost]}>
                <Text semibold style={{color: '#FFFFFF'}}>
                  Clear All
                </Text>
              </Pressable>
              <Pressable onPress={() => setShowFilters(false)} style={[styles.modalActionBtn, styles.modalActionPrimary]}>
                <Text semibold style={{color: '#08111F'}}>
                  Apply
                </Text>
              </Pressable>
            </Block>
          </ScrollView>
        </Block>
      </Block>
    </Modal>
  );

  return (
    <LinearGradient colors={['#1f2937', '#0f172a', '#111827']} style={styles.gradient}>
      <View style={{flex: 1}}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[styles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[styles.headerIcon, {backgroundColor: workflowColor}]}>
            <Ionicons name="grid-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>
              {title}
            </Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>
              {subtitle}
            </Text>
          </Block>
          {showCreateButton ? (
            <Pressable onPress={openCreateFlow} style={styles.headerCreateBtn}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text size={11} semibold style={{color: '#FFFFFF', marginLeft: 4}}>
                Create
              </Text>
            </Pressable>
          ) : null}
        </Block>

        <Block flex={0} row paddingHorizontal={sizes.padding} marginTop={sizes.sm} marginBottom={sizes.xs}>
          <Block
            flex={1}
            row
            align="center"
            paddingHorizontal={sizes.sm}
            marginRight={sizes.xs}
            style={[
              styles.searchWrap,
              styles.glassPanel,
            ]}>
            <Ionicons name="search" size={20} color="rgba(255,255,255,0.55)" />
            <TextInput
              placeholder="Search by QC no, product, supplier..."
              value={search}
              onChangeText={updateSearch}
              onSubmitEditing={onSearchSubmit}
              style={[styles.searchInput, {color: '#FFFFFF'}]}
              placeholderTextColor="rgba(255,255,255,0.45)"
            />
            {search.length > 0 && (
              <Pressable onPress={() => updateSearch('')}>
                <Ionicons name="close-circle" size={20} color="rgba(255,255,255,0.45)" />
              </Pressable>
            )}
          </Block>
          <Pressable onPress={() => setShowFilters(true)} style={[styles.filterButton, styles.glassPanel]}>
            <Ionicons name="options" size={22} color="#FFFFFF" />
          </Pressable>
        </Block>

        <View style={[styles.recordHintRow, {marginHorizontal: sizes.padding, marginTop: sizes.xs}]}>
          <Text size={12} style={[styles.recordHintText, {color: colors.gray}]}>
            {visibleMetaCount} record{visibleMetaCount === 1 ? '' : 's'} available. Tap any row to open full detail.
          </Text>
        </View>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={workflowColor} />
          </View>
        ) : (
          <FlatList
            data={filteredRows}
            keyExtractor={item => item.listKey || String(item.id)}
            renderItem={renderCard}
            contentContainerStyle={{
              paddingHorizontal: sizes.padding,
              paddingTop: sizes.sm,
              paddingBottom: sizes.l + bottomBarHeight,
            }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FFFFFF" />}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text size={13} style={{color: 'rgba(255,255,255,0.7)'}}>
                  No records found
                </Text>
              </View>
            }
          />
        )}
      </View>

      {renderFilterModal()}

      <Modal visible={showDetail} animationType="slide" transparent onRequestClose={() => setShowDetail(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, {paddingBottom: bottomBarHeight + 16}]}>
            <View style={styles.modalHeader}>
              <Text h5 semibold style={{color: '#FFFFFF'}}>
                {title} Detail
              </Text>
              <Pressable onPress={() => setShowDetail(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            <ScrollView
              style={{flex: 1}}
              contentContainerStyle={{paddingHorizontal: 16, paddingBottom: bottomBarHeight + 20}}
              showsVerticalScrollIndicator={false}>
              {detailLoading ? (
                <View style={styles.loaderWrap}>
                  <ActivityIndicator size="large" color={workflowColor} />
                </View>
              ) : (
                renderDetailSections()
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showProcessReminders && !activeProcessReminder}
        animationType="fade"
        transparent
        onRequestClose={() => setShowProcessReminders(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.reminderModalCard, {paddingBottom: bottomBarHeight + 16}]}>
            <View style={styles.modalHeader}>
              <View style={{flex: 1}}>
                <Text h5 semibold style={{color: '#FFFFFF'}}>Pending QC Experiments</Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.65)', marginTop: 3}}>
                  Final Submit is still required for these urgent measurements.
                </Text>
              </View>
              <Pressable onPress={() => setShowProcessReminders(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{padding: 16, paddingBottom: bottomBarHeight + 16}}>
              {processReminders.map(reminder => (
                <View key={String(reminder.id)} style={styles.reminderCard}>
                  <Text semibold style={{color: '#FFFFFF'}}>{reminder.qc_number || 'Purchase QC'}</Text>
                  <Text size={12} style={styles.reminderProduct}>
                    {[reminder.product_code, reminder.product_name].filter(Boolean).join(' - ') || '-'}
                  </Text>
                  <Text size={12} style={styles.reminderMeta}>{reminder.parameter}</Text>
                  <Text size={11} style={styles.reminderMeta}>
                    Batch: {reminder.batch_number || '-'}  |  Measurement: {reminder.measurement}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setShowProcessReminders(false);
                      setActiveProcessReminder(reminder);
                    }}
                    style={styles.completeTestButton}>
                    <Ionicons name="flask-outline" size={16} color="#FFFFFF" />
                    <Text size={12} semibold style={{color: '#FFFFFF', marginLeft: 7}}>Complete Test</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <QcTestProcessModal
        visible={Boolean(activeProcessReminder)}
        test={activeProcessReminder?.test || null}
        context={(activeProcessReminder?.context || null) as QcTestContext | null}
        onClose={() => {
          setActiveProcessReminder(null);
        }}
        onFinalized={() => {
          setActiveProcessReminder(null);
          fetchProcessReminders();
        }}
      />
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
    marginHorizontal: 10,
  },
  filterButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordHintRow: {
    paddingHorizontal: 4,
  },
  recordHintText: {
    lineHeight: 18,
  },
  cardWrap: {
    marginBottom: 8,
  },
  card: {
    borderRadius: 16,
    borderLeftWidth: 4,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardCaption: {
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cardTitle: {
    fontSize: 18,
    marginTop: 4,
  },
  compactCardTitle: {
    flex: 1,
    fontSize: 17,
    marginRight: 8,
  },
  cardSubtitle: {
    marginTop: 3,
    marginBottom: 4,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaWrap: {
    marginTop: 2,
  },
  metaText: {marginTop: 2},
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loaderWrap: {
    flex: 1,
    minHeight: 180,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    height: '90%',
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  reminderModalCard: {
    maxHeight: '82%',
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  reminderCard: {
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  reminderProduct: {color: 'rgba(255,255,255,0.86)', marginTop: 5},
  reminderMeta: {color: 'rgba(255,255,255,0.66)', marginTop: 4},
  completeTestButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 9,
    backgroundColor: '#0284C7',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailSection: {
    marginTop: 16,
  },
  sectionTitle: {
    color: '#FFFFFF',
    marginBottom: 10,
  },
  detailRow: {
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  detailLabel: {
    color: '#F8FAFC',
    marginBottom: 6,
  },
  detailValue: {
    color: '#CBD5E1',
    lineHeight: 18,
  },
  lineCard: {
    marginBottom: 14,
  },
  lineTitle: {
    color: '#FFFFFF',
    marginBottom: 8,
    fontSize: 13,
  },
  filterModalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    maxHeight: '78%',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modalChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
  },
  glassPanel: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.18)',
  },
  glassActionBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  headerCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  modalActionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActionGhost: {
    marginRight: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  modalActionPrimary: {
    backgroundColor: 'rgba(14,165,233,0.95)',
    borderWidth: 1,
    borderColor: 'rgba(125,211,252,0.95)',
  },
});

export default QcWorkflowList;

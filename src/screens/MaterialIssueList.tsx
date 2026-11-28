import React, {useCallback, useRef, useState} from 'react';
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

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import MaterialService, {
  MaterialIssueLine,
  MaterialJobCard,
  ProductQohBatch,
} from '../services/MaterialService';
import PermissionService from '../services/permissionService';

// ─── Types ─────────────────────────────────────────────────────────────────
type IssueLineEdit = MaterialIssueLine & {
  edit_mtl_qty: string;
  edit_comments: string;
  sel_subinventory_id: string;
  sel_locator_id: string;
  sel_batch_number: string;
  sel_bulk_issueqty: string;
};

type QohRow = {
  lot_number:      string;
  subinventory_id: string;
  locator_id:      string;
  qoh_qty:         number;
  qty:             string;
};
type PickerField = 'lot' | 'subinv' | 'locator';


// ─── Helpers ────────────────────────────────────────────────────────────────
const fmtDate = (d?: string | null): string => {
  if (!d) return '—';
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  } catch { return d; }
};

const statusColor = (s?: string): string => {
  switch ((s ?? '').toUpperCase()) {
    case 'OPEN':              return '#34D399';
    case 'CREATED':           return '#60A5FA';
    case 'MATERIAL ISSUED':   return '#FCD34D';
    case 'MATERIAL RECEIVED': return '#F97316';
    case 'CLOSED':            return '#9CA3AF';
    default:                  return '#A5F3FC';
  }
};

/** Live remaining balance = needed − already issued − what user is entering now */
const liveBalance = (line: IssueLineEdit): number => {
  const need    = parseFloat(String(line.issue_qty  ?? 0)) || 0;
  const already = parseFloat(String(line.issued_qty ?? 0)) || 0;
  const now     = parseFloat(line.edit_mtl_qty)            || 0;
  return parseFloat((need - already - now).toFixed(3));
};

// ─── Sub-components ─────────────────────────────────────────────────────────
const InfoBadge = ({label, value}: {label: string; value?: string | null}) => (
  <View style={S.infoBadge}>
    <Text size={9} style={{color: 'rgba(255,255,255,0.45)'}}>{label}</Text>
    <Text size={11} semibold style={{color: '#E2E8F0', marginTop: 1}} numberOfLines={1}>
      {value || '—'}
    </Text>
  </View>
);

const DetailCell = ({label, value, color}: {label: string; value?: string | number | null; color?: string}) => (
  <View style={S.detailCell}>
    <Text size={10} style={{color: 'rgba(255,255,255,0.45)'}}>{label}</Text>
    <Text size={12} semibold style={{color: color ?? '#FFFFFF', marginTop: 2}} numberOfLines={2}>
      {value != null && value !== '' ? String(value) : '—'}
    </Text>
  </View>
);

// ─── Component ──────────────────────────────────────────────────────────────
const MaterialIssueList = () => {
  const {sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const initType: 'production' | 'packing' = route.params?.type ?? 'production';
  const lockTab = !!route.params?.lockTab;
  const [activeTab, setActiveTab] = useState<'production' | 'packing'>(initType);
  const [allowedTabs, setAllowedTabs] = useState<Array<'production' | 'packing'>>([initType]);

  // ── List state ──────────────────────────────────────────────────────────
  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jobs, setJobs]               = useState<MaterialJobCard[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [total, setTotal]             = useState(0);
  const [searchText, setSearchText]   = useState('');
  const momentumEnded                 = useRef(false);

  // ── Issue modal state ───────────────────────────────────────────────────
  const [showModal, setShowModal]       = useState(false);
  const [linesJob, setLinesJob]         = useState<MaterialJobCard | null>(null);
  const [linesData, setLinesData]       = useState<IssueLineEdit[]>([]);
  const [modalRemarks, setModalRemarks] = useState('');
  const [linesLoading, setLinesLoading] = useState(false);
  const [issuing, setIssuing]           = useState(false);
  /** Set of line indices currently expanded in accordion */
  const [expandedLines, setExpandedLines] = useState<Set<number>>(new Set());

  // ── QOH sub-popup state ─────────────────────────────────────────────────
  const [showQohModal, setShowQohModal] = useState(false);
  const [qohLineIdx, setQohLineIdx]     = useState(-1);
  const [qohBatches, setQohBatches]     = useState<ProductQohBatch[]>([]);
  const [qohLoading, setQohLoading]     = useState(false);
  const [qohRows, setQohRows]             = useState<QohRow[]>([]);
  const [qohError, setQohError]           = useState<string | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerRowIdx, setPickerRowIdx]   = useState(0);
  const [pickerField, setPickerField]     = useState<PickerField>('lot');

  // ── Fetch list ───────────────────────────────────────────────────────────
  const fetchJobs = useCallback(async (fetchPage = 1, append = false, tabOverride = activeTab) => {
    if (!append) setLoading(true);
    try {
      const res: any = await MaterialService.getMaterialIssueList(tabOverride, fetchPage, searchText);
      const d = res?.data;
      if (d?.success) {
        const items: MaterialJobCard[] = d.data ?? [];
        const apiTotal: number = d.total ?? 0;
        setTotal(apiTotal);
        setJobs(prev => (append ? [...prev, ...items] : items));
        const loaded = append ? (jobs.length + items.length) : items.length;
        setHasMore(loaded < apiTotal);
        setPage(fetchPage);
      }
    } catch { /* silent */ } finally {
      setLoading(false); setLoadingMore(false); setRefreshing(false);
    }
  }, [activeTab, jobs.length, searchText]);

  useFocusEffect(useCallback(() => {
    const loadScreen = async () => {
      await PermissionService.loadEmployeeAccess();

      const canAccessProduction = PermissionService.canAccessIssueProd();
      const canAccessPacking = PermissionService.canAccessIssuePack();
      const permissionTabs: Array<'production' | 'packing'> = [];

      if (canAccessProduction) permissionTabs.push('production');
      if (canAccessPacking) permissionTabs.push('packing');

      let nextTabs = permissionTabs.length > 0 ? permissionTabs : [initType];
      if (lockTab) {
        nextTabs = nextTabs.includes(initType) ? [initType] : [nextTabs[0]];
      }

      const nextTab = nextTabs.includes(initType) ? initType : nextTabs[0];
      setAllowedTabs(nextTabs);
      setActiveTab(nextTab);
      setPage(1);
      setHasMore(true);
      fetchJobs(1, false, nextTab);
    };

    loadScreen();
  }, [fetchJobs, initType, lockTab]));

  const onRefresh = () => { setRefreshing(true); fetchJobs(1, false); };

  const onEndReached = () => {
    if (!momentumEnded.current || loadingMore || !hasMore) return;
    momentumEnded.current = false;
    setLoadingMore(true);
    fetchJobs(page + 1, true);
  };

  // ── Open lines modal ─────────────────────────────────────────────────────
  const openLines = async (job: MaterialJobCard) => {
    setLinesJob(job);
    setShowModal(true);
    setLinesLoading(true);
    setModalRemarks('');
    setExpandedLines(new Set());
    try {
      const res: any = await MaterialService.getMaterialIssueLines(job.w_jobs_hdr_id);
      const d = res?.data;
      if (d?.success) {
        if (d.job) setLinesJob(d.job);
        if (d.remarks) setModalRemarks(d.remarks);
        const raw: MaterialIssueLine[] = d.lines ?? [];
        setLinesData(raw.map(l => ({
          ...l,
          edit_mtl_qty:        String(l.mtl_issue_qty ?? l.issue_qty ?? l.qty ?? '0'),
          edit_comments:       l.comments ?? '',
          sel_subinventory_id: String(l.subinventory_id ?? ''),
          sel_locator_id:      String(l.locator_id ?? ''),
          sel_batch_number:    String(l.batchnumber ?? l.batch_number ?? ''),
          sel_bulk_issueqty:   String(l.issueqty ?? l.bulk_issueqty ?? ''),
        })));
      }
    } catch { Alert.alert('Error', 'Failed to load material lines.'); }
    finally { setLinesLoading(false); }
  };

  const closeModal = () => {
    setShowModal(false);
    setLinesJob(null);
    setLinesData([]);
    setModalRemarks('');
    setExpandedLines(new Set());
  };

  // ── Accordion helpers ────────────────────────────────────────────────────
  const toggleExpand = (idx: number) =>
    setExpandedLines(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });

  const expandAll  = () => setExpandedLines(new Set(linesData.map((_, i) => i)));
  const collapseAll = () => setExpandedLines(new Set());

  // ── Remove line ──────────────────────────────────────────────────────────
  const removeLine = (idx: number) => {
    Alert.alert('Remove Line', 'Remove this material line?', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Remove', style: 'destructive',
        onPress: () => {
          setLinesData(prev => prev.filter((_, i) => i !== idx));
          setExpandedLines(prev => {
            const next = new Set<number>();
            prev.forEach(i => { if (i < idx) next.add(i); else if (i > idx) next.add(i - 1); });
            return next;
          });
        }},
    ]);
  };

  // ── Update individual line ───────────────────────────────────────────────
  const updateLine = (idx: number, patch: Partial<IssueLineEdit>) =>
    setLinesData(prev => prev.map((l, i) => i === idx ? {...l, ...patch} : l));

  // ── Open QOH sub-popup ───────────────────────────────────────────────────
  const openQohPopup = async (idx: number) => {
    const line = linesData[idx];
    setQohLineIdx(idx);
    setShowQohModal(true);
    setQohLoading(true);
    setQohBatches([]);
    setQohRows([]);
    setQohError(null);
    try {
      const res: any = await MaterialService.getProductQoh(line.product_id, activeTab);
      const d = res?.data;
      if (d?.success) {
        const batches: ProductQohBatch[] = d.batches ?? [];
        setQohBatches(batches);
        if (batches.length === 0) {
          setQohError('No stock available for this product in the selected sub-inventory.');
          setQohRows([{lot_number: '', subinventory_id: '', locator_id: '', qoh_qty: 0, qty: ''}]);
        } else {
          const prevLots    = (line.sel_batch_number    ?? '').split(',').filter(Boolean);
          const prevSubinvs = (line.sel_subinventory_id ?? '').split(',').filter(Boolean);
          const prevLocs    = (line.sel_locator_id      ?? '').split(',').filter(Boolean);
          const prevQtys    = (line.sel_bulk_issueqty   ?? '').split(',').filter(Boolean);
          if (prevLots.length > 0) {
            const preRows: QohRow[] = prevLots.map((lot, i) => {
              const subinvId = prevSubinvs[i] ?? '';
              const locId    = prevLocs[i]    ?? '';
              const match    = batches.find(b =>
                b.batch_number === lot &&
                String(b.subinventory_id) === subinvId &&
                String(b.locator_id)      === locId,
              );
              return {lot_number: lot, subinventory_id: subinvId, locator_id: locId,
                qoh_qty: match?.qoh_qty ?? 0, qty: prevQtys[i] ?? ''};
            });
            setQohRows(preRows);
          } else {
            setQohRows([{lot_number: '', subinventory_id: '', locator_id: '', qoh_qty: 0, qty: ''}]);
          }
        }
      } else {
        setQohError(d?.message ?? 'Failed to load stock data.');
        setQohRows([{lot_number: '', subinventory_id: '', locator_id: '', qoh_qty: 0, qty: ''}]);
      }
    } catch {
      setQohError('Network error. Please check your connection and try again.');
    } finally { setQohLoading(false); }
  };

  const retryQohLoad = () => {
    if (qohLineIdx >= 0) openQohPopup(qohLineIdx);
  };

  // -- QOH row management --
  const addQohRow = () =>
    setQohRows(prev => [...prev, {lot_number: '', subinventory_id: '', locator_id: '', qoh_qty: 0, qty: ''}]);

  const removeQohRow = (i: number) =>
    setQohRows(prev => prev.filter((_, j) => j !== i));

  const updateQohRow = (i: number, patch: Partial<QohRow>) =>
    setQohRows(prev => prev.map((r, j) => j === i ? {...r, ...patch} : r));

  // -- Cascading data helpers --
  const getQohLots = () => [...new Set(qohBatches.map(b => b.batch_number))];

  const getQohSubinvs = (lot: string): ProductQohBatch[] => {
    const seen = new Set<string>();
    return qohBatches
      .filter(b => b.batch_number === lot)
      .filter(b => { const k = String(b.subinventory_id); if (seen.has(k)) return false; seen.add(k); return true; });
  };

  const getQohLocators = (lot: string, subinvId: string): ProductQohBatch[] =>
    qohBatches.filter(b => b.batch_number === lot && String(b.subinventory_id) === subinvId);

  const findQohBatch = (lot: string, subinvId: string, locatorId: string) =>
    qohBatches.find(b =>
      b.batch_number === lot &&
      String(b.subinventory_id) === subinvId &&
      String(b.locator_id) === locatorId,
    );

  // -- Picker handlers --
  const openPicker = (rowIdx: number, field: PickerField) => {
    setPickerRowIdx(rowIdx);
    setPickerField(field);
    setPickerVisible(true);
  };

  const selectPickerValue = (value: string) => {
    setPickerVisible(false);
    const row = qohRows[pickerRowIdx];
    if (pickerField === 'lot') {
      updateQohRow(pickerRowIdx, {lot_number: value, subinventory_id: '', locator_id: '', qoh_qty: 0});
    } else if (pickerField === 'subinv') {
      updateQohRow(pickerRowIdx, {subinventory_id: value, locator_id: '', qoh_qty: 0});
    } else {
      const batch = findQohBatch(row.lot_number, row.subinventory_id, value);
      updateQohRow(pickerRowIdx, {locator_id: value, qoh_qty: batch?.qoh_qty ?? 0});
    }
  };

  // -- Confirm QOH selection --
  const confirmQoh = () => {
    const selected = qohRows.filter(r =>
      r.lot_number && r.subinventory_id && r.locator_id && parseFloat(r.qty) > 0,
    );
    if (selected.length === 0) {
      Alert.alert('Validation', 'Complete at least one row: select batch, subinventory, locator, and enter quantity.');
      return;
    }
    const overRow = selected.find(r => parseFloat(r.qty) > r.qoh_qty);
    if (overRow) {
      Alert.alert('Qty Exceeds Stock', `Batch "${overRow.lot_number}" has only ${overRow.qoh_qty} in stock.`);
      return;
    }
    const totalQty = selected.reduce((s, r) => s + (parseFloat(r.qty) || 0), 0);
    updateLine(qohLineIdx, {
      edit_mtl_qty:        String(Math.round(totalQty * 1000) / 1000),
      sel_subinventory_id: selected.map(r => r.subinventory_id).join(','),
      sel_locator_id:      selected.map(r => r.locator_id).join(','),
      sel_batch_number:    selected.map(r => r.lot_number).join(','),
      sel_bulk_issueqty:   selected.map(r => r.qty).join(','),
    });
    setShowQohModal(false);
    setQohRows([]);
    setQohLineIdx(-1);
  };

  // ── Submit issue ─────────────────────────────────────────────────────────
  const submitIssue = async () => {
    if (!linesJob || linesData.length === 0) return;
    const invalid = linesData.some(l => parseFloat(l.edit_mtl_qty) <= 0);
    if (invalid) {
      Alert.alert('Validation', 'All issue quantities must be greater than 0.');
      return;
    }
    Alert.alert('Confirm Issue', `Issue materials for Job #${linesJob.job_no}?`, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Issue', style: 'default', onPress: async () => {
        setIssuing(true);
        try {
          const payload = linesData.map(l => ({
            product_id:      l.product_id,
            uom_code_id:     l.uom_code_id,
            qty:             l.qty,
            issue_qty:       l.issue_qty,
            mtl_issue_qty:   parseFloat(l.edit_mtl_qty) || 0,
            comments:        l.edit_comments,
            subinventory_id: l.sel_subinventory_id,
            locator_id:      l.sel_locator_id,
            batch_number:    l.sel_batch_number,
            bulk_issueqty:   l.sel_bulk_issueqty,
          }));
          const res: any = await MaterialService.saveMaterialIssue(
            linesJob.w_jobs_hdr_id, payload, modalRemarks,
          );
          const d = res?.data;
          if (d?.success) {
            Alert.alert('Success', 'Materials issued successfully.');
            closeModal();
            fetchJobs(1, false);
          } else {
            Alert.alert('Error', d?.message ?? 'Failed to issue materials.');
          }
        } catch { Alert.alert('Error', 'Network error. Please try again.'); }
        finally { setIssuing(false); }
      }},
    ]);
  };

  // ── Render list card ─────────────────────────────────────────────────────
  const renderJob = ({item}: {item: MaterialJobCard}) => {
    const sColor = statusColor(item.job_status);
    return (
      <Pressable onPress={() => openLines(item)} style={S.card}>
        {/* Top row: Job No + Status */}
        <View style={S.cardTopRow}>
          <View style={S.jobNoBadge}>
            <Ionicons name="document-text-outline" size={11} color="#C4B5FD" style={{marginRight: 4}} />
            <Text size={12} semibold style={{color: '#C4B5FD'}}>{item.job_no}</Text>
          </View>
          <View style={[S.statusBadge, {borderColor: sColor + '55', backgroundColor: sColor + '22'}]}>
            <View style={[S.statusDot, {backgroundColor: sColor}]} />
            <Text size={10} semibold style={{color: sColor}}>
              {item.job_status || 'OPEN'}
            </Text>
          </View>
        </View>

        {/* Product Name */}
        <Text semibold size={14} style={{color: '#FFFFFF', marginTop: 6, lineHeight: 20}} numberOfLines={2}>
          {item.concatenated_product}
        </Text>

        {/* Info grid: 4 badges in 2×2 */}
        <View style={S.infoBadgeRow}>
          <InfoBadge label="Job Date"    value={fmtDate(item.job_date)} />
          <InfoBadge label="Batch No"    value={item.batch_no} />
          <InfoBadge label="Completion"  value={fmtDate(item.job_completion_date)} />
          <InfoBadge label="UOM"         value={item.uom_code} />
        </View>

        {/* Footer: Adj Qty + Issue button */}
        <View style={S.cardFooter}>
          <View style={S.adjQtyChip}>
            <Ionicons name="cube-outline" size={12} color="#FCD34D" style={{marginRight: 4}} />
            <Text size={12} semibold style={{color: '#FCD34D'}}>Adj Qty: {item.job_adjusted_qty}</Text>
          </View>
          <View style={S.issueBtnSmall}>
            <Ionicons name="arrow-forward-circle-outline" size={14} color="#A5F3FC" />
            <Text size={12} style={{color: '#A5F3FC', marginLeft: 4}}>
              {item.job_status === 'MATERIAL ISSUED' ? 'View Issue' : 'Issue Materials'}
            </Text>
          </View>
        </View>
      </Pressable>
    );
  };

  // ── Main render ──────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1}}>
      {/* Header */}
      <Block flex={0} row align="center" paddingHorizontal={sizes.padding}
        style={[S.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
        <Pressable onPress={() => navigation.goBack()} style={S.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={[S.headerIcon, {backgroundColor: '#0EA5E9'}]}>
          <Ionicons name="cube-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>Material Issue</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Issue raw materials for job cards</Text>
        </Block>
      </Block>

      {/* Tabs */}
      <View style={S.tabRow}>
        {allowedTabs.map(t => (
          <Pressable key={t}
            onPress={() => { setActiveTab(t); setPage(1); setHasMore(true); setTotal(0); fetchJobs(1, false, t); }}
            style={[S.tab, activeTab === t && S.tabActive]}>
            <Text size={13} semibold={activeTab === t}
              style={{color: activeTab === t ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}}>
              {t === 'production' ? 'Production' : 'Packing'}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Total count bar */}
      {!loading && total > 0 && (
        <View style={S.totalBar}>
          <Ionicons name="layers-outline" size={13} color="rgba(255,255,255,0.55)" />
          <Text size={12} style={{color: 'rgba(255,255,255,0.7)', marginLeft: 6}}>
            {total} job card{total !== 1 ? 's' : ''} pending material issue
          </Text>
        </View>
      )}

      {/* Search */}
      <View style={[S.searchRow, {marginHorizontal: sizes.padding}]}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={{marginRight: 8}} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => fetchJobs(1, false)}
          returnKeyType="search"
          placeholder="Search job no / product…"
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={S.searchInput}
        />
        {searchText.length > 0 && (
          <Pressable onPress={() => { setSearchText(''); fetchJobs(1, false); }}>
            <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
          </Pressable>
        )}
      </View>

      <FlatList
        data={jobs}
        keyExtractor={item => String(item.w_jobs_hdr_id)}
        renderItem={renderJob}
        ListEmptyComponent={
          <View style={S.empty}>
            <Ionicons name="cube-outline" size={48} color="rgba(255,255,255,0.2)" />
            <Text style={{color: 'rgba(255,255,255,0.4)', marginTop: 12}}>
              {loading ? 'Loading…' : 'No pending job cards'}
            </Text>
          </View>
        }
        contentContainerStyle={{
          paddingHorizontal: sizes.padding, paddingTop: 12,
          paddingBottom: bottomBarHeight + 24, flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
            tintColor="rgba(255,255,255,0.5)" />
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.3}
        onMomentumScrollBegin={() => { momentumEnded.current = true; }}
        ListFooterComponent={
          loadingMore
            ? <ActivityIndicator color="rgba(255,255,255,0.5)" style={{marginVertical: 12}} />
            : null
        }
      />

      {/* ISSUE MODAL (full-screen) */}
      <Modal visible={showModal} animationType="slide" onRequestClose={closeModal}>
        <LinearGradient colors={['#1e1b4b', '#1e3a8a', '#0f172a']} style={{flex: 1}}>
          {/* Modal header */}
          <View style={[S.mHeader, {paddingTop: statusBarHeight + 10}]}>
            <Pressable onPress={closeModal} style={S.backBtn}>
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <View style={{flex: 1, marginLeft: 10}}>
              <Text semibold size={15} style={{color: '#FFFFFF'}}>Issue Materials</Text>
              <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}} numberOfLines={1}>
                {linesJob?.job_no} � {linesJob?.concatenated_product}
              </Text>
            </View>
          </View>

          {linesLoading ? (
            <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
              <ActivityIndicator color="rgba(255,255,255,0.6)" size="large" />
              <Text size={13} style={{color: 'rgba(255,255,255,0.5)', marginTop: 12}}>Loading lines…</Text>
            </View>
          ) : (
            <>
              <ScrollView style={{flex: 1}} showsVerticalScrollIndicator={false}
                contentContainerStyle={{padding: 14, paddingBottom: 8}}>

                {/* ── Job Card Details (compact 8-field grid) ── */}
                <View style={S.sectionCard}>
                  <Text size={12} semibold style={S.sectionTitle}>Job Card Details</Text>
                  {/* Product name — full width at top */}
                  <Text size={13} semibold style={{color: '#FFFFFF', marginBottom: 10}} numberOfLines={2}>
                    {linesJob?.concatenated_product ?? '—'}
                  </Text>
                  <View style={S.detailGrid}>
                    <DetailCell label="Job No"          value={linesJob?.job_no} />
                    <DetailCell label="Batch No"         value={linesJob?.batch_no} />
                    <DetailCell label="Job Date"         value={fmtDate(linesJob?.job_date)} />
                    <DetailCell label="Completion Date"  value={fmtDate(linesJob?.job_completion_date)} />
                    <DetailCell label="Status"           value={linesJob?.job_status}
                      color={statusColor(linesJob?.job_status)} />
                    <DetailCell label="UOM"              value={linesJob?.uom_code} />
                    <DetailCell label="Adjusted Qty"     value={linesJob?.job_adjusted_qty} color="#FCD34D" />
                    <DetailCell label="Job Qty"          value={linesJob?.job_qty} />
                  </View>
                </View>

                {/* Remarks */}
                <View style={S.sectionCard}>
                  <Text size={12} semibold style={S.sectionTitle}>Remarks</Text>
                  <TextInput
                    value={modalRemarks}
                    onChangeText={setModalRemarks}
                    placeholder="Enter remarks for this issue�"
                    placeholderTextColor="rgba(255,255,255,0.3)"
                    multiline
                    numberOfLines={2}
                    style={S.remarksInput}
                  />
                </View>

                {/* Material Lines heading with expand/collapse all */}
                <View style={S.linesHeader}>
                  <Text size={13} semibold style={{color: '#FFFFFF'}}>
                    Material Lines ({linesData.length})
                  </Text>
                  {linesData.length > 0 && (
                    <View style={{flexDirection: 'row', gap: 8}}>
                      <Pressable onPress={expandAll} style={S.toggleAllBtn}>
                        <Text size={11} style={{color: '#A5F3FC'}}>Expand All</Text>
                      </Pressable>
                      <Pressable onPress={collapseAll} style={S.toggleAllBtn}>
                        <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>Collapse</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {linesData.length === 0 ? (
                  <View style={S.emptyLines}>
                    <Ionicons name="layers-outline" size={36} color="rgba(255,255,255,0.2)" />
                    <Text size={13} style={{color: 'rgba(255,255,255,0.4)', marginTop: 8}}>No material lines</Text>
                  </View>
                ) : linesData.map((line, idx) => {
                  const isExpanded  = expandedLines.has(idx);
                  const bal         = liveBalance(line);
                  const batchCount  = (line.sel_batch_number ?? '').split(',').filter(Boolean).length;
                  const needed      = parseFloat(String(line.issue_qty ?? 0)) || 0;
                  const entering    = parseFloat(line.edit_mtl_qty) || 0;
                  const isOver      = entering > needed;
                  const balColor    = bal <= 0 ? '#34D399' : bal < needed * 0.5 ? '#FCD34D' : '#F87171';

                  return (
                    <View key={idx} style={S.lineCard}>
                      {/* Collapsed row always visible */}
                      <Pressable onPress={() => toggleExpand(idx)} style={S.lineCollapsedRow}>
                        <View style={S.lineNoBadge}>
                          <Text size={10} semibold style={{color: '#A5F3FC'}}>{line.line_no ?? idx + 1}</Text>
                        </View>
                        <View style={{flex: 1, marginHorizontal: 8}}>
                          <Text size={12} semibold style={{color: '#FFFFFF'}} numberOfLines={1}>
                            {line.concatenated_product}
                          </Text>
                          <Text size={10} style={{color: 'rgba(255,255,255,0.45)'}}>{line.product_code}</Text>
                        </View>
                        {/* 3-qty mini summary */}
                        <View style={S.qtyMiniRow}>
                          <View style={S.qtyMini}>
                            <Text size={9} style={{color: 'rgba(255,255,255,0.4)'}}>Need</Text>
                            <Text size={11} semibold style={{color: '#60A5FA'}}>{needed}</Text>
                          </View>
                          <View style={S.qtyMini}>
                            <Text size={9} style={{color: 'rgba(255,255,255,0.4)'}}>Issued</Text>
                            <Text size={11} semibold style={{color: '#FCD34D'}}>{line.issued_qty ?? 0}</Text>
                          </View>
                          <View style={S.qtyMini}>
                            <Text size={9} style={{color: 'rgba(255,255,255,0.4)'}}>Bal</Text>
                            <Text size={11} semibold style={{color: balColor}}>{bal}</Text>
                          </View>
                        </View>
                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={16} color="rgba(255,255,255,0.35)" style={{marginLeft: 4}}
                        />
                      </Pressable>

                      {/* Batch indicator strip (if already filled) */}
                      {batchCount > 0 && !isExpanded && (
                        <View style={S.batchStrip}>
                          <Ionicons name="checkmark-circle" size={12} color="#34D399" />
                          <Text size={10} style={{color: '#34D399', marginLeft: 4}}>
                            {batchCount} batch{batchCount > 1 ? 'es' : ''} selected Qty: {line.edit_mtl_qty}
                          </Text>
                        </View>
                      )}

                      {/* Expanded edit area */}
                      {isExpanded && (
                        <View style={S.lineExpandedArea}>
                          {/* UOM + Issue Qty */}
                          <View style={S.issueQtyRow}>
                            <View style={{flexDirection: 'row', alignItems: 'center', flex: 1}}>
                              <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>UOM: </Text>
                              <Text size={12} semibold style={{color: '#FFFFFF'}}>{line.uom_code ?? '�'}</Text>
                            </View>
                            <Text size={12} style={{color: 'rgba(255,255,255,0.6)', marginRight: 8}}>
                              Issue Qty
                            </Text>
                            <TextInput
                              value={line.edit_mtl_qty}
                              onChangeText={v => updateLine(idx, {edit_mtl_qty: v})}
                              keyboardType="numeric"
                              style={[S.issueQtyInput, isOver && {borderColor: '#F87171'}]}
                              placeholderTextColor="rgba(255,255,255,0.3)"
                              placeholder="0"
                            />
                          </View>

                          {/* Live balance feedback */}
                          <View style={S.balFeedbackRow}>
                            {isOver && (
                              <Text size={10} style={{color: '#F87171'}}>
                                Exceeds needed qty ({needed})
                              </Text>
                            )}
                            {!isOver && entering > 0 && (
                              <Text size={10} style={{color: balColor}}>
                                Balance after issue: {bal}
                              </Text>
                            )}
                          </View>

                          {/* Add Issue Qty from Stock */}
                          <Pressable onPress={() => openQohPopup(idx)} style={S.addIssueQtyBtn}>
                            <Ionicons name="layers-outline" size={14} color="#A5F3FC" />
                            <Text size={12} style={{color: '#A5F3FC', marginLeft: 6}}>
                              Add Issue Qty from Stock
                            </Text>
                            {batchCount > 0 && (
                              <View style={S.batchChip}>
                                <Text size={10} style={{color: '#6EE7B7'}}>
                                  {batchCount} batch{batchCount > 1 ? 'es' : ''}
                                </Text>
                              </View>
                            )}
                            <Ionicons name="chevron-forward" size={14}
                              color="rgba(255,255,255,0.4)" style={{marginLeft: 'auto'}} />
                          </Pressable>

                          {/* Comments */}
                          <TextInput
                            value={line.edit_comments}
                            onChangeText={v => updateLine(idx, {edit_comments: v})}
                            placeholder="Comments (optional)"
                            placeholderTextColor="rgba(255,255,255,0.3)"
                            style={[S.commentsInput, {marginTop: 8}]}
                          />

                          {/* Remove */}
                          <Pressable onPress={() => removeLine(idx)} style={S.removeLineBtn}>
                            <Ionicons name="trash-outline" size={14} color="#F87171" />
                            <Text size={12} style={{color: '#F87171', marginLeft: 6}}>Remove Line</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>

              {/* Submit always visible */}
              {linesData.length > 0 && (
                <View style={[S.submitRow, {paddingBottom: Math.max(bottomBarHeight, 12) + 4}]}>
                  <Pressable onPress={submitIssue} disabled={issuing}
                    style={[S.submitBtn, issuing && {opacity: 0.6}]}>
                    {issuing ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                        <Text semibold size={15} style={{color: '#FFFFFF', marginLeft: 8}}>
                          Confirm Issue
                        </Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}
            </>
          )}
        </LinearGradient>
      </Modal>

      {/* QOH BATCH POPUP */}
      <Modal visible={showQohModal} animationType="slide" onRequestClose={() => setShowQohModal(false)}>
        <LinearGradient colors={['#1e1b4b', '#0f172a']} style={{flex: 1}}>
          {/* Header */}
          <View style={[S.mHeader, {paddingTop: statusBarHeight + 10}]}>
            <Pressable onPress={() => setShowQohModal(false)} style={S.backBtn}>
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </Pressable>
            <View style={{flex: 1, marginLeft: 10}}>
              <Text semibold size={15} style={{color: '#FFFFFF'}}>Stock Add Issue Qty</Text>
              {qohLineIdx >= 0 && linesData[qohLineIdx] && (
                <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}} numberOfLines={1}>
                  {linesData[qohLineIdx].concatenated_product}
                </Text>
              )}
            </View>
          </View>

          {/* Needed / Selected summary bar */}
          {qohLineIdx >= 0 && linesData[qohLineIdx] && (
            <View style={S.qohInfoBar}>
              <View style={{flexDirection: 'row', gap: 20}}>
                <Text size={12} style={{color: 'rgba(255,255,255,0.7)'}}>
                  Needed:{' '}
                  <Text semibold size={13} style={{color: '#FCD34D'}}>
                    {linesData[qohLineIdx].issue_qty}
                  </Text>
                </Text>
                <Text size={12} style={{color: 'rgba(255,255,255,0.7)'}}>
                  Selected:{' '}
                  <Text semibold size={13} style={{color: '#34D399'}}>
                    {qohRows.reduce((s, r) => s + (parseFloat(r.qty) || 0), 0).toFixed(3)}
                  </Text>
                </Text>
              </View>
            </View>
          )}

          {qohLoading ? (
            <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
              <ActivityIndicator color="rgba(255,255,255,0.6)" size="large" />
              <Text size={13} style={{color: 'rgba(255,255,255,0.5)', marginTop: 10}}>
                Loading stock detail
              </Text>
            </View>
          ) : (
            <>
              <ScrollView style={{flex: 1}} contentContainerStyle={{padding: 12, paddingBottom: 8}}>
                {qohError ? (
                  <View style={S.qohEmpty}>
                    <Ionicons name="alert-circle-outline" size={44} color="rgba(248,113,113,0.5)" />
                    <Text size={13} style={{color: '#F87171', marginTop: 10, textAlign: 'center'}}>
                      {qohError}
                    </Text>
                    <Pressable onPress={retryQohLoad} style={S.retryBtn}>
                      <Ionicons name="refresh-outline" size={14} color="#A5F3FC" />
                      <Text size={12} style={{color: '#A5F3FC', marginLeft: 6}}>Retry</Text>
                    </Pressable>
                  </View>
                ) : qohBatches.length === 0 ? (
                  <View style={S.qohEmpty}>
                    <Ionicons name="cube-outline" size={44} color="rgba(255,255,255,0.15)" />
                    <Text size={13} style={{color: 'rgba(255,255,255,0.4)', marginTop: 10, textAlign: 'center'}}>
                      No stock available for this product
                    </Text>
                    <Pressable onPress={retryQohLoad} style={S.retryBtn}>
                      <Ionicons name="refresh-outline" size={14} color="#A5F3FC" />
                      <Text size={12} style={{color: '#A5F3FC', marginLeft: 6}}>Retry</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {/* QOH Entry Rows - each row: Lot > Subinventory > Locator > QOH > Qty */}
                    {qohRows.map((row, ri) => {
                      const isOver = row.qoh_qty > 0 && parseFloat(row.qty) > row.qoh_qty;
                      const subinvLabel = row.subinventory_id
                        ? (qohBatches.find(b => String(b.subinventory_id) === row.subinventory_id)?.subinventory_name ?? row.subinventory_id)
                        : null;
                      const locLabel = row.locator_id
                        ? (qohBatches.find(b => String(b.locator_id) === row.locator_id)?.locator_code ?? row.locator_id)
                        : null;
                      return (
                        <View key={ri} style={[S.qohRowCard, isOver && {borderColor: 'rgba(239,68,68,0.5)'}]}>
                          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
                            <View style={{backgroundColor: 'rgba(14,165,233,0.2)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3}}>
                              <Text size={11} semibold style={{color: '#A5F3FC'}}>#{ri + 1}</Text>
                            </View>
                            {qohRows.length > 1 && (
                              <Pressable onPress={() => removeQohRow(ri)} style={{padding: 4}}>
                                <Ionicons name='close-circle' size={20} color='#F87171' />
                              </Pressable>
                            )}
                          </View>

                          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 4}}>Lot Number</Text>
                          <Pressable onPress={() => openPicker(ri, 'lot')} style={S.qohSelField}>
                            <Text size={13} style={S.qohSelText} numberOfLines={1}>
                              {row.lot_number || '-- Please Select --'}
                            </Text>
                            <Ionicons name='chevron-down' size={14} color='rgba(255,255,255,0.4)' />
                          </Pressable>

                          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginTop: 8, marginBottom: 4}}>Subinventory</Text>
                          <Pressable
                            onPress={() => { if (row.lot_number) openPicker(ri, 'subinv'); }}
                            style={[S.qohSelField, !row.lot_number && {opacity: 0.5}]}>
                            <Text size={13} style={S.qohSelText} numberOfLines={1}>
                              {subinvLabel || '-- Please Select --'}
                            </Text>
                            <Ionicons name='chevron-down' size={14} color='rgba(255,255,255,0.4)' />
                          </Pressable>

                          <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginTop: 8, marginBottom: 4}}>Locator</Text>
                          <Pressable
                            onPress={() => { if (row.subinventory_id) openPicker(ri, 'locator'); }}
                            style={[S.qohSelField, !row.subinventory_id && {opacity: 0.5}]}>
                            <Text size={13} style={S.qohSelText} numberOfLines={1}>
                              {locLabel || '-- Please Select --'}
                            </Text>
                            <Ionicons name='chevron-down' size={14} color='rgba(255,255,255,0.4)' />
                          </Pressable>

                          <View style={{flexDirection: 'row', alignItems: 'flex-end', marginTop: 10, gap: 10}}>
                            <View style={{flex: 1}}>
                              <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 4}}>QOH</Text>
                              <View style={{backgroundColor: 'rgba(52,211,153,0.1)', borderRadius: 8, borderWidth: 1, borderColor: 'rgba(52,211,153,0.25)', paddingHorizontal: 10, paddingVertical: 9}}>
                                <Text size={13} semibold style={{color: '#34D399'}}>{String(row.qoh_qty || 0)}</Text>
                              </View>
                            </View>
                            <View style={{flex: 1}}>
                              <Text size={10} style={{color: 'rgba(255,255,255,0.45)', marginBottom: 4}}>Qty</Text>
                              <TextInput
                                value={row.qty}
                                onChangeText={v => updateQohRow(ri, {qty: v})}
                                keyboardType='numeric'
                                style={[S.qohQtyInlineInput, isOver && {borderColor: '#F87171'}]}
                                placeholder='0'
                                placeholderTextColor='rgba(255,255,255,0.3)'
                              />
                            </View>
                          </View>
                          {isOver && (
                            <Text size={10} style={{color: '#F87171', marginTop: 4}}>
                              Exceeds available stock ({row.qoh_qty})
                            </Text>
                          )}
                        </View>
                      );
                    })}

                    <Pressable onPress={addQohRow} style={S.addQohRowBtn}>
                      <Ionicons name='add-circle-outline' size={16} color='#A5F3FC' />
                      <Text size={13} style={{color: '#A5F3FC', marginLeft: 6}}>Add Another Stock Entry</Text>
                    </Pressable>
                  </>
                )}
              </ScrollView>

              {qohBatches.length > 0 && (
                <View style={[S.submitRow, {paddingBottom: Math.max(bottomBarHeight, 12) + 4}]}>
                  <Pressable onPress={confirmQoh} style={S.submitBtn}>
                    <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
                    <Text semibold size={15} style={{color: '#FFFFFF', marginLeft: 8}}>
                      Confirm Stock Selection
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          )}

          {/* PICKER BOTTOM SHEET (inline absolute overlay) */}
          {pickerVisible && (
            <Pressable style={S.pickerOverlay} onPress={() => setPickerVisible(false)}>
              <View style={S.pickerSheet}>
                <View style={S.pickerTitleRow}>
                  <Text semibold size={14} style={{color: '#FFFFFF'}}>
                    {pickerField === 'lot' ? 'Select Lot Number'
                      : pickerField === 'subinv' ? 'Select Subinventory'
                      : 'Select Locator'}
                  </Text>
                  <Pressable onPress={() => setPickerVisible(false)} style={{padding: 4}}>
                    <Ionicons name='close' size={20} color='rgba(255,255,255,0.6)' />
                  </Pressable>
                </View>
                <ScrollView style={{maxHeight: 320}} showsVerticalScrollIndicator={false}>
                  {pickerField === 'lot'
                    ? getQohLots().map(lot => (
                        <Pressable key={lot} onPress={() => selectPickerValue(lot)} style={S.pickerItem}>
                          <Ionicons name='disc-outline' size={14} color='#A5F3FC' style={{marginRight: 10}} />
                          <Text size={13} style={{color: '#FFFFFF', flex: 1}} numberOfLines={2}>{lot}</Text>
                          {qohRows[pickerRowIdx]?.lot_number === lot && (
                            <Ionicons name='checkmark-circle' size={16} color='#34D399' />
                          )}
                        </Pressable>
                      ))
                    : pickerField === 'subinv'
                    ? getQohSubinvs(qohRows[pickerRowIdx]?.lot_number ?? '').map(b => (
                        <Pressable key={String(b.subinventory_id)} onPress={() => selectPickerValue(String(b.subinventory_id))} style={S.pickerItem}>
                          <Ionicons name='layers-outline' size={14} color='#A5F3FC' style={{marginRight: 10}} />
                          <Text size={13} style={{color: '#FFFFFF', flex: 1}} numberOfLines={2}>
                            {b.subinventory_name || String(b.subinventory_id)}
                          </Text>
                          {qohRows[pickerRowIdx]?.subinventory_id === String(b.subinventory_id) && (
                            <Ionicons name='checkmark-circle' size={16} color='#34D399' />
                          )}
                        </Pressable>
                      ))
                    : getQohLocators(qohRows[pickerRowIdx]?.lot_number ?? '', qohRows[pickerRowIdx]?.subinventory_id ?? '').map(b => (
                        <Pressable key={String(b.locator_id)} onPress={() => selectPickerValue(String(b.locator_id))} style={S.pickerItem}>
                          <Ionicons name='location-outline' size={14} color='#A5F3FC' style={{marginRight: 10}} />
                          <View style={{flex: 1}}>
                            <Text size={13} style={{color: '#FFFFFF'}} numberOfLines={1}>
                              {b.locator_code || String(b.locator_id)}
                            </Text>
                            <Text size={10} style={{color: '#34D399'}}>QOH: {String(b.qoh_qty)}</Text>
                          </View>
                          {qohRows[pickerRowIdx]?.locator_id === String(b.locator_id) && (
                            <Ionicons name='checkmark-circle' size={16} color='#34D399' />
                          )}
                        </Pressable>
                      ))
                  }
                </ScrollView>
              </View>
            </Pressable>
          )}
        </LinearGradient>
      </Modal>
    </LinearGradient>
  );
};

// ─── Styles ──────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  // ── Shared ──
  header: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  mHeader: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  headerIcon: {width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center'},

  // ── Tabs / search ──
  tabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 16, marginTop: 12, marginBottom: 8,
    borderRadius: 12, padding: 4,
  },
  tab: {flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center'},
  tabActive: {backgroundColor: 'rgba(255,255,255,0.15)'},
  totalBar: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 16, marginBottom: 6,
    paddingHorizontal: 12, paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  searchRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8, marginBottom: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  searchInput: {flex: 1, color: '#FFFFFF', fontSize: 14, padding: 0},
  empty: {flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60},

  // ── List Card ──
  card: {
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    padding: 14, marginBottom: 10,
  },
  cardTopRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  jobNoBadge: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(139,92,246,0.3)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 8, borderWidth: 1,
    paddingHorizontal: 8, paddingVertical: 4, gap: 5,
  },
  statusDot: {width: 6, height: 6, borderRadius: 3},
  infoBadgeRow: {
    flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, gap: 0,
  },
  infoBadge: {
    width: '50%', paddingVertical: 5, paddingRight: 6,
  },
  cardFooter: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8},
  adjQtyChip: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(245,158,11,0.15)', borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  issueBtnSmall: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(14,165,233,0.2)', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.35)',
  },

  // ── Modal sections ──
  sectionCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 12, marginBottom: 12,
  },
  sectionTitle: {color: '#A5F3FC', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.3},
  detailGrid: {flexDirection: 'row', flexWrap: 'wrap'},
  detailCell: {width: '50%', paddingVertical: 4, paddingRight: 8},
  remarksInput: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    color: '#FFFFFF', fontSize: 13,
    paddingHorizontal: 12, paddingVertical: 8,
    minHeight: 56, textAlignVertical: 'top',
  },

  // ── Lines header ──
  linesHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 8,
  },
  toggleAllBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  emptyLines: {justifyContent: 'center', alignItems: 'center', paddingVertical: 40},

  // ── Line Card (accordion) ──
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
    marginBottom: 8, overflow: 'hidden',
  },
  lineCollapsedRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 10,
  },
  lineNoBadge: {
    backgroundColor: 'rgba(14,165,233,0.25)', borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 3, minWidth: 28, alignItems: 'center',
  },
  qtyMiniRow: {flexDirection: 'row', gap: 6},
  qtyMini: {alignItems: 'center', minWidth: 36},
  batchStrip: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingBottom: 7,
  },
  lineExpandedArea: {
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)',
    padding: 10,
  },

  // ── Issue qty in expanded ──
  issueQtyRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 4,
  },
  issueQtyInput: {
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    color: '#FFFFFF', fontSize: 14, width: 88,
    textAlign: 'center', paddingVertical: 6, paddingHorizontal: 8,
  },
  balFeedbackRow: {minHeight: 16, marginBottom: 6},
  addIssueQtyBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(14,165,233,0.15)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.3)',
    paddingHorizontal: 12, paddingVertical: 9,
  },
  batchChip: {
    backgroundColor: 'rgba(110,231,183,0.2)', borderRadius: 5,
    paddingHorizontal: 6, paddingVertical: 2, marginLeft: 8,
  },
  commentsInput: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    color: '#FFFFFF', fontSize: 13,
    paddingHorizontal: 10, paddingVertical: 7,
  },
  removeLineBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    marginTop: 8, paddingVertical: 7,
    backgroundColor: 'rgba(239,68,68,0.12)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(239,68,68,0.25)',
  },

  // ── Submit bar ──
  submitRow: {
    paddingHorizontal: 16, paddingTop: 10,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)',
  },
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#059669', borderRadius: 14, paddingVertical: 15,
  },

  // ── QOH popup ──
  qohInfoBar: {
    paddingHorizontal: 16, paddingVertical: 9,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  qohEmpty: {justifyContent: 'center', alignItems: 'center', paddingVertical: 60},
  retryBtn: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 16, backgroundColor: 'rgba(14,165,233,0.2)',
    borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.35)',
  },
  qohHeadRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 8, paddingHorizontal: 6, paddingVertical: 7, marginBottom: 2,
  },
  qohHCol: {color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase', letterSpacing: 0.3},
  qohRow: {
    flexDirection: 'row', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
    paddingVertical: 8, paddingHorizontal: 4,
  },
  qohCell: {color: '#FFFFFF', fontSize: 11, paddingRight: 4},
  qohRowCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    padding: 12, marginBottom: 12,
  },
  qohSelField: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  qohSelText: {color: '#FFFFFF', flex: 1, marginRight: 6, fontSize: 13},
  addQohRowBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(14,165,233,0.1)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.3)',
    paddingVertical: 12, marginTop: 4, marginBottom: 8,
  },
  qohQtyInlineInput: {
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    color: '#FFFFFF', fontSize: 14,
    textAlign: 'center', paddingVertical: 8, paddingHorizontal: 8,
  },
  pickerOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center', alignItems: 'center',
    zIndex: 999, elevation: 999,
  },
  pickerSheet: {
    backgroundColor: '#1e1b4b',
    borderRadius: 20,
    width: '90%',
    maxHeight: '70%',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  pickerTitleRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
    marginBottom: 8,
  },
  pickerItem: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 12, paddingHorizontal: 4,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  qohQtyInput: {
    backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 7,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
    color: '#FFFFFF', fontSize: 13,
    textAlign: 'center', paddingVertical: 5, paddingHorizontal: 4,
  },
});

export default MaterialIssueList;

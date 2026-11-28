import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import JobCardService, {JobCardItem, JobCardDetail, JobCardMaterialLine} from '../services/JobCardService';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const fmtDate = (d: string): string => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  } catch { return d; }
};

const statusColor = (status: string): string => {
  switch ((status || '').toUpperCase()) {
    case 'OPEN':          return '#8B5CF6';
    case 'COMPLETED':
    case 'QA SUBMITTED':  return '#10B981';
    case 'CLOSED':        return '#10B981';
    default:              return 'rgba(255,255,255,0.55)';
  }
};

const typeColor = (process: string): string =>
  process === 'PACKING' ? '#F59E0B' : '#8B5CF6';

// ─── Theme constants ─────────────────────────────────────────────────────────
const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG        = 'rgba(255,255,255,0.08)';
const GLASS_BORDER    = 'rgba(255,255,255,0.16)';
const ACCENT          = '#8B5CF6';
const TEXT_SECONDARY  = 'rgba(255,255,255,0.65)';

// ─── Component ────────────────────────────────────────────────────────────────

const JobCardList = () => {
  const {colors, sizes} = useTheme();
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  // ── Tabs: All / Production / Packing ──────────────────────────────────────
  const tabs: Array<{label: string; type: '' | 'production' | 'packing'}> = [
    {label: 'All', type: ''},
    {label: 'Production', type: 'production'},
    {label: 'Packing', type: 'packing'},
  ];
  const [activeTab, setActiveTab] = useState<'' | 'production' | 'packing'>('');

  // ── List state ─────────────────────────────────────────────────────────────
  const [loading, setLoading]         = useState(false);
  const [refreshing, setRefreshing]   = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [jobs, setJobs]               = useState<JobCardItem[]>([]);
  const [page, setPage]               = useState(1);
  const [hasMore, setHasMore]         = useState(true);
  const [searchText, setSearchText]   = useState('');
  const momentumEnded                 = React.useRef(false);

  // ── Detail modal ───────────────────────────────────────────────────────────
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<JobCardDetail | null>(null);
  const [showDetail, setShowDetail]         = useState(false);

  // ── Fetch ──────────────────────────────────────────────────────────────────
  const fetchJobs = useCallback(
    async (fetchPage = 1, append = false) => {
      if (!append) setLoading(true);
      try {
        const res: any = await JobCardService.getJobCards(fetchPage, 20, activeTab, searchText);
        const d = res?.data;
        if (d?.success) {
          const items: JobCardItem[] = d.data ?? [];
          setJobs(prev => (append ? [...prev, ...items] : items));
          const total: number = d.total ?? 0;
          const perPage: number = d.per_page ?? 20;
          setHasMore(fetchPage < Math.ceil(total / perPage));
        }
      } catch (_e) {
        // silent
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [searchText, activeTab],
  );

  useFocusEffect(
    useCallback(() => {
      setPage(1);
      setHasMore(true);
      fetchJobs(1, false);
    }, [fetchJobs]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    fetchJobs(1, false);
  };

  const loadMore = () => {
    if (!hasMore || loadingMore || loading) return;
    if (momentumEnded.current) return;
    momentumEnded.current = true;
    const next = page + 1;
    setPage(next);
    setLoadingMore(true);
    fetchJobs(next, true);
  };

  const switchTab = (type: '' | 'production' | 'packing') => {
    setActiveTab(type);
    setPage(1);
    setHasMore(true);
    setJobs([]);
  };

  const applySearch = () => {
    setPage(1);
    setHasMore(true);
    fetchJobs(1, false);
  };

  const clearSearch = () => {
    setSearchText('');
    setPage(1);
    setHasMore(true);
    fetchJobs(1, false);
  };

  // ── Open detail ────────────────────────────────────────────────────────────
  const openDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setShowDetail(true);
    setSelectedDetail(null);
    try {
      const res: any = await JobCardService.getJobCardById(id);
      if (res?.data?.success) {
        setSelectedDetail(res.data.data);
      }
    } catch (_e) {
      // show empty state
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // ── Render card ────────────────────────────────────────────────────────────
  const renderCard = ({item}: {item: JobCardItem}) => (
    <Pressable
      onPress={() => openDetail(item.w_jobs_hdr_id)}
      style={({pressed}) => [{opacity: pressed ? 0.75 : 1}]}>
      <View style={[s.card, {borderLeftColor: statusColor(item.job_status)}]}>

        {/* Row 1: Job No + type badge + status badge */}
        <View style={s.cardRow}>
          <Text size={14} semibold style={{color: '#FFFFFF', flex: 1}} numberOfLines={1}>
            {item.job_no}
          </Text>
          <View style={[s.badge, {backgroundColor: `${typeColor(item.job_process)}20`, marginRight: 4}]}>
            <Text size={9} semibold style={{color: typeColor(item.job_process)}}>
              {item.job_process}
            </Text>
          </View>
          <View style={[s.badge, {backgroundColor: `${statusColor(item.job_status)}20`}]}>
            <Text size={10} semibold style={{color: statusColor(item.job_status)}}>
              {item.job_status}
            </Text>
          </View>
        </View>

        {/* Row 2: Product name */}
        <Text size={12} style={s.cardSub} numberOfLines={2}>
          {item.concatenated_product || item.product_code || '—'}
        </Text>

        {/* Row 3: Plan / Qty / Date — three equal columns */}
        <View style={[s.cardRow, {marginTop: 8}]}>
          <View style={s.cardCol}>
            <Text size={10} style={s.colLabel}>Plan No</Text>
            <Text size={11} semibold style={{color: '#FFFFFF'}} numberOfLines={1}>
              {item.plan_no || '—'}
            </Text>
          </View>
          <View style={[s.cardCol, s.cardColCenter]}>
            <Text size={10} style={s.colLabel}>Qty</Text>
            <Text size={11} semibold style={{color: '#FFFFFF'}}>
              {String(item.job_qty)} {item.uom_code}
            </Text>
          </View>
          <View style={[s.cardCol, {alignItems: 'flex-end'}]}>
            <Text size={10} style={s.colLabel}>Date</Text>
            <Text size={11} semibold style={{color: '#FFFFFF'}}>
              {fmtDate(item.job_date)}
            </Text>
          </View>
        </View>

      </View>
    </Pressable>
  );

  // ── Detail modal ───────────────────────────────────────────────────────────
  const renderDetailModal = () => {
    const job   = selectedDetail?.job;
    const lines = selectedDetail?.lines ?? [];

    return (
      <Modal
        visible={showDetail}
        animationType="slide"
        transparent
        onRequestClose={() => setShowDetail(false)}>
        <KeyboardAvoidingView
          style={{flex: 1}}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.55)'}}>
            <View style={[s.modalSheet, {marginTop: statusBarHeight + 12}]}>

              {/* Modal header */}
              <View style={s.modalHeader}>
                <View style={{flex: 1}}>
                  <Text size={16} semibold style={{color: '#FFFFFF'}}>Job Card Detail</Text>
                  {job?.job_process && (
                    <Text size={11} semibold style={{color: typeColor(job.job_process)}}>
                      {job.job_process} JOB CARD
                    </Text>
                  )}
                </View>
                <Pressable onPress={() => setShowDetail(false)} style={{padding: 4}}>
                  <Ionicons name="close" size={22} color="rgba(255,255,255,0.75)" />
                </Pressable>
              </View>

              {detailLoading ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
                  <Text size={12} style={s.subText}>Loading...</Text>
                </View>
              ) : !job ? (
                <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
                  <Text size={12} style={s.subText}>No detail available.</Text>
                </View>
              ) : (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled
                  contentContainerStyle={{padding: 14, paddingBottom: 14 + bottomBarHeight}}>

                  {/* Job header info */}
                  <View style={[s.section, {marginBottom: 12}]}>
                    <View style={[s.cardRow, {marginBottom: 10}]}>
                      <Text size={15} semibold style={{color: '#FFFFFF', flex: 1}}>{job.job_no}</Text>
                      <View style={[s.badge, {backgroundColor: `${statusColor(job.job_status)}20`}]}>
                        <Text size={11} semibold style={{color: statusColor(job.job_status)}}>
                          {job.job_status}
                        </Text>
                      </View>
                    </View>

                    {[
                      ['Product',         job.concatenated_product || job.product_code],
                      ['Plan No',         job.plan_no],
                      ['WO Reference',    job.wo_reference_no],
                      ['Batch No',        job.batch_no],
                      ['Job Date',        fmtDate(job.job_date)],
                      ['Completion Date', fmtDate(job.job_completion_date)],
                      ['Job Qty',         `${job.job_qty} ${job.uom_code}`],
                      ['Adjusted Qty',    String(job.job_adjusted_qty)],
                      ['Process',         job.job_process],
                      ['Remarks',         job.remarks],
                    ].map(([label, value]) => (
                      <View key={label} style={s.fieldRow}>
                        <Text size={12} style={{color: TEXT_SECONDARY, flex: 1}}>{label}</Text>
                        <Text size={12} semibold style={{flex: 2, color: '#FFFFFF'}} numberOfLines={2}>
                          {value || '—'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Material lines */}
                  <View style={s.section}>
                    <Text size={14} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                      Material Requirements ({lines.length})
                    </Text>
                    {lines.length === 0 ? (
                      <Text size={12} style={s.subText}>No material lines found.</Text>
                    ) : (
                      lines.map((line: JobCardMaterialLine) => (
                        <View
                          key={line.productionplan_line_id}
                          style={[
                            s.matLine,
                            {
                              borderLeftColor:
                                (line.qoh ?? 0) >= (line.qty ?? 0) ? '#10B981' : '#DC2626',
                            },
                          ]}>
                          <View style={[s.cardRow, {marginBottom: 6}]}>
                            <Text size={12} semibold style={{flex: 1, color: '#FFFFFF'}} numberOfLines={1}>
                              {line.concatenated_product || line.product_code}
                            </Text>
                            <Text size={11} style={s.subText}>{line.uom_code}</Text>
                          </View>
                          <View style={s.cardRow}>
                            <Text size={11} style={s.subText}>
                              {'Req: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.qty}</Text>
                            </Text>
                            <Text
                              size={11}
                              style={{
                                color: (line.qoh ?? 0) >= (line.qty ?? 0) ? '#10B981' : '#DC2626',
                              }}>
                              {'QOH: '}
                              <Text size={11} semibold>{line.qoh}</Text>
                            </Text>
                            <Text size={11} style={s.subText}>
                              {'Pending: '}
                              <Text size={11} semibold style={{color: '#FFFFFF'}}>{line.pending_qty}</Text>
                            </Text>
                          </View>
                          {!!line.process_name && (
                            <Text size={11} style={{color: TEXT_SECONDARY, marginTop: 4}}>
                              {'Process: '}{line.process_name}
                            </Text>
                          )}
                        </View>
                      ))
                    )}
                  </View>
                </ScrollView>
              )}
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading && jobs.length === 0) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
          <Text size={13} style={s.subText}>Loading job cards...</Text>
        </View>
      </LinearGradient>
    );
  }

  // ── Main render ─────────────────────────────────────────────────────────────
  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={{flex: 1}}>

      {/* Sticky header */}
      <View style={[s.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={s.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={{color: '#FFFFFF'}}>Job Cards</Text>
          {jobs.length > 0 && (
            <Text size={12} style={s.subText}>
              {jobs.length} job cards
            </Text>
          )}
        </View>
        <Pressable
          onPress={() => navigation.navigate('JobCardCreate')}
          style={s.addBtn}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text size={12} semibold style={{color: '#FFFFFF', marginLeft: 4}}>New</Text>
        </Pressable>
      </View>

      {/* Content */}
      <FlatList
        data={jobs}
        keyExtractor={item => String(item.w_jobs_hdr_id)}
        renderItem={renderCard}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 20}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ACCENT]}
            tintColor="rgba(255,255,255,0.65)"
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        onMomentumScrollBegin={() => { momentumEnded.current = false; }}
        ListHeaderComponent={
          <View>
            {/* Tabs */}
            <View style={s.tabBar}>
              {tabs.map(tab => (
                <Pressable
                  key={tab.type}
                  onPress={() => switchTab(tab.type)}
                  style={[s.tab, activeTab === tab.type && s.tabActive]}>
                  <Text
                    size={12}
                    semibold
                    style={{color: activeTab === tab.type ? '#FFFFFF' : 'rgba(255,255,255,0.65)'}}>
                    {tab.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Search bar */}
            <View style={s.searchBar}>
              <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
              <TextInput
                placeholder="Search job no, product, plan no..."
                value={searchText}
                onChangeText={setSearchText}
                onSubmitEditing={applySearch}
                returnKeyType="search"
                style={s.searchInput}
                placeholderTextColor="rgba(255,255,255,0.4)"
              />
              {searchText.length > 0 && (
                <Pressable onPress={clearSearch}>
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
                </Pressable>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={{alignItems: 'center', marginTop: 40}}>
            <Ionicons name="hammer-outline" size={48} color="rgba(255,255,255,0.35)" />
            <Text size={13} style={s.subText}>No job cards found.</Text>
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{alignItems: 'center', padding: 12}}>
              <ActivityIndicator size="small" color="rgba(255,255,255,0.65)" />
            </View>
          ) : null
        }
      />

      {renderDetailModal()}
    </LinearGradient>
  );
};

const s = StyleSheet.create({
  /* ── Page header ── */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  /* ── Tabs ── */
  tabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    marginTop: 14,
    marginBottom: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 9,
  },
  tabActive: {
    backgroundColor: ACCENT,
  },
  /* ── Search ── */
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#FFFFFF',
  },
  /* ── Card ── */
  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    borderLeftWidth: 4,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardSub: {
    color: TEXT_SECONDARY,
    marginTop: 4,
  },
  cardCol: {
    flex: 1,
  },
  cardColCenter: {
    alignItems: 'center',
  },
  colLabel: {
    color: TEXT_SECONDARY,
    marginBottom: 2,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  subText: {
    color: TEXT_SECONDARY,
    marginTop: 4,
  },
  /* ── Section (modal) ── */
  section: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 16,
    padding: 14,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  matLine: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderLeftWidth: 3,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  /* ── Modal ── */
  modalSheet: {
    backgroundColor: '#1e1b4b',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    flex: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#1e1b4b',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  headerBack: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center', alignItems: 'center',
      marginRight: 10,
  },
});

export default JobCardList;

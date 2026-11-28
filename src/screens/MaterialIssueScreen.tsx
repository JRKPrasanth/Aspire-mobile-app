import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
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
import LegacyMaterialIssueList from './MaterialIssueList';
import MaterialService, {MaterialIssueHistoryItem, MaterialIssueLine, MaterialJobCard} from '../services/MaterialService';
import PermissionService from '../services/permissionService';

const fmtDate = (d?: string | null): string => {
  if (!d) return '-';
  try {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString('en-IN', {day: '2-digit', month: 'short', year: 'numeric'});
  } catch {
    return d;
  }
};

const ViewOnlyMaterialIssueHistory = () => {
  const {sizes} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const initType: 'production' | 'packing' = route.params?.type ?? 'production';
  const lockTab = !!route.params?.lockTab;

  const [activeTab, setActiveTab] = useState<'production' | 'packing'>(initType);
  const [allowedTabs, setAllowedTabs] = useState<Array<'production' | 'packing'>>([initType]);
  const [items, setItems] = useState<MaterialIssueHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [total, setTotal] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [initialized, setInitialized] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailJob, setDetailJob] = useState<MaterialJobCard | null>(null);
  const [detailLines, setDetailLines] = useState<MaterialIssueLine[]>([]);
  const momentumEnded = React.useRef(false);
  const requestSeq = React.useRef(0);

  const fetchHistory = useCallback(async (fetchPage = 1, append = false, tabOverride = activeTab) => {
    const requestId = ++requestSeq.current;
    if (!append) setLoading(true);
    try {
      const res: any = await MaterialService.getMaterialIssueHistory(tabOverride, fetchPage, searchText);
      const d = res?.data;
      if (requestSeq.current !== requestId) {
        return;
      }
      if (d?.success) {
        const nextItems: MaterialIssueHistoryItem[] = d.data ?? [];
        const apiTotal: number = d.total ?? 0;
        setTotal(apiTotal);
        setItems(prev => (append ? [...prev, ...nextItems] : nextItems));
        const loaded = append ? ((fetchPage - 1) * perPage) + nextItems.length : nextItems.length;
        setHasMore(loaded < apiTotal);
        setPage(fetchPage);
      }
    } finally {
      if (requestSeq.current === requestId) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [activeTab, searchText]);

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
      setInitialized(true);
      momentumEnded.current = false;
      fetchHistory(1, false, nextTab);
    };

    loadScreen();
  }, [fetchHistory, initType, lockTab]));

  const onRefresh = () => {
    setRefreshing(true);
    momentumEnded.current = false;
    fetchHistory(1, false);
  };

  const loadMore = () => {
    if (loading || loadingMore || !hasMore || !initialized) return;
    if (momentumEnded.current) return;
    momentumEnded.current = true;
    setLoadingMore(true);
    fetchHistory(page + 1, true);
  };

  const openDetail = async (item: MaterialIssueHistoryItem) => {
    if (!item.w_jobs_hdr_id) return;
    setShowDetail(true);
    setDetailLoading(true);
    setDetailJob(null);
    setDetailLines([]);
    try {
      const res: any = await MaterialService.getMaterialIssueLines(item.w_jobs_hdr_id);
      const d = res?.data;
      if (d?.success) {
        setDetailJob(d.job ?? null);
        setDetailLines(d.lines ?? []);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const renderItem = ({item}: {item: MaterialIssueHistoryItem}) => (
    <Pressable onPress={() => openDetail(item)} style={S.card}>
      <View style={S.cardTopRow}>
        <View style={S.jobBadge}>
          <Ionicons name="document-text-outline" size={11} color="#C4B5FD" style={{marginRight: 4}} />
          <Text size={12} semibold style={{color: '#C4B5FD'}}>{item.job_no || '-'}</Text>
        </View>
        <View style={S.dateBadge}>
          <Text size={10} semibold style={{color: '#A5F3FC'}}>{fmtDate(item.mtl_issue_date)}</Text>
        </View>
      </View>

      <Text semibold size={14} style={{color: '#FFFFFF', marginTop: 6, lineHeight: 20}} numberOfLines={2}>
        {item.concatenated_product}
      </Text>

      <View style={S.metaRow}>
        <Text size={11} style={S.metaLabel}>Plan No</Text>
        <Text size={11} semibold style={S.metaValue}>{item.plan_no || '-'}</Text>
      </View>
      <View style={S.metaRow}>
        <Text size={11} style={S.metaLabel}>Product</Text>
        <Text size={11} semibold style={S.metaValue}>{item.product_code || '-'}</Text>
      </View>
      <View style={S.metaRow}>
        <Text size={11} style={S.metaLabel}>Batch</Text>
        <Text size={11} semibold style={S.metaValue}>{item.batchnumber || item.job_batch_no || '-'}</Text>
      </View>

      <View style={S.statsRow}>
        <View style={S.statChip}>
          <Text size={10} style={S.statLabel}>Adj Qty</Text>
          <Text size={12} semibold style={S.statValue}>{String(item.job_adjusted_qty ?? '-')}</Text>
        </View>
        <View style={S.statChip}>
          <Text size={10} style={S.statLabel}>Status</Text>
          <Text size={12} semibold style={S.statValue}>{String(item.job_status ?? '-')}</Text>
        </View>
        <View style={S.statChip}>
          <Text size={10} style={S.statLabel}>Created By</Text>
          <Text size={12} semibold style={S.statValue}>{String(item.created_by_name ?? '-')}</Text>
        </View>
      </View>
    </Pressable>
  );

  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1}}>
      <Block
        flex={0}
        row
        align="center"
        paddingHorizontal={sizes.padding}
        style={[S.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
        <Pressable onPress={() => navigation.goBack()} style={S.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={S.headerIcon}>
          <Ionicons name="eye-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>Material Issue</Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>View only issued material history</Text>
        </Block>
      </Block>

      <View style={S.tabRow}>
        {allowedTabs.map(t => (
          <Pressable
            key={t}
            onPress={() => {
              requestSeq.current += 1;
              setActiveTab(t);
              setPage(1);
              setHasMore(true);
              setTotal(0);
              momentumEnded.current = false;
              fetchHistory(1, false, t);
            }}
            style={[S.tab, activeTab === t && S.tabActive]}>
            <Text
              size={13}
              semibold={activeTab === t}
              style={{color: activeTab === t ? '#FFFFFF' : 'rgba(255,255,255,0.5)'}}>
              {t === 'production' ? 'Production' : 'Packing'}
            </Text>
          </Pressable>
        ))}
      </View>

      {!loading && total > 0 && (
        <View style={S.totalBar}>
          <Ionicons name="layers-outline" size={13} color="rgba(255,255,255,0.55)" />
          <Text size={12} style={{color: 'rgba(255,255,255,0.7)', marginLeft: 6}}>
            {total} issued entr{total === 1 ? 'y' : 'ies'}
          </Text>
        </View>
      )}

      <View style={[S.searchRow, {marginHorizontal: sizes.padding}]}>
        <Ionicons name="search" size={16} color="rgba(255,255,255,0.5)" style={{marginRight: 8}} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={() => fetchHistory(1, false)}
          returnKeyType="search"
          placeholder="Search job / product / batch..."
          placeholderTextColor="rgba(255,255,255,0.4)"
          style={S.searchInput}
        />
        {searchText.length > 0 && (
          <Pressable onPress={() => { setSearchText(''); fetchHistory(1, false, activeTab); }}>
            <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
          </Pressable>
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item, index) =>
          [
            item.w_jobs_hdr_id ?? 'job',
            item.w_materialissue_hdr_id ?? 'hdr',
            item.plan_no ?? 'plan',
            index,
          ].join('-')
        }
        renderItem={renderItem}
        onEndReachedThreshold={0.4}
        onMomentumScrollBegin={() => { momentumEnded.current = false; }}
        onEndReached={loadMore}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#8B5CF6']}
            tintColor="rgba(255,255,255,0.65)"
          />
        }
        ListEmptyComponent={
          <View style={S.empty}>
            {loading ? (
              <>
                <ActivityIndicator size="large" color="rgba(255,255,255,0.6)" />
                <Text style={{color: 'rgba(255,255,255,0.45)', marginTop: 12}}>Loading...</Text>
              </>
            ) : (
              <>
                <Ionicons name="eye-outline" size={48} color="rgba(255,255,255,0.2)" />
                <Text style={{color: 'rgba(255,255,255,0.4)', marginTop: 12}}>No issued entries found</Text>
              </>
            )}
          </View>
        }
        ListFooterComponent={
          loadingMore ? (
            <View style={{alignItems: 'center', paddingVertical: 12}}>
              <ActivityIndicator size="small" color="rgba(255,255,255,0.65)" />
            </View>
          ) : null
        }
        contentContainerStyle={{
          paddingHorizontal: sizes.padding,
          paddingTop: 12,
          paddingBottom: bottomBarHeight + 24,
          flexGrow: 1,
        }}
      />

      <Modal
        visible={showDetail}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDetail(false)}>
        <View style={S.modalBackdrop}>
          <View style={[S.modalSheet, {paddingBottom: bottomBarHeight + 18}]}>
            <View style={S.modalHeader}>
              <View>
                <Text size={16} semibold style={{color: '#FFFFFF'}}>Material Details</Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>
                  Read-only issue details
                </Text>
              </View>
              <Pressable onPress={() => setShowDetail(false)} style={S.modalCloseBtn}>
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            {detailLoading ? (
              <View style={S.modalEmpty}>
                <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
              </View>
            ) : (
              <ScrollView contentContainerStyle={{padding: 16}} showsVerticalScrollIndicator={false}>
                <View style={S.detailCard}>
                  <Text size={15} semibold style={{color: '#FFFFFF'}}>
                    {detailJob?.concatenated_product || detailJob?.job_no || '-'}
                  </Text>
                  <View style={S.metaRow}>
                    <Text size={11} style={S.metaLabel}>Job No</Text>
                    <Text size={11} semibold style={S.metaValue}>{detailJob?.job_no || '-'}</Text>
                  </View>
                  <View style={S.metaRow}>
                    <Text size={11} style={S.metaLabel}>Plan No</Text>
                    <Text size={11} semibold style={S.metaValue}>{detailJob?.plan_no || '-'}</Text>
                  </View>
                  <View style={S.metaRow}>
                    <Text size={11} style={S.metaLabel}>Batch No</Text>
                    <Text size={11} semibold style={S.metaValue}>{detailJob?.batch_no || '-'}</Text>
                  </View>
                  <View style={S.metaRow}>
                    <Text size={11} style={S.metaLabel}>Status</Text>
                    <Text size={11} semibold style={S.metaValue}>{detailJob?.job_status || '-'}</Text>
                  </View>
                </View>

                <Text size={13} semibold style={{color: '#FFFFFF', marginBottom: 10}}>
                  Material Lines ({detailLines.length})
                </Text>

                {detailLines.length === 0 ? (
                  <View style={S.detailCard}>
                    <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}}>No material lines found.</Text>
                  </View>
                ) : (
                  detailLines.map((line, index) => (
                    <View key={`${line.product_id}-${index}`} style={S.lineCard}>
                      <Text size={13} semibold style={{color: '#FFFFFF'}}>
                        {line.concatenated_product || line.product_code}
                      </Text>
                      <View style={S.metaRow}>
                        <Text size={11} style={S.metaLabel}>Product</Text>
                        <Text size={11} semibold style={S.metaValue}>{line.product_code || '-'}</Text>
                      </View>
                      <View style={S.metaRow}>
                        <Text size={11} style={S.metaLabel}>Required Qty</Text>
                        <Text size={11} semibold style={S.metaValue}>{String(line.issue_qty ?? line.qty ?? '-')}</Text>
                      </View>
                      <View style={S.metaRow}>
                        <Text size={11} style={S.metaLabel}>Issued Qty</Text>
                        <Text size={11} semibold style={S.metaValue}>{String(line.mtl_issue_qty ?? line.issueqty ?? '-')}</Text>
                      </View>
                      <View style={S.metaRow}>
                        <Text size={11} style={S.metaLabel}>Balance Qty</Text>
                        <Text size={11} semibold style={S.metaValue}>{String(line.balance_qty ?? '-')}</Text>
                      </View>
                      <View style={S.metaRow}>
                        <Text size={11} style={S.metaLabel}>Batch</Text>
                        <Text size={11} semibold style={S.metaValue}>{line.batchnumber || line.batch_number || '-'}</Text>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
};

const MaterialIssueScreen = () => {
  const [mode, setMode] = useState<'loading' | 'legacy' | 'view'>('loading');

  useFocusEffect(useCallback(() => {
    const resolveMode = async () => {
      await PermissionService.loadEmployeeAccess();
      const groupId = PermissionService.getGroupType();
      setMode(groupId === 10 ? 'view' : 'legacy');
    };

    resolveMode();
  }, []));

  if (mode === 'loading') {
    return (
      <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
        <ActivityIndicator size="large" color="rgba(255,255,255,0.7)" />
      </LinearGradient>
    );
  }

  if (mode === 'view') {
    return <ViewOnlyMaterialIssueHistory />;
  }

  return <LegacyMaterialIssueList />;
};

const S = StyleSheet.create({
  header: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.12)',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0EA5E9',
    marginLeft: 10,
  },
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: '#8B5CF6',
  },
  totalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    color: '#FFFFFF',
    fontSize: 14,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 260,
  },
  card: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 14,
    marginBottom: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  jobBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(196,181,253,0.12)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dateBadge: {
    backgroundColor: 'rgba(14,165,233,0.15)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  metaLabel: {
    color: 'rgba(255,255,255,0.5)',
  },
  metaValue: {
    color: '#FFFFFF',
    flexShrink: 1,
    textAlign: 'right',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  statChip: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  statLabel: {
    color: 'rgba(255,255,255,0.45)',
  },
  statValue: {
    color: '#F8FAFC',
    marginTop: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#1e1b4b',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    minHeight: '65%',
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  modalEmpty: {
    flex: 1,
    minHeight: 220,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    padding: 14,
    marginBottom: 14,
  },
  lineCard: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 14,
    marginBottom: 10,
  },
});

export default MaterialIssueScreen;

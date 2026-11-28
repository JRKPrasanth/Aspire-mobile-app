import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import useSchemes from '../hooks/useSchemes';
import {SchemeListItem, SchemeViewType} from '../services/SchemesService';

const SCREEN_GRADIENT = ['#4a1d96', '#1e3a8a', '#312e81'] as const;
const GLASS_BG = 'rgba(255,255,255,0.08)';
const GLASS_BORDER = 'rgba(255,255,255,0.16)';
const TEXT_SECONDARY = 'rgba(255,255,255,0.65)';
const ACCENT = '#8B5CF6';

const VIEW_OPTIONS: Array<{key: SchemeViewType; label: string}> = [
  {key: 'schemes', label: 'My Schemes'},
  {key: 'schemesapproval', label: 'L1 Approval'},
  {key: 'schemeslevel2approval', label: 'L2 Approval'},
];

const formatDateRange = (from?: string, to?: string) => {
  if (!from && !to) {
    return '-';
  }

  return `${from || '-'} to ${to || '-'}`;
};

const getStatusColor = (status?: string) => {
  const normalized = String(status || '').toUpperCase();

  if (normalized.includes('APPROV')) {
    return '#10B981';
  }

  if (normalized.includes('REJECT')) {
    return '#EF4444';
  }

  if (normalized.includes('DRAFT') || normalized.includes('PENDING') || normalized.includes('INITIATED')) {
    return '#F59E0B';
  }

  return '#60A5FA';
};

const SchemesList = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {schemes, loading, error, loadSchemes} = useSchemes();
  const initialViewType = (route.params?.initialViewType || 'schemes') as SchemeViewType;
  const hideViewOptions = route.params?.hideViewOptions === true;
  const screenTitle = route.params?.screenTitle || 'Schemes';
  const [viewType, setViewType] = useState<SchemeViewType>(initialViewType);
  const [searchText, setSearchText] = useState('');

  const isApprovalView = viewType === 'schemesapproval' || viewType === 'schemeslevel2approval';
  const isL1ApprovalView = viewType === 'schemesapproval';

  useEffect(() => {
    setViewType(initialViewType);
  }, [initialViewType]);

  const loadData = useCallback(async () => {
    await loadSchemes({
      view_type: viewType,
      search: searchText.trim() || undefined,
    });
  }, [loadSchemes, searchText, viewType]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const filteredCountLabel = useMemo(() => `${schemes.length} scheme(s)`, [schemes.length]);

  const handleCardPress = (schemeId: number) => {
    navigation.navigate('SchemeDetail', {
      schemeId,
      sourceViewType: viewType,
    });
  };

  const renderViewType = ({key, label}: {key: SchemeViewType; label: string}) => {
    const active = viewType === key;

    return (
      <Pressable key={key} onPress={() => setViewType(key)} style={[styles.filterChip, active && styles.filterChipActive]}>
        <Text size={11} semibold style={[styles.filterChipText, active && styles.filterChipTextActive]}>
          {label}
        </Text>
      </Pressable>
    );
  };

  const renderStatusChip = (item: SchemeListItem) => {
    if (viewType === 'schemes') {
      return null;
    }

    const statusValue = isL1ApprovalView ? item.savestatus : item.approvestatus;
    const chipColor = getStatusColor(statusValue);

    return (
      <View style={[styles.statusChip, {backgroundColor: `${chipColor}22`, borderColor: `${chipColor}55`}]}>
        <Text size={10} semibold style={{color: chipColor}}>
          {statusValue || '-'}
        </Text>
      </View>
    );
  };

  const renderScheme = ({item}: {item: SchemeListItem}) => {
    return (
      <View style={styles.card}>
        <Pressable onPress={() => handleCardPress(item.schemes_hdr_id)}>
          <View style={styles.cardTopRow}>
            <View style={{flex: 1}}>
              <Text size={15} semibold style={styles.cardTitle}>
                {item.schemes_name}
              </Text>
              <Text size={11} style={styles.cardSubtitle}>
                {item.scheme_type?.replace('_', ' ')} • {item.created_by_name || '-'}
              </Text>
            </View>
            <View style={styles.idBadge}>
              <Text size={10} semibold style={styles.idBadgeText}>
                #{item.schemes_hdr_id}
              </Text>
            </View>
          </View>

          <View style={styles.metaBlock}>
            <View style={styles.metaRow}>
              <Text size={11} style={styles.metaLabel}>
                Zone
              </Text>
              <Text size={12} semibold style={styles.metaValue}>
                : {item.zone_name || '-'}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Text size={11} style={styles.metaLabel}>
                Active
              </Text>
              <Text size={12} semibold style={styles.metaValue}>
                : {item.active || '-'}
              </Text>
            </View>
          </View>

          <View style={styles.dateRow}>
            <Ionicons name="calendar-outline" size={14} color="rgba(255,255,255,0.55)" />
            <Text size={11} style={styles.cardSubtitle}>
              {formatDateRange(item.start_date, item.end_date)}
            </Text>
          </View>

          {renderStatusChip(item)}
        </Pressable>

        {isApprovalView && (
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => handleCardPress(item.schemes_hdr_id)}
              style={[styles.actionBtn, styles.approveBtn]}>
              <Ionicons name="checkmark-circle-outline" size={15} color="#FFFFFF" />
              <Text size={12} semibold style={styles.actionText}>
                Approve
              </Text>
            </Pressable>

            <Pressable
              onPress={() => handleCardPress(item.schemes_hdr_id)}
              style={[styles.actionBtn, styles.rejectBtn]}>
              <Ionicons name="eye-outline" size={15} color="#FFFFFF" />
              <Text size={12} semibold style={styles.actionText}>
                Reject
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  if (loading && schemes.length === 0) {
    return (
      <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="rgba(255,255,255,0.72)" />
          <Text size={13} style={styles.helperText}>
            Loading schemes...
          </Text>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={SCREEN_GRADIENT} style={styles.gradient}>
      <View style={[styles.header, {paddingTop: statusBarHeight + 10}]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <View style={{flex: 1}}>
          <Text size={20} semibold style={styles.headerTitle}>
            {screenTitle}
          </Text>
          <Text size={12} style={styles.headerSubtitle}>
            {filteredCountLabel}
          </Text>
        </View>
        {!isApprovalView && (
          <Pressable onPress={() => navigation.navigate('SchemeCreate')} style={styles.newBtn}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text size={11} semibold style={styles.actionText}>
              New
            </Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={schemes}
        keyExtractor={item => String(item.schemes_hdr_id)}
        renderItem={renderScheme}
        contentContainerStyle={{paddingHorizontal: 14, paddingBottom: 20 + bottomBarHeight}}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void loadData()}
            colors={[ACCENT]}
            tintColor="rgba(255,255,255,0.65)"
          />
        }
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            {!hideViewOptions && (
              <View style={styles.filterWrap}>
                {VIEW_OPTIONS.map(renderViewType)}
              </View>
            )}

            <View style={styles.searchBar}>
              <Ionicons name="search" size={18} color="rgba(255,255,255,0.5)" />
              <TextInput
                value={searchText}
                onChangeText={setSearchText}
                onSubmitEditing={() => void loadData()}
                placeholder="Search scheme name or zone"
                placeholderTextColor="rgba(255,255,255,0.4)"
                style={styles.searchInput}
              />
              {searchText.length > 0 && (
                <Pressable
                  onPress={() => {
                    setSearchText('');
                    void loadSchemes({view_type: viewType});
                  }}>
                  <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.5)" />
                </Pressable>
              )}
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="file-tray-outline" size={34} color="rgba(255,255,255,0.45)" />
            <Text size={13} style={[styles.helperText, {marginTop: 10}]}>
              {error || 'No schemes found'}
            </Text>
          </View>
        }
      />
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: {
    color: TEXT_SECONDARY,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: GLASS_BG,
    borderBottomWidth: 1,
    borderBottomColor: GLASS_BORDER,
  },
  headerBack: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerTitle: {
    color: '#FFFFFF',
  },
  headerSubtitle: {
    color: TEXT_SECONDARY,
    marginTop: 2,
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginLeft: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 16,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    paddingVertical: 12,
    marginLeft: 8,
  },
  filterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 14,
    marginBottom: 12,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    marginRight: 8,
    marginBottom: 8,
  },
  filterChipActive: {
    backgroundColor: 'rgba(139,92,246,0.28)',
    borderColor: 'rgba(139,92,246,0.55)',
  },
  filterChipText: {
    color: 'rgba(255,255,255,0.72)',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  card: {
    backgroundColor: GLASS_BG,
    borderWidth: 1,
    borderColor: GLASS_BORDER,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: '#FFFFFF',
  },
  cardSubtitle: {
    color: TEXT_SECONDARY,
    marginTop: 4,
  },
  idBadge: {
    backgroundColor: 'rgba(96,165,250,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.35)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginLeft: 10,
  },
  idBadgeText: {
    color: '#93C5FD',
  },
  metaBlock: {
    marginTop: 14,
    paddingHorizontal: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  metaLabel: {
    width: 48,
    color: TEXT_SECONDARY,
  },
  metaValue: {
    color: '#FFFFFF',
    flex: 1,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  statusChip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 12,
  },
  actionRow: {
    flexDirection: 'row',
    marginTop: 14,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginRight: 10,
    minWidth: 120,
  },
  approveBtn: {
    backgroundColor: '#10B981',
  },
  rejectBtn: {
    backgroundColor: '#EF4444',
  },
  actionText: {
    color: '#FFFFFF',
    marginLeft: 6,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
});

export default SchemesList;

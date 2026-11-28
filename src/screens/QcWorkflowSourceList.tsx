import React, {useCallback, useMemo, useState} from 'react';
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

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import QcWorkflowService, {QcWorkflowKey} from '../services/QcWorkflowService';

type RouteParams = {
  workflow: QcWorkflowKey;
  title: string;
  subtitle: string;
  sourceParams?: Record<string, any>;
  actionMode?: 'create' | 'approval';
  headerTitle?: string;
};

const QcWorkflowSourceList = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const {
    workflow,
    title,
    subtitle,
    sourceParams = {},
    actionMode = 'create',
    headerTitle,
  } = (route.params || {}) as RouteParams;

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const accentColor = workflow === 'purchaseQc' ? '#0EA5E9' : '#14B8A6';

  const fetchRows = async (keyword: string = search) => {
    setLoading(true);
    try {
      const response = await QcWorkflowService.listSources(
        workflow,
        {
          ...sourceParams,
          ...(keyword.trim() ? {search: keyword.trim()} : {}),
        }
      );
      const items = response.data?.data || response.data || [];
      setRows(Array.isArray(items) ? items : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchRows();
    }, [workflow, JSON.stringify(sourceParams)])
  );

  const onSelect = (item: any) => {
    if (workflow === 'purchaseQc') {
      (navigation as any).navigate('PurchaseQcAction', {
        mode: 'create',
        source: {
          grnId: item.grn_id,
          productId: item.product_id,
          poId: item.po_hdr_id,
        },
      });
      return;
    }

    if (actionMode === 'approval') {
      (navigation as any).navigate('ProductionQcAction', {
        mode: 'approval',
        recordId: item.quality_spec_trx_hdr_id ?? item.qa_submitstage_trx_hdr_id,
      });
      return;
    }

    (navigation as any).navigate('ProductionQcAction', {
      mode: 'create',
      source: {
        qaSubmitId: item.qa_submitstage_trx_hdr_id,
      },
    });
  };

  const renderItem = ({item}: {item: any}) => {
    const titleText =
      workflow === 'purchaseQc'
        ? item.grn_number || `GRN ${item.grn_id ?? ''}`
        : item.reference_no || `QA ${item.qa_submitstage_trx_hdr_id ?? ''}`;
    const subtitleText =
      item.concatenated_product || item.product_name || item.product_code || '';
    const meta = workflow === 'purchaseQc'
      ? [item.po_number ? `PO: ${item.po_number}` : '', item.qc_type ? `Type: ${item.qc_type}` : ''].filter(Boolean)
      : [
          item.qa_status ? `QA Status: ${item.qa_status}` : '',
          item.job_no ? `Job: ${item.job_no}` : '',
          item.batch_no ? `Batch: ${item.batch_no}` : '',
        ].filter(Boolean);

    return (
      <Pressable onPress={() => onSelect(item)} style={styles.cardWrap}>
        <LinearGradient colors={['rgba(255,255,255,0.12)', 'rgba(255,255,255,0.05)']} style={styles.card}>
          <View style={[styles.badge, {backgroundColor: accentColor}]}>
            <Ionicons name={actionMode === 'approval' ? 'checkmark-done-outline' : 'add-circle-outline'} size={18} color="#FFFFFF" />
          </View>
          <Text semibold style={styles.cardTitle}>{titleText}</Text>
          <Text size={12} style={styles.cardSubtitle}>{subtitleText}</Text>
          {meta.map((entry) => (
            <Text key={entry} size={11} style={styles.metaText}>{entry}</Text>
          ))}
        </LinearGradient>
      </Pressable>
    );
  };

  const screenTitle = useMemo(() => {
    if (headerTitle) {
      return headerTitle;
    }

    return actionMode === 'approval' ? title : `Create ${title}`;
  }, [actionMode, headerTitle, title]);

  return (
    <LinearGradient colors={['#10243E', '#0F172A', '#111827']} style={styles.gradient}>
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
          <View style={[styles.headerIcon, {backgroundColor: accentColor}]}>
            <Ionicons name="list-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>{screenTitle}</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>{subtitle}</Text>
          </Block>
        </Block>

        <View style={[styles.searchWrap, {marginHorizontal: sizes.padding, marginTop: sizes.sm}]}>
          <Ionicons name="search-outline" size={18} color="#94A3B8" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={() => fetchRows(search)}
            placeholder="Search source records"
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
          />
        </View>

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={accentColor} />
          </View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(item, index) =>
              String(
                item.grn_line_id ??
                item.grn_id ??
                item.qa_submitstage_trx_hdr_id ??
                item.id ??
                index
              )
            }
            renderItem={renderItem}
            contentContainerStyle={{
              paddingHorizontal: sizes.padding,
              paddingTop: sizes.sm,
              paddingBottom: sizes.l + bottomBarHeight,
            }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => {
                setRefreshing(true);
                fetchRows();
              }} tintColor="#FFFFFF" />
            }
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text size={13} style={{color: 'rgba(255,255,255,0.7)'}}>
                  No source records found
                </Text>
              </View>
            }
          />
        )}
      </View>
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
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    paddingVertical: 0,
    marginHorizontal: 10,
  },
  cardWrap: {
    marginBottom: 12,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 14,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    color: '#FFFFFF',
  },
  cardSubtitle: {
    color: 'rgba(255,255,255,0.75)',
    marginTop: 4,
    marginBottom: 8,
  },
  metaText: {
    color: '#CBD5E1',
    marginTop: 2,
  },
  loaderWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
});

export default QcWorkflowSourceList;

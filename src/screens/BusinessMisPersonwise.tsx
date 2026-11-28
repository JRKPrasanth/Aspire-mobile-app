import React, {useMemo} from 'react';
import {
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation} from '@react-navigation/native';

import Text from '../components/Text';
import MisFilterCard from '../components/mis/MisFilterCard';
import {useAppInsets} from '../hooks/useAppInsets';
import useTheme from '../hooks/useTheme';
import {useBusinessMisPersonwise} from '../hooks/useBusinessMisPersonwise';
import {BusinessMisPersonwisePivotRow} from '../services/salesMisService';

const buildMonthOptions = (minDateSelect: string, maxDateSelect: string) => {
  if (!minDateSelect || !maxDateSelect) {
    return [];
  }

  const options: Array<{label: string; value: string}> = [];
  const [minYear, minMonth] = minDateSelect.split('-').map(Number);
  const [maxYear, maxMonth] = maxDateSelect.split('-').map(Number);
  const cursor = new Date(minYear, minMonth - 1, 1);
  const end = new Date(maxYear, maxMonth - 1, 1);

  while (cursor <= end) {
    const year = cursor.getFullYear();
    const month = String(cursor.getMonth() + 1).padStart(2, '0');
    const value = `${year}-${month}`;
    const label = cursor.toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
    options.push({label, value});
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return options.reverse();
};

const PIVOT_DIVISION_WIDTH = 130;
const PIVOT_PRODUCT_WIDTH = 220;
const PIVOT_VALUE_WIDTH = 110;
const pivotHeaderColor = '#FFF4D6';

const renderPivotValue = (row: BusinessMisPersonwisePivotRow, state: string) =>
  (row.values?.[state] || 0).toLocaleString('en-IN');

const BusinessMisPersonwise: React.FC = () => {
  const {colors} = useTheme();
  const navigation = useNavigation();
  const {statusBarHeight} = useAppInsets();
  const {
    metadata,
    summary,
    pivotColumns,
    pivotRows,
    pivotTotals,
    pagination,
    page,
    zonesSelected,
    regionsSelected,
    dateSelect,
    search,
    sortBy,
    sortOrder,
    zones,
    availableRegions,
    minDateSelect,
    maxDateSelect,
    loading,
    error,
    setZonesSelected,
    setRegionsSelected,
    setDateSelect,
    setSearch,
    setSortBy,
    setSortOrder,
    fetchData,
    resetFilters,
  } = useBusinessMisPersonwise();

  const monthOptions = useMemo(() => buildMonthOptions(minDateSelect, maxDateSelect), [minDateSelect, maxDateSelect]);

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={[styles.topHeader, {backgroundColor: colors.card, borderBottomColor: colors.light, paddingTop: statusBarHeight + 14}]}>
        <TouchableOpacity style={[styles.backButton, {backgroundColor: colors.background, borderColor: colors.light}]} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={String(colors.text)} />
        </TouchableOpacity>
        <View style={[styles.topHeaderIcon, {backgroundColor: colors.background}]}>
          <Ionicons name="flask-outline" size={18} color={String(colors.primary)} />
        </View>
        <View style={styles.topHeaderText}>
          <Text h5 bold style={{color: colors.text}}>Business MIS</Text>
          <Text p style={{color: colors.gray}}>Product wise productivity</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => fetchData()} />}>
        <View style={styles.headerMetaWrap}>
          {metadata && (
            <View style={styles.headerInfo}>
              <Text size={12} numberOfLines={1} style={[styles.headerMetaLeft, {color: colors.gray}]}>Data Upto: {metadata.data_upto}</Text>
              <Text size={12} numberOfLines={1} style={[styles.headerMetaRight, {color: colors.gray}]}>Last Updated: {metadata.last_updated_at}</Text>
            </View>
          )}
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Text p style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.section}>
          <MisFilterCard
            zonesSelected={zonesSelected}
            regionsSelected={regionsSelected}
            dateSelect={dateSelect}
            onZonesChange={setZonesSelected}
            onRegionsChange={setRegionsSelected}
            onDateChange={setDateSelect}
            onApply={() => fetchData()}
            zones={zones.map(value => ({label: value, value}))}
            regions={availableRegions.map(value => ({label: value, value}))}
            months={monthOptions}
            loading={loading}
          />
        </View>

        {summary && (
          <View style={styles.section}>
            <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>Summary</Text>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Sales Units</Text>
                <Text size={14} bold style={{color: colors.text}}>{(summary.total_sales_units || 0).toLocaleString('en-IN')}</Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Manpower</Text>
                <Text size={14} bold style={{color: colors.text}}>{(summary.total_manpower || 0).toLocaleString('en-IN')}</Text>
              </View>
            </View>
            <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <Text size={11} style={{color: colors.gray}}>Avg Productivity / Person</Text>
              <Text size={14} bold style={{color: colors.text}}>{(summary.avg_productivity_units_per_person || 0).toLocaleString('en-IN')}</Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>Productivity Data</Text>
          <View style={[styles.searchContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search division, state, product"
              placeholderTextColor={String(colors.gray)}
              style={[styles.searchInput, {color: colors.text}]}
            />
            <TouchableOpacity style={[styles.searchButton, {backgroundColor: colors.primary}]} onPress={() => fetchData(1, {search})}>
              <Text size={11} white bold>Search</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.sortButtonsRow, {borderColor: colors.light, backgroundColor: colors.card}]}>
            {[
              {key: 'zone', label: 'Zone'},
              {key: 'division', label: 'Division'},
              {key: 'product_name', label: 'Product'},
              {key: 'sales_units', label: 'Sales'},
              {key: 'productivity_units_per_person', label: 'Prod/Person'},
            ].map(option => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.sortButton,
                  {borderColor: colors.light, backgroundColor: sortBy === option.key ? colors.primary : colors.background},
                ]}
                onPress={() => {
                  const nextOrder = sortBy === option.key && sortOrder === 'desc' ? 'asc' : 'desc';
                  setSortBy(option.key as typeof sortBy);
                  setSortOrder(nextOrder);
                  fetchData(1, {sortBy: option.key as typeof sortBy, sortOrder: nextOrder, search});
                }}>
                <Text size={11} bold style={{color: sortBy === option.key ? '#FFFFFF' : colors.text}}>{option.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.tableContent}>
            <View style={[styles.tableWrap, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <View style={[styles.tableRow, styles.tableHeaderRow, {borderBottomColor: colors.light}]}>
                <View style={[styles.tableCell, styles.headerCell, {width: PIVOT_DIVISION_WIDTH, borderRightColor: colors.light, backgroundColor: pivotHeaderColor}]}>
                  <Text size={11} bold numberOfLines={1} style={{color: '#92400E'}}>Division</Text>
                </View>
                <View style={[styles.tableCell, styles.headerCell, {width: PIVOT_PRODUCT_WIDTH, borderRightColor: colors.light, backgroundColor: pivotHeaderColor}]}>
                  <Text size={11} bold numberOfLines={1} style={{color: '#92400E'}}>Product Name</Text>
                </View>
                {pivotColumns.map(state => (
                  <View
                    key={state}
                    style={[
                      styles.tableCell,
                      styles.headerCell,
                      {
                        width: PIVOT_VALUE_WIDTH,
                        borderRightColor: colors.light,
                        backgroundColor: pivotHeaderColor,
                      },
                    ]}>
                    <Text size={11} bold numberOfLines={1} style={{color: '#92400E'}}>
                      {state}
                    </Text>
                  </View>
                ))}
              </View>

              {pivotRows.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text p style={{color: colors.gray}}>No personwise data found for the selected filters.</Text>
                </View>
              ) : (
                pivotRows.map((row, index) => (
                  <View
                    key={`${row.division}-${row.product_name}-${index}`}
                    style={[
                      styles.tableRow,
                      {borderBottomColor: colors.light, backgroundColor: index % 2 === 0 ? colors.card : colors.background},
                    ]}>
                    <View style={[styles.tableCell, {width: PIVOT_DIVISION_WIDTH, borderRightColor: colors.light}]}>
                      <Text size={11} numberOfLines={1} style={{color: colors.text}}>
                        {row.division || '-'}
                      </Text>
                    </View>
                    <View style={[styles.tableCell, {width: PIVOT_PRODUCT_WIDTH, borderRightColor: colors.light}]}>
                      <Text size={11} numberOfLines={1} style={{color: colors.text}}>
                        {row.product_name || '-'}
                      </Text>
                    </View>
                    {pivotColumns.map(state => (
                      <View key={`${row.division}-${row.product_name}-${state}`} style={[styles.tableCell, {width: PIVOT_VALUE_WIDTH, borderRightColor: colors.light}]}>
                        <Text size={11} numberOfLines={1} style={{color: colors.text}}>
                          {renderPivotValue(row, state)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              )}

              {pivotRows.length > 0 && (
                <View style={[styles.tableRow, styles.totalRow, {borderBottomColor: colors.light}]}>
                  <View style={[styles.tableCell, {width: PIVOT_DIVISION_WIDTH, borderRightColor: colors.light}]}>
                    <Text size={11} bold numberOfLines={1} style={{color: colors.text}}>Total</Text>
                  </View>
                  <View style={[styles.tableCell, {width: PIVOT_PRODUCT_WIDTH, borderRightColor: colors.light}]}>
                    <Text size={11} bold numberOfLines={1} style={{color: colors.text}}> </Text>
                  </View>
                  {pivotColumns.map(state => (
                    <View key={`total-${state}`} style={[styles.tableCell, {width: PIVOT_VALUE_WIDTH, borderRightColor: colors.light}]}>
                      <Text size={11} bold numberOfLines={1} style={{color: colors.text}}>
                        {(pivotTotals[state] || 0).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </ScrollView>
        </View>

        <View style={styles.section}>
          {pagination && (
            <View style={[styles.paginationContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <TouchableOpacity style={[styles.paginationButton, {backgroundColor: page <= 1 ? colors.light : colors.primary}]} disabled={page <= 1 || loading} onPress={() => fetchData(page - 1)}>
                <Text white bold>Previous</Text>
              </TouchableOpacity>
              <Text p bold style={{color: colors.text}}>Page {page} / {pagination.last_page}</Text>
              <TouchableOpacity style={[styles.paginationButton, {backgroundColor: pagination.has_more ? colors.primary : colors.light}]} disabled={!pagination.has_more || loading} onPress={() => fetchData(page + 1)}>
                <Text white bold>Next</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <TouchableOpacity style={[styles.resetButton, {backgroundColor: colors.primary}]} onPress={resetFilters} disabled={loading}>
            <Text white bold>Reset Filters</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1},
  contentContainer: {paddingBottom: 28},
  topHeader: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 14, borderBottomWidth: 1},
  backButton: {width: 36, height: 36, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 10},
  topHeaderIcon: {width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginRight: 10},
  topHeaderText: {flex: 1},
  headerMetaWrap: {marginHorizontal: 16, marginTop: 12, marginBottom: 12},
  headerInfo: {marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  headerMetaLeft: {flex: 1, fontWeight: '400'},
  headerMetaRight: {flex: 1, textAlign: 'right', fontWeight: '400', marginLeft: 12},
  section: {marginBottom: 16, marginHorizontal: 16},
  sectionTitle: {marginBottom: 12},
  errorContainer: {backgroundColor: '#7F1D1D', borderColor: '#FCA5A5', borderWidth: 1, marginHorizontal: 16, marginBottom: 16, padding: 12, borderRadius: 14},
  errorText: {color: '#FEE2E2'},
  summaryRow: {flexDirection: 'row', gap: 10, marginBottom: 10},
  summaryMiniCard: {flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10},
  searchContainer: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 6, gap: 6, marginBottom: 8},
  searchInput: {flex: 1, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12},
  searchButton: {borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center'},
  sortButtonsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 8, paddingVertical: 8, borderWidth: 1, borderRadius: 16, marginBottom: 10},
  sortButton: {borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7},
  tableContent: {paddingBottom: 4},
  tableWrap: {borderWidth: 1, borderRadius: 16, overflow: 'hidden'},
  tableHeaderRow: {minHeight: 44},
  tableRow: {flexDirection: 'row', borderBottomWidth: 1},
  tableCell: {paddingHorizontal: 10, paddingVertical: 12, borderRightWidth: 1, justifyContent: 'center'},
  headerCell: {paddingVertical: 14},
  totalRow: {backgroundColor: '#FDE68A'},
  emptyState: {padding: 16, alignItems: 'center', justifyContent: 'center'},
  paginationContainer: {borderWidth: 1, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  paginationButton: {minWidth: 96, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center'},
  resetButton: {paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
});

export default BusinessMisPersonwise;

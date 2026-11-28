import React, {useMemo, useState} from 'react';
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
import useTheme from '../hooks/useTheme';
import {useAppInsets} from '../hooks/useAppInsets';
import MisFilterCard from '../components/mis/MisFilterCard';
import {useGlobalMisDistributor} from '../hooks/useGlobalMisDistributor';

const formatValue = (value: number, format: 'raw' | 'thousands' | 'lakhs') => {
  if (format === 'thousands') {
    return `${(value / 1000).toFixed(2)}K`;
  }

  if (format === 'lakhs') {
    return `${(value / 100000).toFixed(2)}L`;
  }

  return value.toLocaleString('en-IN');
};

const GlobalMisDistributorWise: React.FC = () => {
  const {colors} = useTheme();
  const navigation = useNavigation();
  const {statusBarHeight} = useAppInsets();
  const {
    metadata,
    summary,
    distributorRows,
    distributorPagination,
    distributorPage,
    distributorSearch,
    distributorSortBy,
    distributorSortOrder,
    productRows,
    productPagination,
    productPage,
    productSearch,
    productSortBy,
    productSortOrder,
    zonesSelected,
    regionsSelected,
    dateSelect,
    zones,
    availableRegions,
    minDateSelect,
    maxDateSelect,
    loading,
    error,
    setZonesSelected,
    setRegionsSelected,
    setDateSelect,
    setDistributorSearch,
    setDistributorSortBy,
    setDistributorSortOrder,
    setProductSearch,
    setProductSortBy,
    setProductSortOrder,
    fetchData,
    resetFilters,
  } = useGlobalMisDistributor();
  const [valueFormat, setValueFormat] = useState<'raw' | 'thousands' | 'lakhs'>('raw');
  const [activeTab, setActiveTab] = useState<'distributor' | 'product'>('distributor');

  const monthOptions = useMemo(() => {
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
  }, [maxDateSelect, minDateSelect]);

  const activeRows = activeTab === 'distributor' ? distributorRows : productRows;
  const activePagination = activeTab === 'distributor' ? distributorPagination : productPagination;
  const activePage = activeTab === 'distributor' ? distributorPage : productPage;
  const activeSearch = activeTab === 'distributor' ? distributorSearch : productSearch;
  const activeSortBy = activeTab === 'distributor' ? distributorSortBy : productSortBy;
  const activeSortOrder = activeTab === 'distributor' ? distributorSortOrder : productSortOrder;
  const primaryHeader = activeTab === 'distributor' ? 'State' : 'Distributor';
  const secondaryHeader = activeTab === 'distributor' ? 'Distributor Name' : 'Product Name';
  const sectionTitle = activeTab === 'distributor' ? 'Distributor Sales and Growth' : 'Product Sales and Growth';
  const activeTotals = useMemo(
    () =>
      activeRows.reduce(
        (acc, row) => {
          acc.previousSale += row.previous_sale || 0;
          acc.currentSale += row.current_sale || 0;
          return acc;
        },
        {previousSale: 0, currentSale: 0},
      ),
    [activeRows],
  );
  const activeGrowthPercent =
    activeTotals.previousSale !== 0
      ? Math.round(((activeTotals.currentSale / activeTotals.previousSale) - 1) * 100)
      : 0;

  const applyActiveSearch = () => {
    if (activeTab === 'distributor') {
      fetchData({
        distributorPage: 1,
        distributorSearch,
      });
      return;
    }

    fetchData({
      productPage: 1,
      productSearch,
    });
  };

  const applyActiveSort = (
    sortKey:
      | 'state'
      | 'distributor'
      | 'previous_sale'
      | 'current_sale'
      | 'growth_percent'
      | 'product',
  ) => {
    if (activeTab === 'distributor') {
      const nextOrder = distributorSortBy === sortKey && distributorSortOrder === 'desc' ? 'asc' : 'desc';
      setDistributorSortBy(sortKey as 'state' | 'distributor' | 'previous_sale' | 'current_sale' | 'growth_percent');
      setDistributorSortOrder(nextOrder);
      fetchData({
        distributorPage: 1,
        distributorSortBy: sortKey as 'state' | 'distributor' | 'previous_sale' | 'current_sale' | 'growth_percent',
        distributorSortOrder: nextOrder,
      });
      return;
    }

    const nextOrder = productSortBy === sortKey && productSortOrder === 'desc' ? 'asc' : 'desc';
    setProductSortBy(sortKey as 'distributor' | 'product' | 'previous_sale' | 'current_sale' | 'growth_percent');
    setProductSortOrder(nextOrder);
    fetchData({
      productPage: 1,
      productSortBy: sortKey as 'distributor' | 'product' | 'previous_sale' | 'current_sale' | 'growth_percent',
      productSortOrder: nextOrder,
    });
  };

  const movePage = (nextPage: number) => {
    if (activeTab === 'distributor') {
      fetchData({distributorPage: nextPage});
      return;
    }

    fetchData({productPage: nextPage});
  };

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={[styles.topHeader, {backgroundColor: colors.card, borderBottomColor: colors.light, paddingTop: statusBarHeight + 14}]}>
        <TouchableOpacity style={[styles.backButton, {backgroundColor: colors.background, borderColor: colors.light}]} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={String(colors.text)} />
        </TouchableOpacity>
        <View style={[styles.topHeaderIcon, {backgroundColor: colors.background}]}>
          <Ionicons name="people-outline" size={18} color={String(colors.primary)} />
        </View>
        <View style={styles.topHeaderText}>
          <Text h5 bold style={{color: colors.text}}>
            Global MIS
          </Text>
          <Text p style={{color: colors.gray}}>
            Distributor wise report overview
          </Text>
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => fetchData()} />}>
        <View style={styles.headerMetaWrap}>
          {metadata && (
            <View style={styles.headerInfo}>
              <Text
                size={12}
                numberOfLines={1}
                style={[styles.headerMetaLeft, { color: colors.gray }]}>
                Data Upto: {metadata.data_upto}
              </Text>
              <Text
                size={12}
                numberOfLines={1}
                style={[styles.headerMetaRight, { color: colors.gray }]}>
                Last Updated: {metadata.last_updated_at}
              </Text>
            </View>
          )}
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Text p style={styles.errorText}>
              {error}
            </Text>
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
            <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>
              Summary
            </Text>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>
                  Previous FY ({metadata?.previous_fy})
                </Text>
                <Text size={14} bold style={{color: colors.text}}>
                  {formatValue(summary.previous_total, valueFormat)}
                </Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>
                  Current FY ({metadata?.current_fy})
                </Text>
                <Text size={14} bold style={{color: colors.text}}>
                  {formatValue(summary.current_total, valueFormat)}
                </Text>
              </View>
            </View>
            <View style={[styles.growthInlineCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <Text size={11} style={{color: colors.gray}}>Growth</Text>
              <Text size={13} bold style={{color: summary.growth_percent >= 0 ? '#4CAF50' : '#F44336'}}>
                {summary.growth_percent >= 0 ? '+' : ''}
                {summary.growth_percent}%
              </Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>
            Value Format
          </Text>
          <View style={[styles.formatButtonsContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            {(['raw', 'thousands', 'lakhs'] as const).map(format => (
              <TouchableOpacity
                key={format}
                style={[
                  styles.formatButton,
                  {
                    borderColor: colors.light,
                    backgroundColor: valueFormat === format ? colors.primary : colors.background,
                  },
                ]}
                onPress={() => setValueFormat(format)}>
                <Text size={11} bold style={{color: valueFormat === format ? '#FFFFFF' : colors.text}}>
                  {format === 'raw' ? 'Raw' : format === 'thousands' ? 'Thousands' : 'Lakhs'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>
            Report Sections
          </Text>
          <View style={[styles.tabContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            {([
              {key: 'distributor', label: 'Distributor Data'},
              {key: 'product', label: 'Product Data'},
            ] as const).map(tab => (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.tabButton,
                  {
                    backgroundColor: activeTab === tab.key ? colors.primary : colors.background,
                    borderColor: colors.light,
                  },
                ]}
                onPress={() => setActiveTab(tab.key)}>
                <Text size={11} bold style={{color: activeTab === tab.key ? '#FFFFFF' : colors.text}}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>
            {sectionTitle}
          </Text>
          <View style={[styles.searchContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <TextInput
              value={activeSearch}
              onChangeText={value => {
                if (activeTab === 'distributor') {
                  setDistributorSearch(value);
                } else {
                  setProductSearch(value);
                }
              }}
              placeholder={activeTab === 'distributor' ? 'Search state or distributor' : 'Search distributor or product'}
              placeholderTextColor={String(colors.gray)}
              style={[styles.searchInput, {color: colors.text}]}
            />
            <TouchableOpacity
              style={[styles.searchButton, {backgroundColor: colors.primary}]}
              onPress={applyActiveSearch}>
              <Text size={11} white bold>
                Search
              </Text>
            </TouchableOpacity>
          </View>
          {activePagination && (
            <Text p style={[styles.subtleText, {color: colors.gray}]}>
              Page {activePagination.page} of {activePagination.last_page}. Showing {activeRows.length} of {activePagination.total} rows.
            </Text>
          )}

          <View style={[styles.sortButtonsRow, {borderColor: colors.light, backgroundColor: colors.card}]}>
            {(activeTab === 'distributor'
              ? [
                  {key: 'state', label: 'Sort State'},
                  {key: 'distributor', label: 'Sort Distributor'},
                  {key: 'previous_sale', label: 'Sort Prev'},
                  {key: 'current_sale', label: 'Sort Curr'},
                  {key: 'growth_percent', label: 'Sort Growth'},
                ]
              : [
                  {key: 'distributor', label: 'Sort Distributor'},
                  {key: 'product', label: 'Sort Product'},
                  {key: 'previous_sale', label: 'Sort Prev'},
                  {key: 'current_sale', label: 'Sort Curr'},
                  {key: 'growth_percent', label: 'Sort Growth'},
                ]).map(option => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.sortButton,
                  {
                    borderColor: colors.light,
                    backgroundColor: activeSortBy === option.key ? colors.primary : colors.background,
                  },
                ]}
                onPress={() => applyActiveSort(option.key as any)}>
                <Text size={11} bold style={{color: activeSortBy === option.key ? '#FFFFFF' : colors.text}}>
                  {option.label} {activeSortBy === option.key ? (activeSortOrder === 'asc' ? '[A]' : '[D]') : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.tableCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <View style={[styles.tableHeaderRow, {backgroundColor: colors.primary}]}>
              <Text p bold style={[styles.primaryCell, styles.headerText]}>
                {primaryHeader}
              </Text>
              <Text p bold style={[styles.secondaryCell, styles.headerText]}>
                {secondaryHeader}
              </Text>
              <Text p bold style={[styles.valueCell, styles.headerText]}>
                {metadata?.previous_fy || 'Previous FY'}
              </Text>
              <Text p bold style={[styles.valueCell, styles.headerText]}>
                {metadata?.current_fy || 'Current FY'}
              </Text>
              <Text p bold style={[styles.growthCell, styles.headerText]}>
                Growth
              </Text>
            </View>

            {activeRows.map((row, index) => (
              <View
                key={`${row.group_key}-${row.item_key || row.item_label || index}`}
                style={[
                  styles.tableDataRow,
                  {
                    borderBottomColor: colors.light,
                    backgroundColor: index % 2 === 0 ? colors.card : colors.background,
                  },
                ]}>
                <Text p style={[styles.primaryCell, {color: colors.text}]}>
                  {row.group_label}
                </Text>
                <Text p style={[styles.secondaryCell, {color: colors.text}]}>
                  {row.item_label || '-'}
                </Text>
                <Text p style={[styles.valueCell, {color: colors.text}]}>
                  {formatValue(row.previous_sale, valueFormat)}
                </Text>
                <Text p style={[styles.valueCell, {color: colors.text}]}>
                  {formatValue(row.current_sale, valueFormat)}
                </Text>
                <Text
                  p
                  bold
                  style={[
                    styles.growthCell,
                    {color: row.growth_percent >= 0 ? '#4CAF50' : '#F44336'},
                  ]}>
                  {row.growth_percent >= 0 ? '+' : ''}
                  {row.growth_percent}%
                </Text>
              </View>
            ))}
            <View
              style={[
                styles.footerRow,
                {
                  backgroundColor: colors.background,
                  borderTopColor: colors.light,
                },
              ]}>
              <Text p bold style={[styles.primaryCell, {color: colors.text}]}>
                Grand Total
              </Text>
              <Text p bold style={[styles.secondaryCell, {color: colors.text}]}>
                -
              </Text>
              <Text p bold style={[styles.valueCell, {color: colors.text}]}>
                {formatValue(activeTotals.previousSale, valueFormat)}
              </Text>
              <Text p bold style={[styles.valueCell, {color: colors.text}]}>
                {formatValue(activeTotals.currentSale, valueFormat)}
              </Text>
              <Text
                p
                bold
                style={[
                  styles.growthCell,
                  {color: activeGrowthPercent >= 0 ? '#4CAF50' : '#F44336'},
                ]}>
                {activeGrowthPercent >= 0 ? '+' : ''}
                {activeGrowthPercent}%
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          {activePagination && (
            <View style={[styles.paginationContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <TouchableOpacity
                style={[
                  styles.paginationButton,
                  {
                    backgroundColor: activePage <= 1 ? colors.light : colors.primary,
                  },
                ]}
                disabled={activePage <= 1 || loading}
                onPress={() => movePage(activePage - 1)}>
                <Text white bold>
                  Previous
                </Text>
              </TouchableOpacity>
              <Text p bold style={{color: colors.text}}>
                Page {activePage} / {activePagination.last_page}
              </Text>
              <TouchableOpacity
                style={[
                  styles.paginationButton,
                  {
                    backgroundColor: activePagination.has_more ? colors.primary : colors.light,
                  },
                ]}
                disabled={!activePagination.has_more || loading}
                onPress={() => movePage(activePage + 1)}>
                <Text white bold>
                  Next
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.resetButton, {backgroundColor: colors.primary}]}
            onPress={resetFilters}
            disabled={loading}>
            <Text white bold>
              Reset Filters
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 28,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  topHeaderIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  topHeaderText: {
    flex: 1,
  },
  headerCard: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 16,
  },
  headerInfo: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerMetaLeft: {
    flex: 1,
    fontWeight: '400',
  },
  headerMetaRight: {
    flex: 1,
    textAlign: 'right',
    fontWeight: '400',
    marginLeft: 12,
  },
  headerMetaWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
  },
  subtleText: {
    marginTop: 4,
  },
  section: {
    marginBottom: 16,
    marginHorizontal: 16,
  },
  errorContainer: {
    backgroundColor: '#7F1D1D',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 12,
    borderRadius: 14,
  },
  errorText: {
    color: '#FEE2E2',
  },
  sectionTitle: {
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  summaryMiniCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  growthInlineCard: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formatButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    padding: 6,
    borderWidth: 1,
    borderRadius: 16,
  },
  formatButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    padding: 6,
    gap: 6,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
  },
  searchButton: {
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContainer: {
    flexDirection: 'row',
    gap: 8,
    padding: 8,
    borderWidth: 1,
    borderRadius: 18,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableCard: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 8,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  tableDataRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderTopWidth: 1,
  },
  sortButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 16,
    marginBottom: 8,
  },
  sortButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  headerText: {
    color: '#FFFFFF',
  },
  primaryCell: {
    flex: 1.1,
    paddingHorizontal: 6,
  },
  secondaryCell: {
    flex: 1.6,
    paddingHorizontal: 6,
  },
  valueCell: {
    flex: 1,
    paddingHorizontal: 6,
    textAlign: 'right',
  },
  growthCell: {
    flex: 0.8,
    paddingHorizontal: 6,
    textAlign: 'right',
  },
  paginationContainer: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  paginationButton: {
    minWidth: 96,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default GlobalMisDistributorWise;

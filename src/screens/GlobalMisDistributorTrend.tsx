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
import {useGlobalMisDistributorTrend} from '../hooks/useGlobalMisDistributorTrend';

const formatValue = (value: number, format: 'raw' | 'thousands' | 'lakhs') => {
  if (format === 'thousands') {
    return `${(value / 1000).toFixed(2)}K`;
  }

  if (format === 'lakhs') {
    return `${(value / 100000).toFixed(2)}L`;
  }

  return value.toLocaleString('en-IN');
};

const GlobalMisDistributorTrend: React.FC = () => {
  const {colors} = useTheme();
  const navigation = useNavigation();
  const {statusBarHeight} = useAppInsets();
  const {
    metadata,
    summary,
    rows,
    months,
    monthTotals,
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
  } = useGlobalMisDistributorTrend();
  const [valueFormat, setValueFormat] = useState<'raw' | 'thousands' | 'lakhs'>('raw');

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

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={[styles.topHeader, {backgroundColor: colors.card, borderBottomColor: colors.light, paddingTop: statusBarHeight + 14}]}>
        <TouchableOpacity style={[styles.backButton, {backgroundColor: colors.background, borderColor: colors.light}]} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={String(colors.text)} />
        </TouchableOpacity>
        <View style={[styles.topHeaderIcon, {backgroundColor: colors.background}]}>
          <Ionicons name="git-compare-outline" size={18} color={String(colors.primary)} />
        </View>
        <View style={styles.topHeaderText}>
          <Text h5 bold style={{color: colors.text}}>
            Global MIS
          </Text>
          <Text p style={{color: colors.gray}}>
            Distributor trend report overview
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
            <View style={styles.summaryTripleRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Grand Total</Text>
                <Text size={14} bold style={{color: colors.text}}>
                  {formatValue(summary.grand_total, valueFormat)}
                </Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Rows</Text>
                <Text size={14} bold style={{color: colors.text}}>
                  {summary.row_count}
                </Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Current FY</Text>
                <Text size={14} bold style={{color: colors.text}}>
                  {metadata?.current_fy || '-'}
                </Text>
              </View>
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
            Distributor Trend Matrix
          </Text>
          <View style={[styles.searchContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search zone or distributor"
              placeholderTextColor={String(colors.gray)}
              style={[styles.searchInput, {color: colors.text}]}
            />
            <TouchableOpacity
              style={[styles.searchButton, {backgroundColor: colors.primary}]}
              onPress={() => fetchData(1, {search})}>
              <Text size={11} white bold>
                Search
              </Text>
            </TouchableOpacity>
          </View>
          {pagination && (
            <Text p style={[styles.subtleText, {color: colors.gray}]}>
              Page {pagination.page} of {pagination.last_page}. Showing {rows.length} of {pagination.total} rows.
            </Text>
          )}

          <View style={[styles.sortButtonsRow, {backgroundColor: colors.card, borderColor: colors.light}]}>
            {[
              {key: 'zone', label: 'Sort Zone'},
              {key: 'distributor', label: 'Sort Distributor'},
              {key: 'total', label: 'Sort Total'},
            ].map(option => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.sortButton,
                  {
                    borderColor: colors.light,
                    backgroundColor: sortBy === option.key ? colors.primary : colors.background,
                  },
                ]}
                onPress={() => {
                  const nextOrder = sortBy === option.key && sortOrder === 'desc' ? 'asc' : 'desc';
                  setSortBy(option.key as typeof sortBy);
                  setSortOrder(nextOrder);
                  fetchData(1, {sortBy: option.key as typeof sortBy, sortOrder: nextOrder, search});
                }}>
                <Text size={11} bold style={{color: sortBy === option.key ? '#FFFFFF' : colors.text}}>
                  {option.label} {sortBy === option.key ? `(${sortOrder.toUpperCase()})` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.tableCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={[styles.tableHeaderRow, {backgroundColor: colors.primary}]}>
                  <Text p bold style={[styles.primaryCell, styles.headerText]}>
                    Zone
                  </Text>
                  <Text p bold style={[styles.secondaryCell, styles.headerText]}>
                    Distributor
                  </Text>
                  {months.map(month => (
                    <Text key={month} p bold style={[styles.monthCell, styles.headerText]}>
                      {month}
                    </Text>
                  ))}
                  <Text p bold style={[styles.totalCell, styles.headerText]}>
                    Total
                  </Text>
                </View>

                {rows.map((row, index) => (
                  <View
                    key={row.row_key}
                    style={[
                      styles.tableDataRow,
                      {
                        borderBottomColor: colors.light,
                        backgroundColor: index % 2 === 0 ? colors.card : colors.background,
                      },
                    ]}>
                    <Text p style={[styles.primaryCell, {color: colors.text}]}>
                      {row.primary_label}
                    </Text>
                    <Text p style={[styles.secondaryCell, {color: colors.text}]}>
                      {row.secondary_label}
                    </Text>
                    {months.map(month => (
                      <Text key={`${row.row_key}-${month}`} p style={[styles.monthCell, {color: colors.text}]}>
                        {formatValue(row.months?.[month] || 0, valueFormat)}
                      </Text>
                    ))}
                    <Text p bold style={[styles.totalCell, {color: colors.text}]}>
                      {formatValue(row.total || 0, valueFormat)}
                    </Text>
                  </View>
                ))}

                <View style={[styles.footerRow, {backgroundColor: colors.background, borderTopColor: colors.light}]}>
                  <Text p bold style={[styles.primaryCell, {color: colors.text}]}>
                    Total
                  </Text>
                  <Text p bold style={[styles.secondaryCell, {color: colors.text}]}>
                    -
                  </Text>
                  {months.map(month => (
                    <Text key={`total-${month}`} p bold style={[styles.monthCell, {color: colors.text}]}>
                      {formatValue(monthTotals?.[month] || 0, valueFormat)}
                    </Text>
                  ))}
                  <Text p bold style={[styles.totalCell, {color: colors.text}]}>
                    {formatValue(summary?.grand_total || 0, valueFormat)}
                  </Text>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>

        <View style={styles.section}>
          {pagination && (
            <View style={[styles.paginationContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <TouchableOpacity
                style={[
                  styles.paginationButton,
                  {
                    backgroundColor: page <= 1 ? colors.light : colors.primary,
                  },
                ]}
                disabled={page <= 1 || loading}
                onPress={() => fetchData(page - 1)}>
                <Text white bold>
                  Previous
                </Text>
              </TouchableOpacity>
              <Text p bold style={{color: colors.text}}>
                Page {page} / {pagination.last_page}
              </Text>
              <TouchableOpacity
                style={[
                  styles.paginationButton,
                  {
                    backgroundColor: pagination.has_more ? colors.primary : colors.light,
                  },
                ]}
                disabled={!pagination.has_more || loading}
                onPress={() => fetchData(page + 1)}>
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
  summaryTripleRow: {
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
  sortButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 8,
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
  headerText: {
    color: '#FFFFFF',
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
  primaryCell: {
    width: 96,
    paddingHorizontal: 6,
  },
  secondaryCell: {
    width: 180,
    paddingHorizontal: 6,
  },
  monthCell: {
    width: 92,
    paddingHorizontal: 6,
    textAlign: 'right',
  },
  totalCell: {
    width: 108,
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

export default GlobalMisDistributorTrend;

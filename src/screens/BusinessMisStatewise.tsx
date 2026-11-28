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
import MisFilterCard from '../components/mis/MisFilterCard';
import {useAppInsets} from '../hooks/useAppInsets';
import useTheme from '../hooks/useTheme';
import {useBusinessMisStatewise} from '../hooks/useBusinessMisStatewise';
import {BusinessMisComparisonValueRow, BusinessMisStatewiseRow} from '../services/salesMisService';

const formatValue = (value: number, format: 'raw' | 'thousands' | 'lakhs') => {
  if (format === 'thousands') {
    return `${(value / 1000).toFixed(2)}K`;
  }

  if (format === 'lakhs') {
    return `${(value / 100000).toFixed(2)}L`;
  }

  return value.toLocaleString('en-IN');
};

const formatPercent = (value: number) => `${value.toFixed(2)}%`;
const primaryTableHeaderColor = '#D9F2EC';
const valueTableHeaderColor = '#E7F0FF';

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

type ColumnDefinition = {
  key: string;
  label: string;
  width: number;
  render: (row: BusinessMisStatewiseRow, format: 'raw' | 'thousands' | 'lakhs') => string;
};

const columns: ColumnDefinition[] = [
  {key: 'state', label: 'State', width: 130, render: row => row.state || '-'},
  {key: 'region', label: 'Region', width: 130, render: row => row.region || '-'},
  {key: 'sales', label: 'Sales', width: 120, render: (row, format) => formatValue(row.sales, format)},
  {key: 'target', label: 'Target', width: 120, render: (row, format) => formatValue(row.target, format)},
  {key: 'growth_percent', label: 'Growth %', width: 110, render: row => formatPercent(row.growth_percent)},
  {key: 'target_achievement_percent', label: 'Target Ach %', width: 120, render: row => formatPercent(row.target_achievement_percent)},
  {key: 'person_productivity', label: 'Person Productivity', width: 150, render: row => row.person_productivity.toFixed(2)},
  {key: 'employee_cost_ratio_percent', label: 'Employee Cost %', width: 130, render: row => formatPercent(row.employee_cost_ratio_percent)},
  {key: 'sample_cost_ratio_percent', label: 'Sample Cost %', width: 130, render: row => formatPercent(row.sample_cost_ratio_percent)},
  {key: 'sales_return_ratio_percent', label: 'Sales Return %', width: 130, render: row => formatPercent(row.sales_return_ratio_percent)},
  {key: 'pm_cost_ratio_percent', label: 'PM Cost %', width: 120, render: row => formatPercent(row.pm_cost_ratio_percent)},
  {key: 'transport_cost_ratio_percent', label: 'Transport Cost %', width: 135, render: row => formatPercent(row.transport_cost_ratio_percent)},
  {key: 'free_cost_ratio_percent', label: 'Free Cost %', width: 120, render: row => formatPercent(row.free_cost_ratio_percent)},
  {key: 'total_cost_ratio_percent', label: 'Total Cost %', width: 120, render: row => formatPercent(row.total_cost_ratio_percent)},
  {key: 'secondary_sales', label: 'Secondary Sales', width: 140, render: (row, format) => formatValue(row.secondary_sales, format)},
  {key: 'secondary_target', label: 'Secondary Target', width: 145, render: (row, format) => formatValue(row.secondary_target, format)},
  {key: 'secondary_growth_percent', label: 'Secondary Growth %', width: 150, render: row => formatPercent(row.secondary_growth_percent)},
  {key: 'secondary_target_achievement_percent', label: 'Secondary Ach %', width: 145, render: row => formatPercent(row.secondary_target_achievement_percent)},
  {key: 'doctor_coverage_avg', label: 'Dr Coverage Avg', width: 130, render: row => row.doctor_coverage_avg.toFixed(2)},
  {key: 'doctor_call_avg', label: 'Dr Call Avg', width: 120, render: row => row.doctor_call_avg.toFixed(2)},
];

type ValueColumnDefinition = {
  key: string;
  label: string;
  width: number;
  render: (row: BusinessMisComparisonValueRow, format: 'raw' | 'thousands' | 'lakhs') => string;
};

const valueColumns: ValueColumnDefinition[] = [
  {key: 'region', label: 'Region', width: 130, render: row => row.region || '-'},
  {key: 'state', label: 'State', width: 130, render: row => row.state || '-'},
  {key: 'previous_sales', label: 'Prev Sale', width: 125, render: (row, format) => formatValue(row.previous_sales, format)},
  {key: 'sales', label: 'Current Sale', width: 125, render: (row, format) => formatValue(row.sales, format)},
  {key: 'target', label: 'Target', width: 120, render: (row, format) => formatValue(row.target, format)},
  {key: 'manpower', label: 'Manpower', width: 110, render: row => row.manpower.toFixed(2)},
  {key: 'employee_cost', label: 'Employee Cost', width: 130, render: (row, format) => formatValue(row.employee_cost, format)},
  {key: 'sample_cost', label: 'Sample Cost', width: 125, render: (row, format) => formatValue(row.sample_cost, format)},
  {key: 'sales_return', label: 'Sales Return', width: 125, render: (row, format) => formatValue(row.sales_return, format)},
  {key: 'pm_cost', label: 'PM Cost', width: 120, render: (row, format) => formatValue(row.pm_cost, format)},
  {key: 'transport_cost', label: 'Transport Cost', width: 135, render: (row, format) => formatValue(row.transport_cost, format)},
  {key: 'free_cost', label: 'Free Cost', width: 120, render: (row, format) => formatValue(row.free_cost, format)},
  {key: 'total_cost', label: 'Total Cost', width: 120, render: (row, format) => formatValue(row.total_cost, format)},
  {key: 'previous_secondary_sales', label: 'Prev Purchase', width: 135, render: (row, format) => formatValue(row.previous_secondary_sales, format)},
  {key: 'secondary_sales', label: 'Current Purchase', width: 145, render: (row, format) => formatValue(row.secondary_sales, format)},
  {key: 'secondary_target', label: 'Secondary Target', width: 145, render: (row, format) => formatValue(row.secondary_target, format)},
  {key: 'doctor_coverage_avg', label: 'Dr Coverage', width: 120, render: row => row.doctor_coverage_avg.toFixed(0)},
  {key: 'doctor_call_avg', label: 'Dr Call Avg', width: 120, render: row => row.doctor_call_avg.toFixed(1)},
];

const BusinessMisStatewise: React.FC = () => {
  const {colors} = useTheme();
  const navigation = useNavigation();
  const {statusBarHeight} = useAppInsets();
  const {
    metadata,
    summary,
    rows,
    valueRows,
    valueSummary,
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
  } = useBusinessMisStatewise();
  const [valueFormat, setValueFormat] = useState<'raw' | 'thousands' | 'lakhs'>('raw');

  const monthOptions = useMemo(() => buildMonthOptions(minDateSelect, maxDateSelect), [minDateSelect, maxDateSelect]);

  return (
    <SafeAreaView style={[styles.container, {backgroundColor: colors.background}]}>
      <View style={[styles.topHeader, {backgroundColor: colors.card, borderBottomColor: colors.light, paddingTop: statusBarHeight + 14}]}>
        <TouchableOpacity style={[styles.backButton, {backgroundColor: colors.background, borderColor: colors.light}]} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={String(colors.text)} />
        </TouchableOpacity>
        <View style={[styles.topHeaderIcon, {backgroundColor: colors.background}]}>
          <Ionicons name="briefcase-outline" size={18} color={String(colors.primary)} />
        </View>
        <View style={styles.topHeaderText}>
          <Text h5 bold style={{color: colors.text}}>Business MIS</Text>
          <Text p style={{color: colors.gray}}>State wise business brief</Text>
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
                <Text size={11} style={{color: colors.gray}}>Sales Total</Text>
                <Text size={14} bold style={{color: colors.text}}>{formatValue(summary.sales_total || 0, valueFormat)}</Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Target Total</Text>
                <Text size={14} bold style={{color: colors.text}}>{formatValue(summary.target_total || 0, valueFormat)}</Text>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Growth</Text>
                <Text size={14} bold style={{color: (summary.growth_percent || 0) >= 0 ? '#4CAF50' : '#F44336'}}>{formatPercent(summary.growth_percent || 0)}</Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Secondary Sales</Text>
                <Text size={14} bold style={{color: colors.text}}>{formatValue(summary.secondary_sales_total || 0, valueFormat)}</Text>
              </View>
            </View>
          </View>
        )}

        {valueSummary && (
          <View style={styles.section}>
            <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>Raw Totals</Text>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Previous Sale</Text>
                <Text size={14} bold style={{color: colors.text}}>{formatValue(valueSummary.previous_sales_total || 0, valueFormat)}</Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{color: colors.gray}}>Total Cost</Text>
                <Text size={14} bold style={{color: colors.text}}>{formatValue(valueSummary.total_cost_total || 0, valueFormat)}</Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>Value Format</Text>
          <View style={[styles.formatButtonsContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            {(['raw', 'thousands', 'lakhs'] as const).map(format => (
              <TouchableOpacity
                key={format}
                style={[
                  styles.formatButton,
                  {borderColor: colors.light, backgroundColor: valueFormat === format ? colors.primary : colors.background},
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
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>State Data</Text>
          <View style={[styles.searchContainer, {backgroundColor: colors.card, borderColor: colors.light}]}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search state or region"
              placeholderTextColor={String(colors.gray)}
              style={[styles.searchInput, {color: colors.text}]}
            />
            <TouchableOpacity style={[styles.searchButton, {backgroundColor: colors.primary}]} onPress={() => fetchData(1, {search})}>
              <Text size={11} white bold>Search</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.sortButtonsRow, {borderColor: colors.light, backgroundColor: colors.card}]}>
            {[
              {key: 'state', label: 'State'},
              {key: 'region', label: 'Region'},
              {key: 'sales', label: 'Sales'},
              {key: 'target', label: 'Target'},
              {key: 'growth_percent', label: 'Growth'},
              {key: 'doctor_coverage_avg', label: 'Dr Cov'},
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
                {columns.map(column => (
                  <View
                    key={column.key}
                    style={[
                      styles.tableCell,
                      styles.headerCell,
                      {
                        width: column.width,
                        borderRightColor: colors.light,
                        backgroundColor: primaryTableHeaderColor,
                      },
                    ]}>
                    <Text size={11} bold numberOfLines={1} style={{color: '#134E4A'}}>
                      {column.label}
                    </Text>
                  </View>
                ))}
              </View>

              {rows.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text p style={{color: colors.gray}}>No state data found for the selected filters.</Text>
                </View>
              ) : (
                rows.map((row, index) => (
                  <View
                    key={`${row.state}-${row.region}-${index}`}
                    style={[
                      styles.tableRow,
                      {borderBottomColor: colors.light, backgroundColor: index % 2 === 0 ? colors.card : colors.background},
                    ]}>
                    {columns.map(column => (
                      <View key={column.key} style={[styles.tableCell, {width: column.width, borderRightColor: colors.light}]}>
                        <Text size={11} numberOfLines={1} style={{color: colors.text}}>
                          {column.render(row, valueFormat)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              )}

              {summary && rows.length > 0 && (
                <View style={[styles.tableRow, styles.totalRow, {borderBottomColor: colors.light}]}>
                  {columns.map(column => {
                    const totalRow: BusinessMisStatewiseRow = {
                      state: 'Total',
                      region: '',
                      target: summary.target_total || 0,
                      sales: summary.sales_total || 0,
                      growth_percent: summary.growth_percent || 0,
                      target_achievement_percent: summary.target_achievement_percent || 0,
                      person_productivity: summary.person_productivity || 0,
                      employee_cost_ratio_percent: summary.employee_cost_ratio_percent || 0,
                      sample_cost_ratio_percent: summary.sample_cost_ratio_percent || 0,
                      sales_return_ratio_percent: summary.sales_return_ratio_percent || 0,
                      pm_cost_ratio_percent: summary.pm_cost_ratio_percent || 0,
                      transport_cost_ratio_percent: summary.transport_cost_ratio_percent || 0,
                      free_cost_ratio_percent: summary.free_cost_ratio_percent || 0,
                      total_cost_ratio_percent: summary.total_cost_ratio_percent || 0,
                      secondary_sales: summary.secondary_sales_total || 0,
                      secondary_target: summary.secondary_target_total || 0,
                      secondary_growth_percent: summary.secondary_growth_percent || 0,
                      secondary_target_achievement_percent: summary.secondary_target_achievement_percent || 0,
                      doctor_coverage_avg: valueSummary?.doctor_coverage_avg || 0,
                      doctor_call_avg: valueSummary?.doctor_call_avg || 0,
                    };

                    return (
                      <View key={`total-${column.key}`} style={[styles.tableCell, {width: column.width, borderRightColor: colors.light}]}>
                        <Text size={11} bold numberOfLines={1} style={{color: colors.text}}>
                          {column.render(totalRow, valueFormat)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </ScrollView>
        </View>

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, {color: colors.text}]}>State Value Data</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.tableContent}>
            <View style={[styles.tableWrap, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <View style={[styles.tableRow, styles.tableHeaderRow, {borderBottomColor: colors.light}]}>
                {valueColumns.map(column => (
                  <View
                    key={column.key}
                    style={[
                      styles.tableCell,
                      styles.headerCell,
                      {
                        width: column.width,
                        borderRightColor: colors.light,
                        backgroundColor: valueTableHeaderColor,
                      },
                    ]}>
                    <Text size={11} bold numberOfLines={1} style={{color: '#1E3A8A'}}>
                      {column.label}
                    </Text>
                  </View>
                ))}
              </View>

              {valueRows.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text p style={{color: colors.gray}}>No state value data found for the selected filters.</Text>
                </View>
              ) : (
                valueRows.map((row, index) => (
                  <View
                    key={`${row.state}-${row.region}-value-${index}`}
                    style={[
                      styles.tableRow,
                      {borderBottomColor: colors.light, backgroundColor: index % 2 === 0 ? colors.card : colors.background},
                    ]}>
                    {valueColumns.map(column => (
                      <View key={column.key} style={[styles.tableCell, {width: column.width, borderRightColor: colors.light}]}>
                        <Text size={11} numberOfLines={1} style={{color: colors.text}}>
                          {column.render(row, valueFormat)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              )}

              {valueSummary && valueRows.length > 0 && (
                <View style={[styles.tableRow, styles.totalRow, {borderBottomColor: colors.light}]}>
                  {valueColumns.map(column => {
                    const totalRow: BusinessMisComparisonValueRow = {
                      state: 'Total',
                      region: '',
                      previous_sales: valueSummary.previous_sales_total || 0,
                      sales: valueSummary.sales_total || 0,
                      target: valueSummary.target_total || 0,
                      manpower: valueSummary.manpower_total || 0,
                      employee_cost: valueSummary.employee_cost_total || 0,
                      sample_cost: valueSummary.sample_cost_total || 0,
                      sales_return: valueSummary.sales_return_total || 0,
                      pm_cost: valueSummary.pm_cost_total || 0,
                      transport_cost: valueSummary.transport_cost_total || 0,
                      free_cost: valueSummary.free_cost_total || 0,
                      total_cost: valueSummary.total_cost_total || 0,
                      previous_secondary_sales: valueSummary.previous_secondary_sales_total || 0,
                      secondary_sales: valueSummary.secondary_sales_total || 0,
                      secondary_target: valueSummary.secondary_target_total || 0,
                      doctor_coverage_avg: valueSummary.doctor_coverage_avg || 0,
                      doctor_call_avg: valueSummary.doctor_call_avg || 0,
                    };

                    return (
                      <View key={`value-total-${column.key}`} style={[styles.tableCell, {width: column.width, borderRightColor: colors.light}]}>
                        <Text size={11} bold numberOfLines={1} style={{color: colors.text}}>
                          {column.render(totalRow, valueFormat)}
                        </Text>
                      </View>
                    );
                  })}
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
  formatButtonsContainer: {flexDirection: 'row', justifyContent: 'space-between', gap: 6, padding: 6, borderWidth: 1, borderRadius: 16},
  formatButton: {flex: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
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

export default BusinessMisStatewise;

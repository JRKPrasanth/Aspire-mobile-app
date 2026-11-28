import React, { useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation} from '@react-navigation/native';
import Text from '../components/Text';
import useTheme from '../hooks/useTheme';
import {useAppInsets} from '../hooks/useAppInsets';
import { useGlobalMisMonthwise } from '../hooks/useGlobalMisMonthwise';
import { MisDataTable, MisChartCard } from '../components/mis';
import MisFilterCard from '../components/mis/MisFilterCard';

const GlobalMisMonthwise: React.FC = () => {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const {statusBarHeight} = useAppInsets();
  const {
    metadata,
    summary,
    rows,
    chart,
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
  } = useGlobalMisMonthwise();

  const [showValueFormat, setShowValueFormat] = useState('raw');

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

  const handleApplyFilters = () => {
    fetchData();
  };

  const handleRefresh = () => {
    fetchData();
  };

  const formatCurrency = (value: number): string => {
    if (showValueFormat === 'thousands') {
      return (value / 1000).toFixed(2) + 'K';
    }
    if (showValueFormat === 'lakhs') {
      return (value / 100000).toFixed(2) + 'L';
    }
    return value.toLocaleString('en-IN');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: colors.card,
            borderBottomColor: colors.light,
            paddingTop: statusBarHeight + 14,
          },
        ]}>
        <TouchableOpacity
          style={[styles.backButton, { backgroundColor: colors.background, borderColor: colors.light }]}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={20} color={String(colors.text)} />
        </TouchableOpacity>
        <View style={[styles.topHeaderIcon, {backgroundColor: colors.background}]}>
          <Ionicons name="calendar-outline" size={18} color={String(colors.primary)} />
        </View>
        <View style={styles.topHeaderText}>
          <Text h5 bold style={{ color: colors.text }}>
            Global MIS
          </Text>
          <Text p style={{color: colors.gray}}>
            Month wise report overview
          </Text>
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={handleRefresh} />}
      >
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
            onApply={handleApplyFilters}
            zones={zones.map((value) => ({label: value, value}))}
            regions={availableRegions.map((value) => ({label: value, value}))}
            months={monthOptions}
            loading={loading}
          />
        </View>

        {summary && (
          <View style={styles.section}>
            <Text h6 bold style={[styles.sectionTitle, { color: colors.text }]}>
              Summary
            </Text>
            <View style={styles.summaryRow}>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{ color: colors.gray }}>
                  Previous FY ({metadata?.previous_fy})
                </Text>
                <Text size={14} bold style={{ color: colors.text }}>
                  {formatCurrency(summary.previous_total)}
                </Text>
              </View>
              <View style={[styles.summaryMiniCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
                <Text size={11} style={{ color: colors.gray }}>
                  Current FY ({metadata?.current_fy})
                </Text>
                <Text size={14} bold style={{ color: colors.text }}>
                  {formatCurrency(summary.current_total)}
                </Text>
              </View>
            </View>
            <View style={[styles.growthInlineCard, {backgroundColor: colors.card, borderColor: colors.light}]}>
              <Text size={11} style={{ color: colors.gray }}>
                Growth
              </Text>
              <Text
                size={13}
                bold
                style={{ color: summary.growth_percent >= 0 ? '#4CAF50' : '#F44336' }}>
                {summary.growth_percent >= 0 ? '+' : ''}
                {summary.growth_percent}%
              </Text>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, { color: colors.text }]}>
            Value Format
          </Text>
          <View style={[styles.formatButtonsContainer, { backgroundColor: colors.card, borderColor: colors.light }]}>
            <TouchableOpacity
              style={[
                styles.formatButton,
                { borderColor: colors.light, backgroundColor: showValueFormat === 'raw' ? colors.primary : colors.background },
              ]}
              onPress={() => setShowValueFormat('raw')}
            >
              <Text
                size={11}
                bold
                style={{ color: showValueFormat === 'raw' ? '#FFFFFF' : colors.text }}
              >
                Raw
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.formatButton,
                { borderColor: colors.light, backgroundColor: showValueFormat === 'thousands' ? colors.primary : colors.background },
              ]}
              onPress={() => setShowValueFormat('thousands')}
            >
              <Text
                size={11}
                bold
                style={{ color: showValueFormat === 'thousands' ? '#FFFFFF' : colors.text }}
              >
                Thousands
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.formatButton,
                { borderColor: colors.light, backgroundColor: showValueFormat === 'lakhs' ? colors.primary : colors.background },
              ]}
              onPress={() => setShowValueFormat('lakhs')}
            >
              <Text
                size={11}
                bold
                style={{ color: showValueFormat === 'lakhs' ? '#FFFFFF' : colors.text }}
              >
                Lakhs
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text h6 bold style={[styles.sectionTitle, { color: colors.text }]}>
            Monthly Data
          </Text>
          <View style={[styles.searchContainer, { backgroundColor: colors.card, borderColor: colors.light }]}>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search month"
              placeholderTextColor={String(colors.gray)}
              style={[styles.searchInput, { color: colors.text }]}
            />
            <TouchableOpacity
              style={[styles.searchButton, { backgroundColor: colors.primary }]}
              onPress={() => fetchData(1, { search })}
            >
              <Text size={11} white bold>
                Search
              </Text>
            </TouchableOpacity>
          </View>
          {pagination && (
            <Text p style={[styles.subtleText, { color: colors.gray }]}>
              Page {pagination.page} of {pagination.last_page}. Showing {rows.length} of {pagination.total} months.
            </Text>
          )}
          <View style={[styles.sortButtonsRow, { borderColor: colors.light, backgroundColor: colors.card }]}>
            {[
              { key: 'month', label: 'Sort Month' },
              { key: 'previous_sale', label: 'Sort Prev' },
              { key: 'current_sale', label: 'Sort Curr' },
              { key: 'growth_percent', label: 'Sort Growth' },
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
                  const defaultOrder = option.key === 'month' ? 'asc' : 'desc';
                  const nextOrder =
                    sortBy === option.key
                      ? sortOrder === 'desc'
                        ? 'asc'
                        : 'desc'
                      : defaultOrder;
                  setSortBy(option.key as typeof sortBy);
                  setSortOrder(nextOrder);
                  fetchData(1, { sortBy: option.key as typeof sortBy, sortOrder: nextOrder, search });
                }}
              >
                <Text size={11} bold style={{ color: sortBy === option.key ? '#FFFFFF' : colors.text }}>
                  {option.label} {sortBy === option.key ? `(${sortOrder.toUpperCase()})` : ''}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <MisDataTable
            data={rows}
            loading={loading}
            valueFormat={showValueFormat as 'raw' | 'thousands' | 'lakhs'}
          />
        </View>

        <View style={styles.section}>
          {pagination && (
            <View style={[styles.paginationContainer, { backgroundColor: colors.card, borderColor: colors.light }]}>
              <TouchableOpacity
                style={[
                  styles.paginationButton,
                  {
                    backgroundColor: page <= 1 ? colors.light : colors.primary,
                  },
                ]}
                disabled={page <= 1 || loading}
                onPress={() => fetchData(page - 1)}
              >
                <Text white bold>
                  Previous
                </Text>
              </TouchableOpacity>
              <Text p bold style={{ color: colors.text }}>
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
                onPress={() => fetchData(page + 1)}
              >
                <Text white bold>
                  Next
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <MisChartCard
            title={`Month Wise Growth Upto - ${metadata?.month_caption || ''}`}
            data={chart}
            loading={loading}
          />
        </View>

        <View style={styles.section}>
          <TouchableOpacity
            style={[styles.resetButton, { backgroundColor: colors.primary }]}
            onPress={resetFilters}
            disabled={loading}
          >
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
  backButton: {
    width: 36,
    height: 36,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerMetaWrap: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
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
  subtleText: {
    marginTop: 4,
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
  formatButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    padding: 6,
    borderWidth: 1,
    borderRadius: 16,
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
  formatButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    marginBottom: 12,
  },
  resetButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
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
});

export default GlobalMisMonthwise;

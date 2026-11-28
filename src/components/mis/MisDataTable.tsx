import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import Text from '../Text';
import useTheme from '../../hooks/useTheme';

interface MisDataRow {
  month_label: string;
  previous_sale: number;
  current_sale: number;
  growth_percent: number;
}

interface MisDataTableProps {
  data: MisDataRow[];
  loading?: boolean;
  valueFormat?: 'raw' | 'thousands' | 'lakhs';
}

const MisDataTable: React.FC<MisDataTableProps> = ({
  data = [],
  loading = false,
  valueFormat = 'raw',
}) => {
  const { colors } = useTheme();

  const totals = data.reduce(
    (acc, row) => {
      acc.previous_sale += row.previous_sale || 0;
      acc.current_sale += row.current_sale || 0;
      return acc;
    },
    {previous_sale: 0, current_sale: 0},
  );

  const totalGrowthPercent =
    totals.previous_sale !== 0
      ? Math.round(((totals.current_sale / totals.previous_sale) - 1) * 100)
      : 0;

  const formatValue = (value: number): string => {
    if (valueFormat === 'thousands') {
      return (value / 1000).toFixed(2) + 'K';
    }
    if (valueFormat === 'lakhs') {
      return (value / 100000).toFixed(2) + 'L';
    }
    return value.toString();
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.card, borderColor: colors.light }]}>
        <Text p style={{ color: colors.gray }}>Loading data...</Text>
      </View>
    );
  }

  if (!data || data.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.card, borderColor: colors.light }]}>
        <Text p style={{ color: colors.gray }}>No data available</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.light }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.table}>
          {/* Header Row */}
          <View style={[styles.row, styles.headerRow, { backgroundColor: colors.primary }]}>
            <Text
              p
              bold
              color="white"
              style={[styles.cell, styles.monthCell]}
            >
              Month
            </Text>
            <Text
              p
              bold
              color="white"
              style={styles.cell}
            >
              Previous FY
            </Text>
            <Text
              p
              bold
              color="white"
              style={styles.cell}
            >
              Current FY
            </Text>
            <Text
              p
              bold
              color="white"
              style={[styles.cell, styles.growthCell]}
            >
              Growth %
            </Text>
          </View>

          {/* Data Rows */}
          {data.map((row, index) => (
            <View key={index} style={[styles.row, index % 2 === 0 && { backgroundColor: colors.background }]}>
              <Text p style={[styles.cell, styles.monthCell, { color: colors.text }]}>
                {row.month_label}
              </Text>
              <Text p style={[styles.cell, { color: colors.text }]}>
                {formatValue(row.previous_sale)}
              </Text>
              <Text p style={[styles.cell, { color: colors.text }]}>
                {formatValue(row.current_sale)}
              </Text>
              <Text
                p
                bold
                style={[
                  styles.cell,
                  styles.growthCell,
                  { color: row.growth_percent >= 0 ? '#4CAF50' : '#F44336' },
                ]}
              >
                {row.growth_percent >= 0 ? '+' : ''}{row.growth_percent}%
              </Text>
            </View>
          ))}

          <View style={[styles.row, styles.footerRow, {backgroundColor: '#FEE2E2'}]}>
            <Text p bold style={[styles.cell, styles.monthCell, { color: colors.text }]}>
              Grand Total
            </Text>
            <Text p bold style={[styles.cell, { color: colors.text }]}>
              {formatValue(totals.previous_sale)}
            </Text>
            <Text p bold style={[styles.cell, { color: colors.text }]}>
              {formatValue(totals.current_sale)}
            </Text>
            <Text
              p
              bold
              style={[
                styles.cell,
                styles.growthCell,
                { color: totalGrowthPercent >= 0 ? '#4CAF50' : '#F44336' },
              ]}>
              {totalGrowthPercent >= 0 ? '+' : ''}
              {totalGrowthPercent}%
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
  },
  table: {
    minWidth: 400,
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerRow: {
    paddingVertical: 12,
  },
  footerRow: {
    borderTopWidth: 1,
    borderTopColor: '#FCA5A5',
  },
  cell: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    minWidth: 100,
    textAlign: 'center',
  },
  monthCell: {
    minWidth: 80,
    textAlign: 'left',
    flex: 1,
  },
  growthCell: {
    minWidth: 80,
    textAlign: 'right',
  },
  loadingContainer: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MisDataTable;

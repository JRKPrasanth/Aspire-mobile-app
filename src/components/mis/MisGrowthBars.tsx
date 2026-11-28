import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import Text from '../Text';
import useTheme from '../../hooks/useTheme';

interface GrowthRow {
  month_label?: string;
  zone?: string;
  region?: string;
  distributor?: string;
  product?: string;
  growth_percent: number;
  previous_sale?: number;
  current_sale?: number;
}

interface MisGrowthBarsProps {
  rows: GrowthRow[];
  maxValue?: number;
  barHeight?: number;
}

const MisGrowthBars: React.FC<MisGrowthBarsProps> = ({
  rows,
  maxValue = 100,
  barHeight = 200,
}) => {
  const { colors } = useTheme();

  if (!rows || rows.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.card }]}>
        <Text p gray>
          No data to display
        </Text>
      </View>
    );
  }

  const actualMaxValue = Math.max(...rows.map(r => Math.abs(r.growth_percent)), maxValue);

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Y-axis labels */}
        <View style={styles.yAxisContainer}>
          <View style={{ height: barHeight / 5, justifyContent: 'center' }}>
            <Text p gray style={styles.yLabel}>
              100%
            </Text>
          </View>
          <View style={{ height: barHeight / 5, justifyContent: 'center' }}>
            <Text p gray style={styles.yLabel}>
              50%
            </Text>
          </View>
          <View style={{ height: barHeight / 5, justifyContent: 'center' }}>
            <Text p gray style={styles.yLabel}>
              0%
            </Text>
          </View>
          <View style={{ height: barHeight / 5, justifyContent: 'center' }}>
            <Text p gray style={styles.yLabel}>
              -50%
            </Text>
          </View>
          <View style={{ height: barHeight / 5, justifyContent: 'center' }}>
            <Text p gray style={styles.yLabel}>
              -100%
            </Text>
          </View>
        </View>

        {/* Chart area */}
        <View style={[styles.chartArea, { height: barHeight }]}>
          {/* Zero line */}
          <View
            style={[
              styles.zeroLine,
              { top: barHeight / 2, backgroundColor: '#E0E0E0' },
            ]}
          />

          {/* Bars */}
          <View style={styles.barsContainer}>
            {rows.map((row, index) => {
              const barValue = Math.abs(row.growth_percent);
              const barFullHeight = (barValue / actualMaxValue) * (barHeight / 2);
              const isNegative = row.growth_percent < 0;
              const barColor = isNegative ? '#F44336' : '#4CAF50';
              const label = row.month_label || row.zone || row.region || row.distributor || row.product || `Item ${index + 1}`;

              return (
                <View key={index} style={styles.barGroup}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: barFullHeight,
                        backgroundColor: barColor,
                        bottom: isNegative ? undefined : barHeight / 2,
                        top: isNegative ? barHeight / 2 : undefined,
                      },
                    ]}
                  />
                  <Text p gray style={styles.barValue}>
                    {row.growth_percent}%
                  </Text>
                  <Text p gray style={styles.barLabel}>
                    {label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  scrollContent: {
    paddingRight: 16,
  },
  yAxisContainer: {
    width: 40,
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingRight: 8,
  },
  yLabel: {
    fontSize: 10,
    textAlign: 'right',
    color: '#999',
  },
  chartArea: {
    position: 'relative',
    minWidth: 300,
    marginLeft: 8,
  },
  zeroLine: {
    position: 'absolute',
    width: '100%',
    height: 1,
  },
  barsContainer: {
    flexDirection: 'row',
    height: '100%',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    paddingVertical: 10,
  },
  barGroup: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 4,
  },
  bar: {
    width: 18,
    borderRadius: 4,
    minHeight: 2,
  },
  barValue: {
    fontSize: 9,
    marginTop: 4,
    marginBottom: 2,
    fontWeight: '600',
  },
  barLabel: {
    fontSize: 8,
    textAlign: 'center',
  },
  emptyContainer: {
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
});

export default MisGrowthBars;

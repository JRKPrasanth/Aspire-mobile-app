import React, {useMemo, useState} from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import Text from '../Text';
import useTheme from '../../hooks/useTheme';

interface ChartData {
  label: string;
  growth_percent: number;
}

interface MisChartCardProps {
  title?: string;
  data: ChartData[];
  loading?: boolean;
}

const MisChartCard: React.FC<MisChartCardProps> = ({
  title = 'Month Wise Growth',
  data = [],
  loading = false,
}) => {
  const { colors } = useTheme();
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const maxValue = Math.max(...data.map(d => Math.abs(d.growth_percent)), 100);
  const chartHeight = 260;
  const showScrollHint = data.length > 5;

  const yAxisTicks = useMemo(() => {
    const top = Math.ceil(maxValue / 10) * 10;
    const half = Math.round(top / 2);
    return [top, half, 0, -half, -top];
  }, [maxValue]);

  const getShortLabel = (label: string) => {
    const trimmed = label.trim();
    return trimmed.length > 5 ? `${trimmed.slice(0, 5)}` : trimmed;
  };

  if (loading || !data || data.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.light }]}>
        <Text p style={{ color: colors.gray }}>
          {loading ? 'Loading chart...' : 'No chart data available'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.card, borderColor: colors.light }]}>
      <Text h6 bold style={[styles.title, { color: colors.text }]}>
        {title}
      </Text>
      {showScrollHint ? (
        <Text size={11} style={[styles.scrollHint, { color: colors.gray }]}>
          Scroll chart left or right to view more
        </Text>
      ) : null}

      <View style={styles.chartContainer}>
        <View style={styles.yAxisLabels}>
          {yAxisTicks.map(tick => (
            <Text key={tick} size={10} style={[styles.yLabel, { color: colors.gray }]}>
              {tick}%
            </Text>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={[styles.chart, { height: chartHeight, width: Math.max(data.length * 58, 280) }]}>
            <View style={[styles.zeroLine, { top: chartHeight / 2, backgroundColor: colors.light }]} />

            <View style={styles.barsContainer}>
              {data.map((item, index) => {
                const barHeight = (Math.abs(item.growth_percent) / maxValue) * (chartHeight / 2);
                const isNegative = item.growth_percent < 0;
                const barColor = isNegative ? '#F44336' : '#4CAF50';
                const isTooltipActive = activeTooltip === `${item.label}-${index}`;

                return (
                  <View key={index} style={styles.barWrapper}>
                    {isTooltipActive ? (
                      <View style={[styles.tooltip, {backgroundColor: colors.text}]}>
                        <Text size={10} style={styles.tooltipText}>
                          {item.label}
                        </Text>
                        <Text size={10} style={styles.tooltipText}>
                          {item.growth_percent}%
                        </Text>
                      </View>
                    ) : null}

                    <Pressable
                      onPress={() =>
                        setActiveTooltip(current =>
                          current === `${item.label}-${index}` ? null : `${item.label}-${index}`,
                        )
                      }
                      style={styles.barPressable}>
                      <Text
                        size={10}
                        style={[
                          styles.valueLabel,
                          {
                            color: colors.text,
                            bottom: isNegative ? undefined : chartHeight / 2 + barHeight + 4,
                            top: isNegative ? chartHeight / 2 + barHeight + 4 : undefined,
                          },
                        ]}>
                        {item.growth_percent}%
                      </Text>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: barHeight,
                            backgroundColor: barColor,
                            bottom: isNegative ? undefined : chartHeight / 2,
                            top: isNegative ? chartHeight / 2 : undefined,
                          },
                        ]}
                      />
                      <Text
                        size={10}
                        numberOfLines={1}
                        style={[styles.xAxisLabel, {color: colors.gray}]}>
                        {getShortLabel(item.label)}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  title: {
    marginBottom: 8,
  },
  scrollHint: {
    marginBottom: 12,
  },
  chartContainer: {
    flexDirection: 'row',
  },
  scrollContent: {
    paddingRight: 8,
  },
  yAxisLabels: {
    width: 40,
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 10,
  },
  yLabel: {
    fontSize: 10,
    textAlign: 'right',
    paddingRight: 8,
  },
  chart: {
    position: 'relative',
    marginLeft: 8,
  },
  zeroLine: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: '#E0E0E0',
  },
  barsContainer: {
    flexDirection: 'row',
    height: '100%',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  barWrapper: {
    alignItems: 'center',
    width: 52,
    position: 'relative',
    height: '100%',
  },
  bar: {
    width: 16,
    borderRadius: 4,
    minHeight: 2,
    position: 'absolute',
  },
  valueLabel: {
    position: 'absolute',
    fontSize: 10,
    textAlign: 'center',
    width: 48,
  },
  barPressable: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 48,
    alignItems: 'center',
  },
  xAxisLabel: {
    position: 'absolute',
    bottom: 0,
    width: 48,
    textAlign: 'center',
    fontSize: 10,
  },
  tooltip: {
    position: 'absolute',
    top: 8,
    zIndex: 2,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    maxWidth: 120,
  },
  tooltipText: {
    color: '#FFFFFF',
    textAlign: 'center',
  },
});

export default MisChartCard;

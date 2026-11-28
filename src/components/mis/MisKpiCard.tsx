import React from 'react';
import { View, StyleSheet } from 'react-native';
import Text from '../Text';
import useTheme from '../../hooks/useTheme';

interface MisKpiCardProps {
  label: string;
  value: string | number;
  suffix?: string;
  color?: string;
  icon?: React.ReactNode;
  isGrowth?: boolean;
  growthPercent?: number;
}

const MisKpiCard: React.FC<MisKpiCardProps> = ({
  label,
  value,
  suffix = '',
  color,
  icon,
  isGrowth = false,
  growthPercent = 0,
}) => {
  const { colors } = useTheme();
  const cardColor = color || colors.primary;
  const growthColor = isGrowth ? (growthPercent >= 0 ? '#4CAF50' : '#F44336') : cardColor;

  return (
    <View style={[styles.card, { borderLeftColor: cardColor, backgroundColor: colors.card, borderColor: colors.light }]}>
      <View style={styles.content}>
        <Text p style={[styles.label, { color: colors.gray }]}>
          {label}
        </Text>
        <View style={styles.valueRow}>
          {icon && <View style={styles.iconContainer}>{icon}</View>}
          <Text h5 bold style={[styles.value, { color: colors.text }]}>
            {value}
            {suffix && <Text p style={[styles.suffix, { color: colors.text }]}>{suffix}</Text>}
          </Text>
        </View>
        {isGrowth && (
          <Text
            p
            bold
            style={styles.growth}
            color={growthColor}
          >
            {growthPercent >= 0 ? '+' : ''}{growthPercent}%
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderWidth: 1,
  },
  content: {
    flex: 1,
  },
  label: {
    marginBottom: 8,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  iconContainer: {
    marginRight: 8,
  },
  value: {
    marginRight: 4,
  },
  suffix: {
    fontSize: 12,
    marginLeft: 4,
  },
  growth: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
  },
});

export default MisKpiCard;

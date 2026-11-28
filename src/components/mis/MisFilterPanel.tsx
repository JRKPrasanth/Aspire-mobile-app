import React from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import Text from '../Text';
import Input from '../Input';
import useTheme from '../../hooks/useTheme';

interface MisFilterPanelProps {
  zone?: string;
  region?: string;
  dateSelect?: string;
  onZoneChange?: (value: string) => void;
  onRegionChange?: (value: string) => void;
  onDateChange?: (value: string) => void;
  onApply?: () => void;
  zones?: Array<{ label: string; value: string }>;
  regions?: Array<{ label: string; value: string }>;
  loading?: boolean;
}

const MisFilterPanel: React.FC<MisFilterPanelProps> = ({
  zone = '',
  region = '',
  dateSelect = '',
  onZoneChange,
  onRegionChange,
  onDateChange,
  onApply,
  zones = [],
  regions = [],
  loading = false,
}) => {
  const { colors } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.card }]}>
      <Text h5 bold style={styles.title}>
        Filters
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.filterRow}>
          <View style={styles.filterField}>
            <Text p gray style={styles.label}>
              Zone
            </Text>
            <Input
              placeholder="Select Zone"
              value={zone}
              onChangeText={onZoneChange}
              style={styles.input}
              editable={!loading}
            />
          </View>

          <View style={styles.filterField}>
            <Text p gray style={styles.label}>
              Region
            </Text>
            <Input
              placeholder="Select Region"
              value={region}
              onChangeText={onRegionChange}
              style={styles.input}
              editable={!loading && zones.length > 0}
            />
          </View>

          <View style={styles.filterField}>
            <Text p gray style={styles.label}>
              Month
            </Text>
            <Input
              placeholder="2026-02"
              value={dateSelect}
              onChangeText={onDateChange}
              style={styles.input}
              editable={!loading}
            />
          </View>

          <TouchableOpacity
            style={[styles.applyButton, { backgroundColor: colors.primary }]}
            onPress={onApply}
            disabled={loading}
          >
            <Text white bold style={styles.buttonText}>
              Apply
            </Text>
          </TouchableOpacity>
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
  title: {
    marginBottom: 8,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterField: {
    marginRight: 8,
  },
  label: {
    marginBottom: 4,
    fontSize: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    minWidth: 100,
  },
  applyButton: {
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignSelf: 'center',
    minWidth: 80,
  },
  buttonText: {
    fontSize: 12,
    textAlign: 'center',
  },
});

export default MisFilterPanel;

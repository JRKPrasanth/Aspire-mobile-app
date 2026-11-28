import React, {useMemo, useState} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';

import Text from '../Text';
import useTheme from '../../hooks/useTheme';

interface Option {
  label: string;
  value: string;
}

interface MisFilterCardProps {
  zone?: string;
  region?: string;
  zonesSelected?: string[];
  regionsSelected?: string[];
  dateSelect?: string;
  onZoneChange?: (value: string) => void;
  onRegionChange?: (value: string) => void;
  onZonesChange?: (values: string[]) => void;
  onRegionsChange?: (values: string[]) => void;
  onDateChange?: (value: string) => void;
  onApply?: () => void;
  zones?: Option[];
  regions?: Option[];
  months?: Option[];
  loading?: boolean;
}

type PickerType = 'zone' | 'region' | 'month' | null;

const formatMonthLabel = (value: string) => {
  const [year, month] = value.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
};

const formatSelectionLabel = (
  values: string[],
  fallbackValue: string,
  placeholder: string,
) => {
  if (values.length === 0) {
    return fallbackValue || placeholder;
  }

  if (values.length === 1) {
    return values[0];
  }

  if (values.length <= 3) {
    return values.join(', ');
  }

  return `${values.slice(0, 2).join(', ')} +${values.length - 2}`;
};

const MisFilterCard: React.FC<MisFilterCardProps> = ({
  zone = '',
  region = '',
  zonesSelected = [],
  regionsSelected = [],
  dateSelect = '',
  onZoneChange,
  onRegionChange,
  onZonesChange,
  onRegionsChange,
  onDateChange,
  onApply,
  zones = [],
  regions = [],
  months = [],
  loading = false,
}) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const [activePicker, setActivePicker] = useState<PickerType>(null);

  const isMultiZone = typeof onZonesChange === 'function';
  const isMultiRegion = typeof onRegionsChange === 'function';

  const activeOptions = useMemo(() => {
    if (activePicker === 'zone') {
      return zones;
    }

    if (activePicker === 'region') {
      return regions;
    }

    if (activePicker === 'month') {
      return months;
    }

    return [];
  }, [activePicker, months, regions, zones]);

  const activeTitle = useMemo(() => {
    if (activePicker === 'zone') {
      return isMultiZone ? 'Select Zones' : 'Select Zone';
    }

    if (activePicker === 'region') {
      return isMultiRegion ? 'Select Regions' : 'Select Region';
    }

    if (activePicker === 'month') {
      return 'Select Month';
    }

    return '';
  }, [activePicker, isMultiRegion, isMultiZone]);

  const isSelected = (value: string) => {
    if (activePicker === 'zone') {
      return isMultiZone ? zonesSelected.includes(value) : zone === value;
    }

    if (activePicker === 'region') {
      return isMultiRegion ? regionsSelected.includes(value) : region === value;
    }

    return dateSelect === value;
  };

  const toggleMultiSelect = (values: string[], value: string) => {
    if (values.includes(value)) {
      return values.filter(item => item !== value);
    }

    return [...values, value];
  };

  const handleSelect = (value: string) => {
    if (activePicker === 'zone') {
      if (isMultiZone) {
        onZonesChange?.(toggleMultiSelect(zonesSelected, value));
        return;
      }

      onZoneChange?.(value);
      setActivePicker(null);
      return;
    }

    if (activePicker === 'region') {
      if (isMultiRegion) {
        onRegionsChange?.(toggleMultiSelect(regionsSelected, value));
        return;
      }

      onRegionChange?.(value);
      setActivePicker(null);
      return;
    }

    if (activePicker === 'month') {
      onDateChange?.(value);
      setActivePicker(null);
    }
  };

  const handleClearActive = () => {
    if (activePicker === 'zone') {
      if (isMultiZone) {
        onZonesChange?.([]);
      } else {
        onZoneChange?.('');
      }
      return;
    }

    if (activePicker === 'region') {
      if (isMultiRegion) {
        onRegionsChange?.([]);
      } else {
        onRegionChange?.('');
      }
    }
  };

  const renderSelector = (
    label: string,
    value: string,
    placeholder: string,
    onPress: () => void,
    disabled = false,
  ) => (
    <View style={styles.fieldGroup}>
      <Text p light style={[styles.label, {color: colors.gray}]}>
        {label}
      </Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={[
          styles.selector,
          {
            borderColor: colors.light,
            backgroundColor: colors.background,
            opacity: disabled ? 0.55 : 1,
          },
        ]}>
        <Text p style={{color: value && value !== placeholder ? colors.text : colors.gray, flex: 1}}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={String(colors.icon)} />
      </Pressable>
    </View>
  );

  return (
    <>
      <View style={[styles.container, {backgroundColor: colors.card, borderColor: colors.light}]}>
        <Text h6 bold style={[styles.title, {color: colors.text}]}>
          Filters
        </Text>

        <View style={styles.topRow}>
          <View style={styles.halfField}>
            {renderSelector(
              'Zone',
              formatSelectionLabel(zonesSelected, zone, 'All Zones'),
              'All Zones',
              () => setActivePicker('zone'),
              zones.length === 0,
            )}
          </View>

          <View style={styles.halfField}>
            {renderSelector(
              'Region',
              formatSelectionLabel(regionsSelected, region, 'All Regions'),
              'All Regions',
              () => setActivePicker('region'),
              regions.length === 0,
            )}
          </View>
        </View>

        {renderSelector(
          'Month',
          dateSelect ? formatMonthLabel(dateSelect) : '',
          'Select Month',
          () => setActivePicker('month'),
          months.length === 0,
        )}

        <TouchableOpacity
          style={[styles.applyButton, {backgroundColor: colors.primary}]}
          onPress={onApply}
          disabled={loading}>
          <Text color="white" bold>
            {loading ? 'Loading...' : 'Apply Filters'}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={activePicker !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}>
        <View style={styles.modalOverlay}>
          <Pressable style={styles.modalBackdrop} onPress={() => setActivePicker(null)} />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom, 18) + 14,
              },
            ]}>
            <View style={[styles.modalHeader, {borderBottomColor: colors.light}]}>
              <Text h6 bold style={{color: colors.text}}>
                {activeTitle}
              </Text>
              <View style={styles.modalActions}>
                {activePicker !== 'month' && (
                  <Pressable onPress={handleClearActive} style={styles.clearButton}>
                    <Text p bold style={{color: colors.primary}}>
                      Clear
                    </Text>
                  </Pressable>
                )}
                <Pressable onPress={() => setActivePicker(null)}>
                  <Ionicons name="close" size={22} color={String(colors.text)} />
                </Pressable>
              </View>
            </View>

            <ScrollView
              style={styles.optionList}
              contentContainerStyle={styles.optionListContent}
              showsVerticalScrollIndicator={false}>
              {activeOptions.map(option => (
                <Pressable
                  key={option.value}
                  onPress={() => handleSelect(option.value)}
                  style={[styles.optionRow, {borderBottomColor: colors.light}]}>
                  <Text p style={{color: colors.text, flex: 1}}>
                    {option.label}
                  </Text>
                  {isSelected(option.value) && (
                    <Ionicons name="checkmark-circle" size={20} color={String(colors.primary)} />
                  )}
                </Pressable>
              ))}
            </ScrollView>

            {(activePicker === 'zone' && isMultiZone) || (activePicker === 'region' && isMultiRegion) ? (
              <View style={[styles.modalFooter, {borderTopColor: colors.light}]}>
                <TouchableOpacity
                  style={[styles.doneButton, {backgroundColor: colors.primary}]}
                  onPress={() => setActivePicker(null)}>
                  <Text color="white" bold>
                    Done
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
  },
  title: {
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    gap: 12,
  },
  halfField: {
    flex: 1,
  },
  fieldGroup: {
    marginBottom: 12,
  },
  label: {
    marginBottom: 4,
    fontSize: 12,
  },
  selector: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  applyButton: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  modalSheet: {
    maxHeight: '70%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalHeader: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  clearButton: {
    paddingVertical: 4,
  },
  optionList: {
    paddingHorizontal: 18,
  },
  optionListContent: {
    paddingBottom: 20,
  },
  optionRow: {
    paddingVertical: 15,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  doneButton: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default MisFilterCard;

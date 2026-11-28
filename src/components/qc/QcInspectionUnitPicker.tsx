import React from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';

import {Text} from '..';
import {useAppInsets} from '../../hooks/useAppInsets';

export type QcInspectionUnit = {
  index: number;
  key: string;
  serial_number: string;
  batch_number: string;
  quantity?: number | string | null;
  label: string;
};

type Props = {
  visible: boolean;
  productName?: string;
  units: QcInspectionUnit[];
  completedKeys?: string[];
  onSelect: (unit: QcInspectionUnit) => void;
  onClose: () => void;
};

const QcInspectionUnitPicker = ({
  visible,
  productName,
  units,
  completedKeys = [],
  onSelect,
  onClose,
}: Props) => {
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={[styles.header, {paddingTop: statusBarHeight + 10}]}>
          <Pressable onPress={onClose} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerText}>
            <Text h5 semibold style={styles.whiteText}>Select Batch / Serial</Text>
            <Text size={11} style={styles.mutedText}>{productName || 'Purchase QC inspection units'}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={{padding: 16, paddingBottom: bottomBarHeight + 30}}>
          <View style={styles.infoPanel}>
            <Ionicons name="layers-outline" size={20} color="#7DD3FC" />
            <Text size={12} style={styles.infoText}>
              Complete the parameter tests separately for every batch and serial number.
            </Text>
          </View>

          {units.map(unit => {
            const completed = completedKeys.includes(unit.key);
            return (
              <Pressable key={unit.key} onPress={() => onSelect(unit)} style={styles.unitCard}>
                <View style={[styles.unitIcon, completed && styles.unitIconComplete]}>
                  <Ionicons name={completed ? 'checkmark' : 'flask-outline'} size={19} color="#FFFFFF" />
                </View>
                <View style={styles.headerText}>
                  <Text semibold style={styles.whiteText}>{unit.label}</Text>
                  <Text size={11} style={styles.mutedText}>Quantity: {unit.quantity ?? '-'}</Text>
                </View>
                <View style={[styles.statusBadge, completed && styles.statusBadgeComplete]}>
                  <Text size={10} semibold style={styles.whiteText}>{completed ? 'COMPLETED' : 'OPEN'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color="#CBD5E1" />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#08111F'},
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.12)'},
  backButton: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)', marginRight: 11},
  headerText: {flex: 1}, whiteText: {color: '#FFFFFF'}, mutedText: {color: '#94A3B8', marginTop: 3},
  infoPanel: {flexDirection: 'row', alignItems: 'center', padding: 13, marginBottom: 12, borderRadius: 14, backgroundColor: 'rgba(14,165,233,0.1)', borderWidth: 1, borderColor: 'rgba(56,189,248,0.2)'}, infoText: {flex: 1, color: '#CBD5E1', marginLeft: 9},
  unitCard: {flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 10, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.13)'},
  unitIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0369A1', marginRight: 11}, unitIconComplete: {backgroundColor: '#047857'},
  statusBadge: {paddingHorizontal: 8, paddingVertical: 5, marginRight: 7, borderRadius: 999, backgroundColor: '#475569'}, statusBadgeComplete: {backgroundColor: '#047857'},
});

export default QcInspectionUnitPicker;

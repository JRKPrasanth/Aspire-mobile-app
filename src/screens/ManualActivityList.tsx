import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Text} from '../components';
import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import ManualActivityService, {ManualActivityRecord} from '../services/ManualActivityService';

const ManualActivityList = () => {
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState<ManualActivityRecord[]>([]);
  const [search, setSearch] = useState('');
  const [selectedItem, setSelectedItem] = useState<ManualActivityRecord | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);

  const fetchRows = async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await ManualActivityService.list({search});
      if (!response.success) {
        Alert.alert('Error', response.error || 'Failed to load manual activities');
        return;
      }

      const data = response.data?.data || response.data || [];
      setRows(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchRows();
    }, [search]),
  );

  const handleView = async (id: number) => {
    const response = await ManualActivityService.show(id);
    if (!response.success) {
      Alert.alert('Error', response.error || 'Failed to load activity details');
      return;
    }

    setSelectedItem(response.data?.data || response.data || null);
    setShowViewModal(true);
  };

  const renderCard = ({item}: {item: ManualActivityRecord}) => (
    <Block
      flex={0}
      marginBottom={sizes.sm}
      padding={sizes.sm}
      style={{
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
      }}>
      <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.xs}>
        <Text h5 semibold style={{color: '#FFFFFF'}}>
          {item.department_name || 'Department'}
        </Text>
      </Block>

      <Text size={12} style={{color: 'rgba(255,255,255,0.65)'}} marginBottom={sizes.xs}>
        {(item.sub_location_name || 'No sub location') + (item.machine_name ? ` | ${item.machine_name}` : '')}
      </Text>

      <Block flex={0} row justify="space-between" marginBottom={sizes.xs}>
        <Block flex={0}>
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)'}}>
            Date
          </Text>
          <Text size={12} style={{color: '#FFFFFF'}}>{item.activity_date || '-'}</Text>
        </Block>
        <Block flex={0}>
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)'}}>
            Duration
          </Text>
          <Text size={12} style={{color: '#FFFFFF'}}>{item.duration || '-'}</Text>
        </Block>
      </Block>

      <Block flex={0} row justify="space-between">
        <Block flex={0}>
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)'}}>
            Start
          </Text>
          <Text size={12} style={{color: '#FFFFFF'}}>{item.start_time || '-'}</Text>
        </Block>
        <Block flex={0}>
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)'}}>
            End
          </Text>
          <Text size={12} style={{color: '#FFFFFF'}}>{item.end_time || '-'}</Text>
        </Block>
        <Block flex={0} style={{maxWidth: '42%'}}>
          <Text size={11} style={{color: 'rgba(255,255,255,0.55)'}}>
            Assigned To
          </Text>
          <Text size={12} numberOfLines={1} style={{color: '#FFFFFF'}}>
            {item.assigned_name || item.employee_name || item.supplier_name || '-'}
          </Text>
        </Block>
      </Block>

      <Block flex={0} row marginTop={sizes.sm}>
        <Pressable
          onPress={() => handleView(item.id)}
          style={[styles.actionButton, {backgroundColor: 'rgba(6,182,212,0.22)', borderColor: 'rgba(34,211,238,0.45)', marginRight: sizes.xs}]}>
          <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
          <Text white semibold size={11} marginLeft={4}>
            View
          </Text>
        </Pressable>
        <Pressable
          onPress={() =>
            navigation.navigate(
              'ManualActivityForm' as never,
              {id: item.id, editMode: true} as never,
            )
          }
          style={[styles.actionButton, {backgroundColor: 'rgba(20,184,166,0.22)', borderColor: 'rgba(45,212,191,0.45)'}]}>
          <Ionicons name="create-outline" size={14} color="#FFFFFF" />
          <Text white semibold size={11} marginLeft={4}>
            Edit
          </Text>
        </Pressable>
      </Block>
    </Block>
  );

  const renderDetailRow = (label: string, value?: string | null) => (
    <View style={styles.detailRow}>
      <Text size={11} style={{color: 'rgba(255,255,255,0.55)', marginBottom: 4}}>
        {label}
      </Text>
      <Text size={13} style={{color: '#FFFFFF', lineHeight: 20}}>
        {value && String(value).trim() ? String(value) : '-'}
      </Text>
    </View>
  );

  return (
    <LinearGradient colors={['#0f766e', '#0f3d56', '#1f2937']} style={{flex: 1}}>
    <Block safe flex={1}>
      <Block
        flex={0}
        row
        align="center"
        paddingHorizontal={sizes.sm}
        style={[
          styles.header,
          {
            paddingTop: statusBarHeight + 10,
            paddingBottom: sizes.sm,
            borderBottomColor: 'rgba(255,255,255,0.2)',
            backgroundColor: 'rgba(255,255,255,0.1)',
          },
        ]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.headerBack}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={styles.headerIcon}>
          <Ionicons name="clipboard-outline" size={20} color="#FFFFFF" />
        </View>
        <Block flex={1} marginLeft={10}>
          <Text h5 semibold style={{color: '#FFFFFF'}}>
            Manual Activity List
          </Text>
          <Text size={11} style={{color: 'rgba(255,255,255,0.65)'}}>
            View and edit maintenance entries
          </Text>
        </Block>
        <Pressable
          onPress={() => navigation.navigate('ManualActivityForm' as never)}
          style={[styles.addButton, {backgroundColor: 'rgba(20,184,166,0.22)', borderColor: 'rgba(45,212,191,0.45)'}]}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
        </Pressable>
      </Block>

      <Block flex={0} paddingHorizontal={sizes.sm} marginTop={sizes.sm} marginBottom={sizes.sm}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.sm}
          style={{
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderRadius: 20,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.2)',
          }}>
          <Ionicons name="search" size={18} color="rgba(255,255,255,0.55)" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search department, machine, employee..."
            placeholderTextColor="rgba(255,255,255,0.45)"
            style={{flex: 1, color: '#FFFFFF', paddingVertical: sizes.s, paddingHorizontal: 10}}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.55)" />
            </Pressable>
          ) : null}
        </Block>
      </Block>

      {loading ? (
        <Block flex={1} align="center" justify="center">
          <ActivityIndicator size="large" color="#FFFFFF" />
        </Block>
      ) : rows.length === 0 ? (
        <Block flex={1} align="center" justify="center">
          <Ionicons name="document-text-outline" size={56} color="rgba(255,255,255,0.45)" />
          <Text marginTop={sizes.sm} style={{color: 'rgba(255,255,255,0.65)'}}>
            No manual activities found
          </Text>
        </Block>
      ) : (
        <FlatList
          data={rows}
          renderItem={renderCard}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: sizes.sm,
            paddingBottom: bottomBarHeight + sizes.xl,
          }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchRows(true)} />
          }
        />
      )}
      <Modal
        visible={showViewModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowViewModal(false)}>
        <View style={styles.modalOverlay}>
          <Block
            padding={sizes.sm}
            style={{
              backgroundColor: '#173045',
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.15)',
              maxHeight: '82%',
              paddingBottom: Math.max(bottomBarHeight, sizes.sm) + sizes.sm,
            }}>
            <Block flex={0} row justify="space-between" align="center" marginBottom={sizes.sm}>
              <Text h5 semibold style={{color: '#FFFFFF'}}>
                Manual Activity View
              </Text>
              <Pressable onPress={() => setShowViewModal(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </Pressable>
            </Block>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{paddingBottom: Math.max(bottomBarHeight, sizes.sm) + sizes.sm}}>
              {renderDetailRow('Department', selectedItem?.department_name)}
              {renderDetailRow('Sub Location', selectedItem?.sub_location_name)}
              {renderDetailRow('Machine', selectedItem?.machine_name)}
              {renderDetailRow('Activity Date', selectedItem?.activity_date)}
              {renderDetailRow('Activity Type', selectedItem?.activity_type)}
              {renderDetailRow('Assigned To', selectedItem?.assigned_name || selectedItem?.employee_name || selectedItem?.supplier_name)}
              {renderDetailRow('Issue Type', selectedItem?.issue_type)}
              {renderDetailRow('Actual Problem', selectedItem?.actual_problem)}
              {renderDetailRow('Work Description', selectedItem?.work_description)}
              {renderDetailRow('Material Usage', selectedItem?.material_usage)}
              {renderDetailRow('Start Time', selectedItem?.start_time)}
              {renderDetailRow('End Time', selectedItem?.end_time)}
              {renderDetailRow('Duration', selectedItem?.duration)}
              {renderDetailRow('Remarks', selectedItem?.remarks)}
            </ScrollView>
          </Block>
        </View>
      </Modal>
    </Block>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  headerBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginRight: 10,
  },
  header: {
    borderBottomWidth: 1,
  },
  actionButton: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  editButton: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  detailRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    marginBottom: 10,
  },
});

export default ManualActivityList;

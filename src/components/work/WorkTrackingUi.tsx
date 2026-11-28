import React, {ReactNode} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {useNavigation} from '@react-navigation/native';
import {useAppInsets} from '../../hooks/useAppInsets';
import {WorkTask} from '../../services/employeeWorkService';

export const WORK_COLORS = {
  text: '#FFFFFF',
  muted: 'rgba(255,255,255,0.65)',
  border: 'rgba(255,255,255,0.18)',
  green: '#10B981',
  amber: '#F59E0B',
  red: '#F43F5E',
  cyan: '#22D3EE',
  violet: '#A78BFA',
};

export const WorkScreen = ({
  title,
  subtitle,
  children,
  scroll = true,
  right,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
}) => {
  const navigation = useNavigation<any>();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const content = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        {paddingBottom: bottomBarHeight + 28},
      ]}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, {paddingBottom: bottomBarHeight}]}>
      {children}
    </View>
  );

  return (
    <LinearGradient
      colors={['#35126F', '#172C69', '#162044']}
      style={styles.fill}
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, {paddingTop: statusBarHeight + 12}]}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>{title}</Text>
            {!!subtitle && (
              <Text style={styles.headerSubtitle}>{subtitle}</Text>
            )}
          </View>
          {right || <View style={styles.headerButton} />}
        </View>
        {content}
      </KeyboardAvoidingView>
    </LinearGradient>
  );
};

export const GlassCard = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle | ViewStyle[];
}) => <View style={[styles.card, style]}>{children}</View>;

export const ActionButton = ({
  label,
  icon,
  onPress,
  color = '#4F46E5',
  disabled = false,
  compact = false,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
  compact?: boolean;
}) => (
  <Pressable
    disabled={disabled}
    onPress={onPress}
    style={({pressed}) => [
      styles.actionButton,
      compact && styles.compactButton,
      {backgroundColor: color, opacity: disabled ? 0.45 : pressed ? 0.75 : 1},
    ]}
  >
    {icon && <Ionicons name={icon} size={compact ? 16 : 20} color="#FFFFFF" />}
    <Text style={[styles.actionLabel, compact && {fontSize: 12}]}>{label}</Text>
  </Pressable>
);

export const StatusPill = ({value}: {value?: string | null}) => {
  const status = (value || 'UNKNOWN').toUpperCase();
  const color =
    status.includes('COMPLET') || status === 'APPROVED'
      ? WORK_COLORS.green
      : status.includes('REJECT') || status.includes('CANCEL')
        ? WORK_COLORS.red
        : status.includes('RUN') || status === 'ACTIVE' || status === 'WORK'
          ? WORK_COLORS.cyan
          : WORK_COLORS.amber;
  return (
    <View
      style={[styles.pill, {borderColor: color, backgroundColor: `${color}22`}]}
    >
      <Text style={[styles.pillText, {color}]}>
        {status.replaceAll('_', ' ')}
      </Text>
    </View>
  );
};

export const Field = ({
  label,
  onLight = false,
  ...props
}: {label: string; onLight?: boolean} & React.ComponentProps<
  typeof TextInput
>) => (
  <View style={styles.fieldWrap}>
    <Text style={[styles.label, onLight && styles.labelOnLight]}>{label}</Text>
    <TextInput
      {...props}
      placeholderTextColor="rgba(255,255,255,0.35)"
      style={[styles.input, props.multiline && styles.multiline, props.style]}
    />
  </View>
);

export const ChoiceRow = ({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) => (
  <View style={styles.choiceRow}>
    {options.map((option) => (
      <Pressable
        key={option}
        onPress={() => onChange(option)}
        style={[styles.choice, value === option && styles.choiceActive]}
      >
        <Text
          style={[
            styles.choiceText,
            value === option && styles.choiceTextActive,
          ]}
        >
          {(option || 'ALL').replaceAll('_', ' ')}
        </Text>
      </Pressable>
    ))}
  </View>
);

export const WorkModal = ({
  visible,
  title,
  children,
  footer,
  headerContent,
  fullScreen = false,
  onClose,
}: {
  visible: boolean;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  headerContent?: ReactNode;
  fullScreen?: boolean;
  onClose: () => void;
}) => {
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  return (
    <Modal
      visible={visible}
      transparent={!fullScreen}
      statusBarTranslucent={fullScreen}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={fullScreen ? styles.modalFullOverlay : styles.modalOverlay}
      >
        <View
          style={[
            fullScreen ? styles.modalFullSheet : styles.modalSheet,
            {
              paddingTop: fullScreen ? statusBarHeight + 16 : 14,
              paddingBottom: bottomBarHeight + 22,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <Pressable onPress={onClose} style={styles.modalClose}>
              <Ionicons name="close" size={22} color="#1E293B" />
            </Pressable>
          </View>
          {headerContent}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.modalContent}
          >
            {children}
          </ScrollView>
          {footer && <View style={styles.modalFooter}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const LoadingBlock = () => (
  <View style={styles.loading}>
    <ActivityIndicator color="#FFFFFF" size="large" />
    <Text style={styles.muted}>Loading work details...</Text>
  </View>
);

export const EmptyBlock = ({message}: {message: string}) => (
  <GlassCard style={styles.empty}>
    <Ionicons
      name="checkmark-done-circle-outline"
      size={38}
      color={WORK_COLORS.green}
    />
    <Text style={styles.cardTitle}>{message}</Text>
  </GlassCard>
);

export const formatDuration = (seconds = 0) => {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const taskTitle = (task?: WorkTask | null) =>
  task?.custom_work_name ||
  task?.process_name_snapshot ||
  task?.product_name ||
  task?.job_no ||
  'Work task';

export const styles = StyleSheet.create({
  fill: {flex: 1},
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  headerText: {flex: 1, marginHorizontal: 12},
  headerTitle: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  headerSubtitle: {fontSize: 11, color: WORK_COLORS.muted, marginTop: 2},
  content: {paddingHorizontal: 16, paddingTop: 6},
  card: {
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: WORK_COLORS.border,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  cardTitle: {fontSize: 16, fontWeight: '800', color: '#FFFFFF'},
  muted: {fontSize: 12, color: WORK_COLORS.muted, marginTop: 4},
  actionButton: {
    minHeight: 50,
    borderRadius: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactButton: {minHeight: 38, paddingHorizontal: 12, borderRadius: 11},
  actionLabel: {fontSize: 15, fontWeight: '800', color: '#FFFFFF'},
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  pillText: {fontSize: 9, fontWeight: '900', letterSpacing: 0.4},
  fieldWrap: {marginBottom: 14},
  label: {
    fontSize: 12,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 7,
  },
  labelOnLight: {color: '#334155'},
  input: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: WORK_COLORS.border,
  },
  multiline: {minHeight: 88, paddingTop: 12, textAlignVertical: 'top'},
  choiceRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14},
  choice: {
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 10,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  choiceActive: {backgroundColor: '#4F46E5', borderColor: '#818CF8'},
  choiceText: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.65)',
  },
  choiceTextActive: {color: '#FFFFFF'},
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(4,8,24,0.7)',
  },
  modalFullOverlay: {flex: 1, backgroundColor: '#F8FAFC'},
  modalFullSheet: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 18,
  },
  modalSheet: {
    maxHeight: '86%',
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  modalFooter: {paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0'},
  modalContent: {flexShrink: 1},
  modalHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: 14},
  modalTitle: {flex: 1, fontSize: 19, fontWeight: '900', color: '#172554'},
  modalClose: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loading: {paddingVertical: 80, alignItems: 'center', gap: 10},
  empty: {alignItems: 'center', gap: 8, paddingVertical: 28},
});

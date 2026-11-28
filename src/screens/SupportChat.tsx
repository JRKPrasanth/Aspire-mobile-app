import React from 'react';
import {StyleSheet} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {TawkChatView} from '../components';

export default function SupportChat() {
  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <TawkChatView />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});

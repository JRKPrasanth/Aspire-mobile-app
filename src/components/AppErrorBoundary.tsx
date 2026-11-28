import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';

import Text from './Text';
import CrashBreadcrumbService from '../services/CrashBreadcrumbService';

type Props = {
  children: React.ReactNode;
};

type State = {
  hasError: boolean;
  errorMessage: string | null;
};

class AppErrorBoundary extends React.Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('[AppErrorBoundary] UI crash captured:', error);
    console.error('[AppErrorBoundary] Component stack:', errorInfo.componentStack);
    void CrashBreadcrumbService.add('AppErrorBoundary', 'componentDidCatch', {
      error: error?.message || 'Unknown error',
      stack: errorInfo.componentStack,
    });
  }

  private handleRetry = () => {
    this.setState({
      hasError: false,
      errorMessage: null,
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text h4 semibold style={styles.title}>
            Screen crashed safely
          </Text>
          <Text p style={styles.message}>
            {this.state.errorMessage || 'Unexpected application error'}
          </Text>
          <Text size={12} style={styles.caption}>
            The app stayed signed in. Tap retry to continue.
          </Text>
          <Pressable onPress={this.handleRetry} style={styles.button}>
            <Text semibold style={styles.buttonText}>
              Retry
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#08111F',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 20,
    padding: 20,
  },
  title: {
    color: '#FFFFFF',
    marginBottom: 10,
  },
  message: {
    color: 'rgba(255,255,255,0.82)',
  },
  caption: {
    color: 'rgba(255,255,255,0.6)',
    marginTop: 8,
  },
  button: {
    marginTop: 16,
    alignSelf: 'flex-start',
    backgroundColor: '#F8DE7E',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  buttonText: {
    color: '#08111F',
  },
});

export default AppErrorBoundary;

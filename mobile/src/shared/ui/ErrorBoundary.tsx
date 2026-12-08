/**
 * Catches a crash inside a screen and shows a friendly message instead of a white screen (Task 10).
 * "Dobara try karein" draws the screen again. Data is safe: it is in SQLite, the cart draft too.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles, spacing } from '@/shared/theme';

import { ErrorState } from './StateViews';

type Props = { children: ReactNode; /** Task 16: told about every crash (reporting). */ onError?: (error: Error) => void };
type State = { error: Error | null };

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Screen crashed:', error, info.componentStack);
    try {
      this.props.onError?.(error);
    } catch {
      // reporting must never cause a second crash
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return <CrashView message={this.state.error.message} onRetry={() => this.setState({ error: null })} />;
  }
}

function CrashView({ message, onRetry }: { message: string; onRetry: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.center}>
      <ErrorState
        title="App mein masla aa gaya"
        message={`Aapka data mehfooz hai. ${message ? `(${message})` : ''}`.trim()}
        onRetry={onRetry}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  center: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background },
}));

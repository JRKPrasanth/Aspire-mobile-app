// useApi Hook - For easy API calls in components
import { useState, useCallback } from 'react';
import ApiService from '../services/api';

interface ApiState<T = any> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function useApi<T = any>() {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    loading: false,
    error: null,
  });

  const execute = useCallback(
    async (apiCall: () => Promise<any>) => {
      setState({ data: null, loading: true, error: null });

      try {
        const response = await apiCall();

        if (response.success) {
          setState({ data: response.data, loading: false, error: null });
          return response.data;
        } else {
          setState({ data: null, loading: false, error: response.error || 'Request failed' });
          return null;
        }
      } catch (error: any) {
        setState({ data: null, loading: false, error: error.message || 'Unknown error' });
        return null;
      }
    },
    []
  );

  const reset = useCallback(() => {
    setState({ data: null, loading: false, error: null });
  }, []);

  return {
    ...state,
    execute,
    reset,
  };
}

// Example usage in components:
// const { data, loading, error, execute } = useApi();
// 
// const loadData = async () => {
//   const result = await execute(() => ApiService.get('/endpoint'));
//   if (result) {
//     console.log('Success:', result);
//   }
// };

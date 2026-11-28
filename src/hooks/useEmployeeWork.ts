import {useCallback, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import EmployeeWorkService, {MyWorkData} from '../services/employeeWorkService';

export const useEmployeeWork = () => {
  const [data, setData] = useState<MyWorkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true);
    try {
      setData(await EmployeeWorkService.getMyWork());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => setLoading(false));
    }, [load]),
  );

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      setSaving(true);
      try {
        await action();
        await load(true);
      } finally {
        setSaving(false);
      }
    },
    [load],
  );

  return {data, loading, refreshing, saving, refresh: () => load(true), run};
};

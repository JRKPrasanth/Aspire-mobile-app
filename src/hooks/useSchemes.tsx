import {useCallback, useState} from 'react';
import SchemesService, {
  SchemeDetail,
  SchemeListFilters,
  SchemeListItem,
  SchemeMasterData,
} from '../services/SchemesService';

export const useSchemes = () => {
  const [masters, setMasters] = useState<SchemeMasterData | null>(null);
  const [schemes, setSchemes] = useState<SchemeListItem[]>([]);
  const [selectedScheme, setSelectedScheme] = useState<SchemeDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [mastersLoading, setMastersLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMasters = useCallback(async () => {
    setMastersLoading(true);
    setError(null);

    try {
      const data = await SchemesService.getMasters();
      setMasters(data);
      return data;
    } catch (err: any) {
      const message = err?.message || 'Failed to load schemes masters';
      setError(message);
      throw err;
    } finally {
      setMastersLoading(false);
    }
  }, []);

  const loadSchemes = useCallback(async (filters: SchemeListFilters = {}) => {
    setLoading(true);
    setError(null);

    try {
      const data = await SchemesService.getSchemes(filters);
      setSchemes(data);
      return data;
    } catch (err: any) {
      const message = err?.message || 'Failed to load schemes list';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSchemeDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    setError(null);

    try {
      const data = await SchemesService.getSchemeById(id);
      setSelectedScheme(data);
      return data;
    } catch (err: any) {
      const message = err?.message || 'Failed to load scheme detail';
      setError(message);
      throw err;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const resetSchemeDetail = useCallback(() => {
    setSelectedScheme(null);
  }, []);

  const decideScheme = useCallback(async (id: number, action: 'approve' | 'reject') => {
    setDetailLoading(true);
    setError(null);

    try {
      const data = await SchemesService.decideScheme(id, action);
      return data;
    } catch (err: any) {
      const message = err?.message || 'Failed to update scheme approval';
      setError(message);
      throw err;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  return {
    masters,
    schemes,
    selectedScheme,
    loading,
    mastersLoading,
    detailLoading,
    error,
    loadMasters,
    loadSchemes,
    loadSchemeDetail,
    resetSchemeDetail,
    decideScheme,
  };
};

export default useSchemes;

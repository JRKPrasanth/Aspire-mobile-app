import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import salesMisService, {
  BusinessMisFilterPayload,
  BusinessMisPersonwiseResponse,
  BusinessMisPersonwisePivotRow,
  BusinessMisPersonwiseRow,
  BusinessMisSummary,
  MisMetadata,
  PaginationInfo,
} from '../services/salesMisService';

const PAGE_SIZE = 10;
type BusinessPersonSortBy = 'zone' | 'division' | 'state' | 'product_name' | 'sales_units' | 'manpower' | 'productivity_units_per_person';

export interface UseBusinessMisPersonwiseState {
  metadata: MisMetadata | null;
  summary: BusinessMisSummary | null;
  rows: BusinessMisPersonwiseRow[];
  pivotColumns: string[];
  pivotRows: BusinessMisPersonwisePivotRow[];
  pivotTotals: Record<string, number>;
  pagination: PaginationInfo | null;
  page: number;
  zonesSelected: string[];
  regionsSelected: string[];
  dateSelect: string;
  defaultDateSelect: string;
  search: string;
  sortBy: BusinessPersonSortBy;
  sortOrder: 'asc' | 'desc';
  zones: string[];
  availableRegions: string[];
  minDateSelect: string;
  maxDateSelect: string;
  loading: boolean;
  loadingOptions: boolean;
  loadingReport: boolean;
  error: string | null;
}

interface UseBusinessMisPersonwiseActions {
  setZonesSelected: (zones: string[]) => void;
  setRegionsSelected: (regions: string[]) => void;
  setDateSelect: (date: string) => void;
  setSearch: (search: string) => void;
  setSortBy: (sortBy: BusinessPersonSortBy) => void;
  setSortOrder: (sortOrder: 'asc' | 'desc') => void;
  fetchData: (
    page?: number,
    overrides?: {
      zones?: string[];
      regions?: string[];
      dateSelect?: string;
      search?: string;
      sortBy?: BusinessPersonSortBy;
      sortOrder?: 'asc' | 'desc';
    },
  ) => Promise<void>;
  resetFilters: () => Promise<void>;
}

interface UseBusinessMisPersonwiseReturn
  extends UseBusinessMisPersonwiseState,
    UseBusinessMisPersonwiseActions {}

export const useBusinessMisPersonwise = (): UseBusinessMisPersonwiseReturn => {
  const [metadata, setMetadata] = useState<MisMetadata | null>(null);
  const [summary, setSummary] = useState<BusinessMisSummary | null>(null);
  const [rows, setRows] = useState<BusinessMisPersonwiseRow[]>([]);
  const [pivotColumns, setPivotColumns] = useState<string[]>([]);
  const [pivotRows, setPivotRows] = useState<BusinessMisPersonwisePivotRow[]>([]);
  const [pivotTotals, setPivotTotals] = useState<Record<string, number>>({});
  const [pagination, setPagination] = useState<PaginationInfo | null>(null);
  const [page, setPage] = useState(1);
  const [zonesSelected, setZonesSelected] = useState<string[]>([]);
  const [regionsSelected, setRegionsSelected] = useState<string[]>([]);
  const [dateSelect, setDateSelect] = useState('');
  const [defaultDateSelect, setDefaultDateSelect] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<BusinessPersonSortBy>('sales_units');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [filterOptions, setFilterOptions] = useState<BusinessMisFilterPayload | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingReport, setLoadingReport] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initializedRef = useRef(false);
  const inFlightRef = useRef(false);
  const zonesRef = useRef(zonesSelected);
  const regionsRef = useRef(regionsSelected);
  const dateRef = useRef(dateSelect);
  const defaultDateRef = useRef(defaultDateSelect);
  const searchRef = useRef(search);
  const sortByRef = useRef(sortBy);
  const sortOrderRef = useRef(sortOrder);

  useEffect(() => {
    zonesRef.current = zonesSelected;
  }, [zonesSelected]);

  useEffect(() => {
    regionsRef.current = regionsSelected;
  }, [regionsSelected]);

  useEffect(() => {
    dateRef.current = dateSelect;
  }, [dateSelect]);

  useEffect(() => {
    defaultDateRef.current = defaultDateSelect;
  }, [defaultDateSelect]);

  useEffect(() => {
    searchRef.current = search;
  }, [search]);

  useEffect(() => {
    sortByRef.current = sortBy;
  }, [sortBy]);

  useEffect(() => {
    sortOrderRef.current = sortOrder;
  }, [sortOrder]);

  const fetchData = useCallback(async (nextPage = 1, overrides?: {
    zones?: string[];
    regions?: string[];
    dateSelect?: string;
    search?: string;
    sortBy?: BusinessPersonSortBy;
    sortOrder?: 'asc' | 'desc';
  }) => {
    if (inFlightRef.current) {
      return;
    }

    const nextZones = overrides?.zones ?? zonesRef.current;
    const nextRegions = overrides?.regions ?? regionsRef.current;
    const nextDate = overrides?.dateSelect ?? (dateRef.current || defaultDateRef.current);
    const nextSearch = overrides?.search ?? searchRef.current;
    const nextSortBy = overrides?.sortBy ?? sortByRef.current;
    const nextSortOrder = overrides?.sortOrder ?? sortOrderRef.current;

    inFlightRef.current = true;
    setLoadingReport(true);
    setError(null);

    try {
      const response: BusinessMisPersonwiseResponse = await salesMisService.getBusinessPersonwise({
        zones: nextZones.length > 0 ? nextZones : undefined,
        regions: nextRegions.length > 0 ? nextRegions : undefined,
        date_select: nextDate || undefined,
        page: nextPage,
        per_page: PAGE_SIZE,
        search: nextSearch || undefined,
        sort_by: nextSortBy,
        sort_order: nextSortOrder,
      });

      if (!response.success || !response.data) {
        throw new Error('Failed to fetch Business MIS personwise data');
      }

      setMetadata(response.data.meta);
      setSummary(response.data.summary);
      setRows(response.data.rows || []);
      setPivotColumns(response.data.pivot_columns || []);
      setPivotRows(response.data.pivot_rows || []);
      setPivotTotals(response.data.pivot_totals || {});
      setPagination(response.data.pivot_pagination || response.data.pagination || null);
      setPage((response.data.pivot_pagination || response.data.pagination)?.page || nextPage);
      setDefaultDateSelect(response.data.meta.default_date_select || '');

      if (overrides?.zones !== undefined) {
        setZonesSelected(overrides.zones);
      }

      if (overrides?.regions !== undefined) {
        setRegionsSelected(overrides.regions);
      }

      if (!dateRef.current || overrides?.dateSelect !== undefined) {
        setDateSelect(nextDate || response.data.meta.default_date_select || '');
      }

      if (overrides?.search !== undefined) {
        setSearch(overrides.search);
      }

      if (overrides?.sortBy !== undefined) {
        setSortBy(overrides.sortBy);
      }

      if (overrides?.sortOrder !== undefined) {
        setSortOrder(overrides.sortOrder);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch Business MIS personwise data';
      setError(errorMessage);
    } finally {
      inFlightRef.current = false;
      setLoadingReport(false);
    }
  }, []);

  const resetFilters = useCallback(async () => {
    const resetDate = defaultDateRef.current || filterOptions?.filters.default_date_select || '';
    setZonesSelected([]);
    setRegionsSelected([]);
    setDateSelect(resetDate);
    setSearch('');
    setSortBy('sales_units');
    setSortOrder('desc');
    await fetchData(1, {
      zones: [],
      regions: [],
      dateSelect: resetDate,
      search: '',
      sortBy: 'sales_units',
      sortOrder: 'desc',
    });
  }, [fetchData, filterOptions?.filters.default_date_select]);

  useEffect(() => {
    const bootstrap = async () => {
      if (initializedRef.current) {
        return;
      }

      initializedRef.current = true;
      setLoadingOptions(true);

      try {
        const filters = await salesMisService.getBusinessMisFilters();
        setFilterOptions(filters);
        const initialDate = filters.filters.default_date_select || '';
        setDefaultDateSelect(initialDate);
        setDateSelect(initialDate);
        await fetchData(1, {
          zones: [],
          regions: [],
          dateSelect: initialDate,
        });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to fetch Business MIS filters';
        setError(errorMessage);
        setLoadingReport(false);
      } finally {
        setLoadingOptions(false);
      }
    };

    bootstrap().catch(() => null);
  }, [fetchData]);

  const availableRegions = useMemo(() => {
    if (!filterOptions) {
      return [];
    }

    if (zonesSelected.length === 0) {
      return filterOptions.filters.regions || [];
    }

    const mergedRegions = new Set<string>();
    zonesSelected.forEach(zone => {
      (filterOptions.filters.regions_by_zone?.[zone] || []).forEach(region => {
        mergedRegions.add(region);
      });
    });

    return Array.from(mergedRegions).sort((left, right) => left.localeCompare(right));
  }, [filterOptions, zonesSelected]);

  useEffect(() => {
    setRegionsSelected(currentRegions => currentRegions.filter(region => availableRegions.includes(region)));
  }, [availableRegions]);

  return {
    metadata,
    summary,
    rows,
    pivotColumns,
    pivotRows,
    pivotTotals,
    pagination,
    page,
    zonesSelected,
    regionsSelected,
    dateSelect,
    defaultDateSelect,
    search,
    sortBy,
    sortOrder,
    zones: filterOptions?.filters.zones || [],
    availableRegions,
    minDateSelect: filterOptions?.filters.min_date_select || '',
    maxDateSelect: filterOptions?.filters.max_date_select || '',
    loading: loadingOptions || loadingReport,
    loadingOptions,
    loadingReport,
    error,
    setZonesSelected,
    setRegionsSelected,
    setDateSelect,
    setSearch,
    setSortBy,
    setSortOrder,
    fetchData,
    resetFilters,
  };
};

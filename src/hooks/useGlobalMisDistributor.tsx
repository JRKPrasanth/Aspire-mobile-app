import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import salesMisService, {
  ComparisonRow,
  DistributorwiseResponse,
  GlobalMisFilterPayload,
  MisMetadata,
  MisSummary,
  PaginationInfo,
} from '../services/salesMisService';

const PAGE_SIZE = 10;

type DistributorSortBy = 'state' | 'distributor' | 'previous_sale' | 'current_sale' | 'growth_percent';
type ProductSortBy = 'distributor' | 'product' | 'previous_sale' | 'current_sale' | 'growth_percent';

export interface UseGlobalMisDistributorState {
  metadata: MisMetadata | null;
  summary: MisSummary | null;
  distributorRows: ComparisonRow[];
  distributorPagination: PaginationInfo | null;
  distributorPage: number;
  distributorSearch: string;
  distributorSortBy: DistributorSortBy;
  distributorSortOrder: 'asc' | 'desc';
  productRows: ComparisonRow[];
  productPagination: PaginationInfo | null;
  productPage: number;
  productSearch: string;
  productSortBy: ProductSortBy;
  productSortOrder: 'asc' | 'desc';
  zonesSelected: string[];
  regionsSelected: string[];
  dateSelect: string;
  defaultDateSelect: string;
  zones: string[];
  availableRegions: string[];
  minDateSelect: string;
  maxDateSelect: string;
  loading: boolean;
  loadingOptions: boolean;
  loadingReport: boolean;
  error: string | null;
}

interface UseGlobalMisDistributorActions {
  setZonesSelected: (zones: string[]) => void;
  setRegionsSelected: (regions: string[]) => void;
  setDateSelect: (date: string) => void;
  setDistributorSearch: (search: string) => void;
  setDistributorSortBy: (sortBy: DistributorSortBy) => void;
  setDistributorSortOrder: (sortOrder: 'asc' | 'desc') => void;
  setProductSearch: (search: string) => void;
  setProductSortBy: (sortBy: ProductSortBy) => void;
  setProductSortOrder: (sortOrder: 'asc' | 'desc') => void;
  fetchData: (
    overrides?: {
      zones?: string[];
      regions?: string[];
      dateSelect?: string;
      distributorPage?: number;
      distributorSearch?: string;
      distributorSortBy?: DistributorSortBy;
      distributorSortOrder?: 'asc' | 'desc';
      productPage?: number;
      productSearch?: string;
      productSortBy?: ProductSortBy;
      productSortOrder?: 'asc' | 'desc';
    }
  ) => Promise<void>;
  resetFilters: () => Promise<void>;
}

interface UseGlobalMisDistributorReturn
  extends UseGlobalMisDistributorState,
    UseGlobalMisDistributorActions {}

export const useGlobalMisDistributor = (): UseGlobalMisDistributorReturn => {
  const [metadata, setMetadata] = useState<MisMetadata | null>(null);
  const [summary, setSummary] = useState<MisSummary | null>(null);
  const [distributorRows, setDistributorRows] = useState<ComparisonRow[]>([]);
  const [distributorPagination, setDistributorPagination] = useState<PaginationInfo | null>(null);
  const [distributorPage, setDistributorPage] = useState(1);
  const [distributorSearch, setDistributorSearch] = useState('');
  const [distributorSortBy, setDistributorSortBy] = useState<DistributorSortBy>('current_sale');
  const [distributorSortOrder, setDistributorSortOrder] = useState<'asc' | 'desc'>('desc');
  const [productRows, setProductRows] = useState<ComparisonRow[]>([]);
  const [productPagination, setProductPagination] = useState<PaginationInfo | null>(null);
  const [productPage, setProductPage] = useState(1);
  const [productSearch, setProductSearch] = useState('');
  const [productSortBy, setProductSortBy] = useState<ProductSortBy>('current_sale');
  const [productSortOrder, setProductSortOrder] = useState<'asc' | 'desc'>('desc');

  const [zonesSelected, setZonesSelected] = useState<string[]>([]);
  const [regionsSelected, setRegionsSelected] = useState<string[]>([]);
  const [dateSelect, setDateSelect] = useState('');
  const [defaultDateSelect, setDefaultDateSelect] = useState('');

  const [filterOptions, setFilterOptions] = useState<GlobalMisFilterPayload | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingReport, setLoadingReport] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initializedRef = useRef(false);
  const inFlightRef = useRef(false);
  const zonesRef = useRef(zonesSelected);
  const regionsRef = useRef(regionsSelected);
  const dateRef = useRef(dateSelect);
  const defaultDateRef = useRef(defaultDateSelect);
  const distributorPageRef = useRef(distributorPage);
  const distributorSearchRef = useRef(distributorSearch);
  const distributorSortByRef = useRef(distributorSortBy);
  const distributorSortOrderRef = useRef(distributorSortOrder);
  const productPageRef = useRef(productPage);
  const productSearchRef = useRef(productSearch);
  const productSortByRef = useRef(productSortBy);
  const productSortOrderRef = useRef(productSortOrder);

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
    distributorPageRef.current = distributorPage;
  }, [distributorPage]);

  useEffect(() => {
    distributorSearchRef.current = distributorSearch;
  }, [distributorSearch]);

  useEffect(() => {
    distributorSortByRef.current = distributorSortBy;
  }, [distributorSortBy]);

  useEffect(() => {
    distributorSortOrderRef.current = distributorSortOrder;
  }, [distributorSortOrder]);

  useEffect(() => {
    productPageRef.current = productPage;
  }, [productPage]);

  useEffect(() => {
    productSearchRef.current = productSearch;
  }, [productSearch]);

  useEffect(() => {
    productSortByRef.current = productSortBy;
  }, [productSortBy]);

  useEffect(() => {
    productSortOrderRef.current = productSortOrder;
  }, [productSortOrder]);

  const fetchData = useCallback(async (
    overrides?: {
      zones?: string[];
      regions?: string[];
      dateSelect?: string;
      distributorPage?: number;
      distributorSearch?: string;
      distributorSortBy?: DistributorSortBy;
      distributorSortOrder?: 'asc' | 'desc';
      productPage?: number;
      productSearch?: string;
      productSortBy?: ProductSortBy;
      productSortOrder?: 'asc' | 'desc';
    }
  ) => {
    if (inFlightRef.current) {
      return;
    }

    const nextZones = overrides?.zones ?? zonesRef.current;
    const nextRegions = overrides?.regions ?? regionsRef.current;
    const nextDate = overrides?.dateSelect ?? (dateRef.current || defaultDateRef.current);
    const nextDistributorPage = overrides?.distributorPage ?? distributorPageRef.current;
    const nextDistributorSearch = overrides?.distributorSearch ?? distributorSearchRef.current;
    const nextDistributorSortBy = overrides?.distributorSortBy ?? distributorSortByRef.current;
    const nextDistributorSortOrder = overrides?.distributorSortOrder ?? distributorSortOrderRef.current;
    const nextProductPage = overrides?.productPage ?? productPageRef.current;
    const nextProductSearch = overrides?.productSearch ?? productSearchRef.current;
    const nextProductSortBy = overrides?.productSortBy ?? productSortByRef.current;
    const nextProductSortOrder = overrides?.productSortOrder ?? productSortOrderRef.current;

    inFlightRef.current = true;
    setLoadingReport(true);
    setError(null);

    try {
      const response: DistributorwiseResponse = await salesMisService.getDistributorwise({
        zones: nextZones.length > 0 ? nextZones : undefined,
        regions: nextRegions.length > 0 ? nextRegions : undefined,
        date_select: nextDate || undefined,
        distributor_page: nextDistributorPage,
        distributor_per_page: PAGE_SIZE,
        distributor_search: nextDistributorSearch || undefined,
        distributor_sort_by: nextDistributorSortBy,
        distributor_sort_order: nextDistributorSortOrder,
        product_page: nextProductPage,
        product_per_page: PAGE_SIZE,
        product_search: nextProductSearch || undefined,
        product_sort_by: nextProductSortBy,
        product_sort_order: nextProductSortOrder,
      });

      if (!response.success || !response.data) {
        throw new Error('Failed to fetch distributorwise data');
      }

      setMetadata(response.data.meta);
      setSummary(response.data.summary);
      setDistributorRows(response.data.distributor_rows || []);
      setDistributorPagination(response.data.distributor_pagination || null);
      setDistributorPage(response.data.distributor_pagination?.page || nextDistributorPage);
      setProductRows(response.data.product_rows || []);
      setProductPagination(response.data.product_pagination || null);
      setProductPage(response.data.product_pagination?.page || nextProductPage);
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

      if (overrides?.distributorSearch !== undefined) {
        setDistributorSearch(overrides.distributorSearch);
      }

      if (overrides?.distributorSortBy !== undefined) {
        setDistributorSortBy(overrides.distributorSortBy);
      }

      if (overrides?.distributorSortOrder !== undefined) {
        setDistributorSortOrder(overrides.distributorSortOrder);
      }

      if (overrides?.productSearch !== undefined) {
        setProductSearch(overrides.productSearch);
      }

      if (overrides?.productSortBy !== undefined) {
        setProductSortBy(overrides.productSortBy);
      }

      if (overrides?.productSortOrder !== undefined) {
        setProductSortOrder(overrides.productSortOrder);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch distributorwise data';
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
    setDistributorSearch('');
    setDistributorSortBy('current_sale');
    setDistributorSortOrder('desc');
    setProductSearch('');
    setProductSortBy('current_sale');
    setProductSortOrder('desc');
    await fetchData({
      zones: [],
      regions: [],
      dateSelect: resetDate,
      distributorPage: 1,
      distributorSearch: '',
      distributorSortBy: 'current_sale',
      distributorSortOrder: 'desc',
      productPage: 1,
      productSearch: '',
      productSortBy: 'current_sale',
      productSortOrder: 'desc',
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
        const filters = await salesMisService.getGlobalMisFilters();
        setFilterOptions(filters);
        const initialDate = filters.filters.default_date_select || '';
        setDefaultDateSelect(initialDate);
        setDateSelect(initialDate);
        await fetchData({
          zones: [],
          regions: [],
          dateSelect: initialDate,
          distributorPage: 1,
          productPage: 1,
        });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to fetch Global MIS filters';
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
    distributorRows,
    distributorPagination,
    distributorPage,
    distributorSearch,
    distributorSortBy,
    distributorSortOrder,
    productRows,
    productPagination,
    productPage,
    productSearch,
    productSortBy,
    productSortOrder,
    zonesSelected,
    regionsSelected,
    dateSelect,
    defaultDateSelect,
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
    setDistributorSearch,
    setDistributorSortBy,
    setDistributorSortOrder,
    setProductSearch,
    setProductSortBy,
    setProductSortOrder,
    fetchData,
    resetFilters,
  };
};

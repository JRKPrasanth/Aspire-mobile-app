/**
 * SupplierSelector.tsx
 * 
 * Component for selecting supplier and loading all related details
 * Uses consolidated API endpoint for optimal performance
 * 
 * Features:
 * - Supplier selection with search
 * - Auto-population of supplier sites, payment terms, delivery terms, etc.
 * - Supplier site selection with address display
 * - Default values from supplier settings
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Alert,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { TextInput } from 'react-native-gesture-handler';

import PurchaseQuoteService, {
  Supplier,
  ComprehensiveSupplierDetails,
  SupplierSite,
} from '../services/PurchaseQuoteService';
import { Block, Button } from '../components';
import { useTheme } from '../hooks';

interface SupplierSelectorProps {
  onSupplierSelect: (details: ComprehensiveSupplierDetails) => void;
  onSiteSelect?: (site: SupplierSite) => void;
}

const SupplierSelector: React.FC<SupplierSelectorProps> = ({
  onSupplierSelect,
  onSiteSelect,
}) => {
  const { colors, sizes } = useTheme();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [filteredSuppliers, setFilteredSuppliers] = useState<Supplier[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierDetails, setSupplierDetails] =
    useState<ComprehensiveSupplierDetails | null>(null);
  const [selectedSite, setSelectedSite] = useState<SupplierSite | null>(null);

  const [searchText, setSearchText] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Load all suppliers on component mount
   */
  useEffect(() => {
    loadSuppliers();
  }, []);

  /**
   * Load suppliers from API
   */
  const loadSuppliers = async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await PurchaseQuoteService.getSuppliers();
      setSuppliers(data);
      setFilteredSuppliers(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load suppliers');
      Alert.alert('Error', 'Failed to load suppliers. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Filter suppliers based on search text
   */
  const handleSupplierSearch = (text: string) => {
    setSearchText(text);

    if (text.trim() === '') {
      setFilteredSuppliers(suppliers);
    } else {
      const filtered = suppliers.filter(
        (supplier) =>
          supplier.supplier_name.toLowerCase().includes(text.toLowerCase()) ||
          supplier.supplier_number.toLowerCase().includes(text.toLowerCase())
      );
      setFilteredSuppliers(filtered);
    }
  };

  /**
   * Handle supplier selection - Load comprehensive details
   */
  const handleSupplierSelect = async (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setShowSupplierDropdown(false);
    setSearchText(supplier.supplier_name);
    setLoading(true);
    setError(null);

    try {
      const details =
        await PurchaseQuoteService.getComprehensiveSupplierDetails(
          supplier.supplier_id
        );

      setSupplierDetails(details);

      // Auto-select primary site if available
      if (details.primary_site) {
        setSelectedSite(details.primary_site);
        if (onSiteSelect) {
          onSiteSelect(details.primary_site);
        }
      }

      // Notify parent component
      onSupplierSelect(details);
    } catch (err: any) {
      setError(err.message || 'Failed to load supplier details');
      Alert.alert('Error', 'Failed to load supplier details. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handle supplier site selection
   */
  const handleSiteSelect = (site: SupplierSite) => {
    setSelectedSite(site);
    if (onSiteSelect) {
      onSiteSelect(site);
    }
  };

  /**
   * Render supplier dropdown item
   */
  const renderSupplierItem = ({ item }: { item: Supplier }) => (
    <TouchableOpacity
      style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
      onPress={() => handleSupplierSelect(item)}>
      <Text style={styles.dropdownItemText}>{item.supplier_name}</Text>
      <Text style={styles.dropdownItemSubtext}>{item.supplier_number}</Text>
    </TouchableOpacity>
  );

  /**
   * Render supplier sites
   */
  const renderSupplierSites = () => {
    if (!supplierDetails || !supplierDetails.sites) {
      return null;
    }

    return (
      <View style={styles.sitesContainer}>
        <Text style={[styles.label, { color: colors.text }]}>
          Supplier Sites
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.sitesScroll}>
          {supplierDetails.sites.map((site) => (
            <TouchableOpacity
              key={site.supplier_site_id}
              style={[
                styles.siteCard,
                {
                  backgroundColor:
                    selectedSite?.supplier_site_id === site.supplier_site_id
                      ? colors.primary
                      : colors.card,
                  borderColor: colors.border,
                },
              ]}
              onPress={() => handleSiteSelect(site)}>
              <Text
                style={[
                  styles.siteCardText,
                  {
                    color:
                      selectedSite?.supplier_site_id === site.supplier_site_id
                        ? '#fff'
                        : colors.text,
                  },
                ]}>
                {site.supplier_site_name}
              </Text>
              <Text
                style={[
                  styles.siteCardSubtext,
                  {
                    color:
                      selectedSite?.supplier_site_id === site.supplier_site_id
                        ? '#fff'
                        : colors.gray,
                  },
                ]}>
                {site.supplier_site_number}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  /**
   * Render supplier defaults (auto-filled from supplier)
   */
  const renderSupplierDefaults = () => {
    if (!supplierDetails) {
      return null;
    }

    return (
      <View style={styles.defaultsContainer}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Default Settings (Auto-filled)
        </Text>

        {supplierDetails.supplier.default_payment_terms_id && (
          <View style={styles.defaultItem}>
            <Text style={[styles.defaultLabel, { color: colors.gray }]}>
              Payment Terms
            </Text>
            <Text style={[styles.defaultValue, { color: colors.text }]}>
              {supplierDetails.payment_terms.find(
                (t) =>
                  t.payment_terms_id ===
                  supplierDetails.supplier.default_payment_terms_id
              )?.payment_terms_name || 'Not set'}
            </Text>
          </View>
        )}

        {supplierDetails.supplier.default_payment_method_id && (
          <View style={styles.defaultItem}>
            <Text style={[styles.defaultLabel, { color: colors.gray }]}>
              Payment Method
            </Text>
            <Text style={[styles.defaultValue, { color: colors.text }]}>
              {supplierDetails.payment_methods.find(
                (m) =>
                  m.payment_methods_id ===
                  supplierDetails.supplier.default_payment_method_id
              )?.payment_methods_name || 'Not set'}
            </Text>
          </View>
        )}

        {supplierDetails.supplier.delivery_terms_id && (
          <View style={styles.defaultItem}>
            <Text style={[styles.defaultLabel, { color: colors.gray }]}>
              Delivery Terms
            </Text>
            <Text style={[styles.defaultValue, { color: colors.text }]}>
              {supplierDetails.delivery_terms.find(
                (t) =>
                  t.delivery_terms_id ===
                  supplierDetails.supplier.delivery_terms_id
              )?.delivery_terms_name || 'Not set'}
            </Text>
          </View>
        )}

        {supplierDetails.supplier.insurance_term_id && (
          <View style={styles.defaultItem}>
            <Text style={[styles.defaultLabel, { color: colors.gray }]}>
              Insurance
            </Text>
            <Text style={[styles.defaultValue, { color: colors.text }]}>
              {supplierDetails.insurance_terms.find(
                (t) =>
                  t.insurance_term_id ===
                  supplierDetails.supplier.insurance_term_id
              )?.insurance_term_name || 'Not set'}
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <Block>
      {/* Loading Indicator */}
      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.text }]}>
            Loading supplier details...
          </Text>
        </View>
      )}

      {/* Error Message */}
      {error && (
        <View
          style={[styles.errorContainer, { backgroundColor: colors.danger }]}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
        </View>
      )}

      {/* Supplier Search Input */}
      <View style={styles.inputContainer}>
        <Text style={[styles.label, { color: colors.text }]}>
          Select Supplier *
        </Text>
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: colors.card,
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
          placeholder="Search supplier..."
          placeholderTextColor={colors.gray}
          value={searchText}
          onChangeText={handleSupplierSearch}
          onFocus={() => setShowSupplierDropdown(true)}
          editable={!loading}
        />
      </View>

      {/* Supplier Dropdown */}
      {showSupplierDropdown && filteredSuppliers.length > 0 && (
        <View
          style={[
            styles.dropdown,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}>
          <FlatList
            data={filteredSuppliers}
            renderItem={renderSupplierItem}
            keyExtractor={(item) => item.supplier_id.toString()}
            scrollEnabled={true}
            nestedScrollEnabled={true}
            style={styles.dropdownList}
          />
        </View>
      )}

      {/* Supplier Sites */}
      {selectedSupplier && renderSupplierSites()}

      {/* Supplier Defaults */}
      {selectedSupplier && renderSupplierDefaults()}

      {/* Selected Supplier Info */}
      {selectedSupplier && (
        <View
          style={[
            styles.selectedSupplierCard,
            { backgroundColor: colors.card, borderColor: colors.primary },
          ]}>
          <Text style={[styles.selectedSupplierName, { color: colors.text }]}>
            ✓ {selectedSupplier.supplier_name}
          </Text>
          <Text style={[styles.selectedSupplierNumber, { color: colors.gray }]}>
            {selectedSupplier.supplier_number}
          </Text>
        </View>
      )}
    </Block>
  );
};

const styles = StyleSheet.create({
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  dropdown: {
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 16,
    maxHeight: 250,
  },
  dropdownList: {
    maxHeight: 250,
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  dropdownItemText: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
  dropdownItemSubtext: {
    fontSize: 12,
    opacity: 0.6,
  },
  sitesContainer: {
    marginBottom: 16,
  },
  sitesScroll: {
    maxHeight: 100,
  },
  siteCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginRight: 12,
    minWidth: 140,
    alignItems: 'center',
  },
  siteCardText: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 4,
  },
  siteCardSubtext: {
    fontSize: 11,
  },
  defaultsContainer: {
    marginBottom: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
  },
  defaultItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  defaultLabel: {
    fontSize: 12,
  },
  defaultValue: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  selectedSupplierCard: {
    borderWidth: 2,
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
  },
  selectedSupplierName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  selectedSupplierNumber: {
    fontSize: 12,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  errorContainer: {
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '500',
  },
});

export default SupplierSelector;

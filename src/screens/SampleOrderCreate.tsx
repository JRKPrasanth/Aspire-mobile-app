import React, {useState, useCallback, useRef} from 'react';
import {
  Pressable,
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import {formatDateAPI, formatDateDisplay, getTodayDate, getDateFromToday} from '../config/dateUtils';

interface Product {
  product_id: number;
  product_code: string;
  concatenated_product: string;
  uom_code: string;
  unit_price: number;
  std_price: number;
  defalut_hsn_code: string;
}

interface OrderLine {
  product_id: number;
  product_code: string;
  product_name: string;
  qty: number;
  uom_code: string;
  tax_group_id: number;
}

interface Address {
  street_address?: string;
  flat_no?: string;
  street?: string;
  locality?: string;
  postal_code?: number;
  city?: {
    city_id: number;
    city_name: string;
  };
  state?: {
    state_id: number;
    state_name: string;
    state_code: string;
  };
  country?: {
    country_id?: number;
    country_name?: string;
  };
}

interface EmployeeAddressResponse {
  status: boolean;
  employee_id: string;
  current_address: Address;
  permanent_address: Address;
  same_address?: string;
}

const SampleOrderCreate = () => {
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();
  const scrollViewRef = useRef<ScrollView | null>(null);
  // Synchronous in-flight guard — prevents duplicate submissions on fast double-tap
  // useState is async (batched re-render); useRef updates take effect immediately in JS
  const isSubmittingRef = useRef(false);

  // States
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderDate, setOrderDate] = useState<Date>(getTodayDate());
  const [deliveryDate, setDeliveryDate] = useState<Date>(getDateFromToday(7));
  const [showOrderDatePicker, setShowOrderDatePicker] = useState(false);
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);
  const [orderLines, setOrderLines] = useState<OrderLine[]>([]);
  
  // Product Selection States
  const [showProductModal, setShowProductModal] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<number>>(new Set());

  // Address States
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [addressData, setAddressData] = useState<EmployeeAddressResponse | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);

  // Load products when modal opens
  const handleOpenProductModal = () => {
    setShowProductModal(true);
    if (products.length === 0) {
      fetchProducts();
    }
  };

  const fetchEmployeeAddress = async () => {
    setAddressLoading(true);
    try {
      console.log('[Sample Order] Fetching employee address...');
      const response = (await ApiService.get('/employee/152/address')) as any;
      
      console.log('[Sample Order] Address response:', response);

      // API wraps data in response.data
      const addressData = response.data || response;
      
      if (addressData.status && addressData.current_address) {
        setAddressData(addressData);
      } else {
        Alert.alert('Error', 'Failed to load employee address');
      }
    } catch (error: any) {
      console.error('[Sample Order] Error fetching address:', error.message);
      Alert.alert('Error', error.message || 'Failed to load employee address');
    } finally {
      setAddressLoading(false);
    }
  };

  const handleOpenAddressModal = () => {
    setShowAddressModal(true);
    if (!addressData) {
      fetchEmployeeAddress();
    }
  };

  const formatAddress = (address: Address | undefined) => {
    if (!address) return 'No address found';
    
    const parts = [];
    if (address.flat_no) parts.push(address.flat_no);
    if (address.street) parts.push(address.street);
    if (address.street_address) parts.push(address.street_address);
    if (address.locality) parts.push(address.locality);
    if (address.city?.city_name) parts.push(address.city.city_name);
    if (address.state?.state_name) parts.push(address.state.state_name);
    if (address.postal_code) parts.push(address.postal_code.toString());
    
    return parts.filter(p => p).join(', ');
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      console.log('[Sample Order] Fetching sample products...');
      const response = (await ApiService.get('/sales/sample-products')) as any;
      
      console.log('[Sample Order] Full response:', JSON.stringify(response, null, 2));
      console.log('[Sample Order] Response data:', response.data);

      if (response.success && response.data && Array.isArray(response.data.products)) {
        setProducts(response.data.products);
        console.log('[Sample Order] Products loaded successfully:', response.data.products.length);
      } else {
        console.error('[Sample Order] Failed to load products:', response.message);
        Alert.alert('Error', response.message || 'Failed to load products');
      }
    } catch (error: any) {
      console.error('[Sample Order] Error fetching products:', error.message);
      Alert.alert('Error', error.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const handleOrderDateChange = (event: any, selectedDate?: Date) => {
    setShowOrderDatePicker(false);
    if (selectedDate) {
      setOrderDate(selectedDate);
    }
  };

  const handleDeliveryDateChange = (event: any, selectedDate?: Date) => {
    setShowDeliveryDatePicker(false);
    if (selectedDate) {
      setDeliveryDate(selectedDate);
    }
  };

  const toggleProductSelection = (productId: number) => {
    const newSelected = new Set(selectedProductIds);
    if (newSelected.has(productId)) {
      newSelected.delete(productId);
    } else {
      newSelected.add(productId);
    }
    setSelectedProductIds(newSelected);
  };

  const fetchSampleProductTaxGroupId = async (productId: number): Promise<number> => {
    try {
      const response = (await ApiService.get(`/sales/sample-products/${productId}/tax-details`)) as any;
      const taxDetails = response?.data?.data?.tax_details || [];

      if (Array.isArray(taxDetails) && taxDetails.length > 0) {
        const taxGroupId = Number(taxDetails[0]?.tax_group_id || 0);
        console.log('[Sample Order] Sample tax resolved', {product_id: productId, tax_group_id: taxGroupId});
        return taxGroupId;
      }
    } catch (error: any) {
      console.warn('[Sample Order] Sample tax fetch failed', {
        product_id: productId,
        message: error?.message,
      });
    }

    return 0;
  };

  const addSelectedProductsToOrder = async () => {
    if (selectedProductIds.size === 0) {
      Alert.alert('Warning', 'Please select at least one product');
      return;
    }

    console.log('[Sample Order] Adding', selectedProductIds.size, 'products to order');
    
    const updatedLines = [...orderLines];
    const selectedIds = Array.from(selectedProductIds);
    const taxGroupMap = new Map<number, number>();

    setLoading(true);
    try {
      const taxResults = await Promise.all(
        selectedIds.map(async productId => ({
          productId,
          taxGroupId: await fetchSampleProductTaxGroupId(productId),
        })),
      );

      taxResults.forEach(({productId, taxGroupId}) => {
        taxGroupMap.set(productId, taxGroupId);
      });
    } finally {
      setLoading(false);
    }

    selectedIds.forEach(productId => {
      const product = products.find(p => p.product_id === productId);
      if (!product) return;

      // Check if product already exists in order
      const existingIndex = updatedLines.findIndex(line => line.product_id === product.product_id);
      
      if (existingIndex >= 0) {
        // Increase quantity if already exists
        updatedLines[existingIndex].qty += 1;
        if (!updatedLines[existingIndex].tax_group_id) {
          updatedLines[existingIndex].tax_group_id = taxGroupMap.get(product.product_id) || 0;
        }
      } else {
        // Add new line
        const newLine: OrderLine = {
          product_id: product.product_id,
          product_code: product.product_code,
          product_name: product.concatenated_product,
          qty: 1,
          uom_code: product.uom_code || 'EA',
          tax_group_id: taxGroupMap.get(product.product_id) || 0,
        };
        updatedLines.push(newLine);
      }
    });

    setOrderLines(updatedLines);
    setSelectedProductIds(new Set());
    setShowProductModal(false);
    setProductSearch('');

    console.log('[Sample Order] Products added successfully. Total lines:', updatedLines.length);
  };

  const updateLineQty = (index: number, qtyText: string) => {
    const qty = parseInt(qtyText) || 0;
    if (qty < 0) return;

    const updated = [...orderLines];
    updated[index].qty = qty;
    setOrderLines(updated);
  };

  const removeLine = (index: number) => {
    const updated = orderLines.filter((_, i) => i !== index);
    setOrderLines(updated);
  };

  const validateOrder = () => {
    if (orderLines.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one product');
      return false;
    }

    const invalidLines = orderLines.filter(line => line.qty <= 0);
    if (invalidLines.length > 0) {
      Alert.alert('Validation Error', 'All products must have quantity greater than 0');
      return false;
    }

    return true;
  };

  const submitOrder = async () => {
    // Synchronous ref guard fires before React re-renders — blocks a second tap
    if (isSubmittingRef.current) {
      console.warn('[Sample Order] Already submitting, ignoring duplicate tap');
      return;
    }
    isSubmittingRef.current = true;

    setSubmitting(true);

    if (!validateOrder()) {
      isSubmittingRef.current = false;
      setSubmitting(false);
      return;
    }

    try {
      console.log('[Sample Order] Submitting order...', {
        order_date: formatDateAPI(orderDate),
        delivery_date: formatDateAPI(deliveryDate),
        lines: orderLines.length,
        total_qty: orderLines.reduce((sum, line) => sum + line.qty, 0),
      });

      const payload = {
        order_date: formatDateAPI(orderDate),
        delivery_date: formatDateAPI(deliveryDate),
        so_lines: orderLines.map((line, index) => ({
          product_id: line.product_id,
          qty: line.qty,
          line_no: index + 1,
          delivery_date: formatDateAPI(deliveryDate),
          amount: 0,
          tax_amount: 0,
          discount_amount: 0,
          tax_group_id: line.tax_group_id || 0,
        })),
      };

      const response = await ApiService.post('/sales/sample-orders', payload);

      console.log('[Sample Order] Submit response:', response);

      if (response.message === 'Sales order created succesfully' || response.success) {
        Alert.alert(
          'Success',
          'Sample order created successfully',
          [
            {
              text: 'OK',
              onPress: () => {
                setOrderLines([]);
                setOrderDate(getTodayDate());
                setDeliveryDate(getDateFromToday(7));
                navigation.goBack();
              },
            },
          ]
        );
      } else {
        Alert.alert('Error', response.message || 'Failed to create sample order');
      }
    } catch (error: any) {
      console.error('[Sample Order] Submit error:', error.message);
      Alert.alert('Error', error.message || 'Failed to create sample order');
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
  };

  const filteredProducts = productSearch.trim()
    ? products.filter(p =>
        p.concatenated_product.toLowerCase().includes(productSearch.toLowerCase()) ||
        p.product_code.toLowerCase().includes(productSearch.toLowerCase())
      )
    : products;

  const calculateTotals = () => {
    const totalQty = orderLines.reduce((sum, line) => sum + line.qty, 0);
    const totalProducts = orderLines.length;
    return {totalQty, totalProducts};
  };

  const {totalQty, totalProducts} = calculateTotals();

  return (
    <KeyboardAvoidingView
      style={{flex: 1}}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Block safe marginTop={sizes.md}>
        <Block
          scroll
          scrollViewRef={scrollViewRef as any}
          keyboardShouldPersistTaps="handled"
          paddingHorizontal={sizes.s}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: 300}}>
          {/* Header */}
          <Block flex={0} style={{zIndex: 0}}>
            <Block flex={0} row align="center" justify="space-between">
              <Text h5 semibold marginBottom={sizes.s}>
                Create Sample Order
              </Text>
              <Pressable onPress={handleOpenAddressModal}>
                <Ionicons name="information-circle-outline" size={24} color={colors.primary} />
              </Pressable>
            </Block>
          </Block>

          {/* Order Date */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Order Date
            </Text>
            <Pressable
              onPress={() => setShowOrderDatePicker(true)}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                padding: 8,
              }}>
              <Text size={12}>{formatDateDisplay(orderDate)}</Text>
            </Pressable>

            {showOrderDatePicker && (
              <DateTimePicker
                value={orderDate}
                mode="date"
                display="default"
                minimumDate={getTodayDate()}
                onChange={handleOrderDateChange}
              />
            )}
          </Block>

          {/* Delivery Date */}
          <Block flex={0} marginTop={sizes.s}>
            <Text p size={12} semibold marginBottom={sizes.xs}>
              Delivery Date
            </Text>
            <Pressable
              onPress={() => setShowDeliveryDatePicker(true)}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                padding: 8,
              }}>
              <Text size={12}>{formatDateDisplay(deliveryDate)}</Text>
            </Pressable>

            {showDeliveryDatePicker && (
              <DateTimePicker
                value={deliveryDate}
                mode="date"
                display="default"
                minimumDate={getTodayDate()}
                onChange={handleDeliveryDateChange}
              />
            )}
          </Block>

          {/* Product Lines */}
          <Block flex={0} marginTop={sizes.s}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.s}>
              <Text p size={12} semibold>
                Products
              </Text>
              <Button
                flex={0}
                gradient={gradients.primary}
                onPress={handleOpenProductModal}
                disabled={loading}>
                <Block flex={0} row align="center" paddingHorizontal={sizes.s}>
                  <Ionicons name="add" size={16} color={colors.white} />
                  <Text white semibold size={12} marginLeft={4}>
                    Add Products
                  </Text>
                </Block>
              </Button>
            </Block>

            {/* Order Lines */}
            {orderLines.length === 0 ? (
              <Block
                flex={0}
                align="center"
                justify="center"
                padding={sizes.sm}
                style={{
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.gray,
                  borderRadius: sizes.inputRadius,
                  minHeight: 100,
                }}>
                <Ionicons name="cube-outline" size={32} color={colors.gray} />
                <Text gray size={12} marginTop={sizes.xs}>
                  No products added
                </Text>
              </Block>
            ) : (
              orderLines.map((line, index) => (
                <Block
                  key={index}
                  flex={0}
                  marginBottom={sizes.s}
                  padding={sizes.s}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: sizes.inputRadius,
                  }}>
                  <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.xs}>
                    <Block flex={1}>
                      <Text semibold size={12} numberOfLines={1}>
                        {line.product_name}
                      </Text>
                      <Text gray size={11}>
                        Code: {line.product_code}
                      </Text>
                    </Block>
                    <Block flex={0} row align="center" marginLeft={sizes.s}>
                      <Block flex={0} marginRight={sizes.sm}>
                        <Text size={11} gray marginBottom={4}>
                          Qty
                        </Text>
                        <Input
                          placeholder="Qty"
                          keyboardType="numeric"
                          value={line.qty.toString()}
                          onChangeText={(text) => updateLineQty(index, text)}
                          style={{width: 70, minHeight: 10, paddingHorizontal: 8, fontSize: 14}}
                        />
                      </Block>
                      <Pressable onPress={() => removeLine(index)} style={{marginTop: sizes.sm}}>
                        <Ionicons name="close-circle" size={23} color={colors.danger} />
                      </Pressable>
                    </Block>
                  </Block>
                </Block>
              ))
            )}

            {/* Summary */}
            {orderLines.length > 0 && (
              <Block
                flex={0}
                padding={sizes.s}
                marginTop={sizes.s}
                style={{
                  borderWidth: 1,
                  borderColor: colors.primary,
                  borderRadius: sizes.inputRadius,
                  backgroundColor: String(colors.primary) + '10',
                }}>
                <Block flex={0} row justify="space-between" marginBottom={4}>
                  <Text gray size={12}>
                    Total Products:
                  </Text>
                  <Text semibold size={12}>
                    {totalProducts}
                  </Text>
                </Block>
                <Block flex={0} row justify="space-between">
                  <Text gray size={12}>
                    Total Quantity:
                  </Text>
                  <Text semibold size={12} primary>
                    {totalQty}
                  </Text>
                </Block>
              </Block>
            )}
          </Block>

          {/* Submit Button */}
          {orderLines.length > 0 && (
            <Button
              primary
              marginTop={sizes.s}
              marginHorizontal={0}
              onPress={submitOrder}
              disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text white semibold>
                  Submit Sample Order
                </Text>
              )}
            </Button>
          )}

          {loading && (
            <Block flex={0} marginTop={sizes.sm} align="center">
              <ActivityIndicator size="large" color={colors.primary} />
            </Block>
          )}
        </Block>
      </Block>

      {/* Product Picker Modal */}
      <Modal visible={showProductModal} animationType="slide" transparent={true}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{flex: 1}}>
          <Block flex={1} color="rgba(0,0,0,0.5)" justify="flex-end">
            <Block
              flex={0.9}
              white
              padding={sizes.sm}
              style={{
                borderTopLeftRadius: sizes.cardRadius,
                borderTopRightRadius: sizes.cardRadius,
              }}>
              <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
                <Text h5 semibold>
                  Select Products ({selectedProductIds.size} selected)
                </Text>
                <Pressable onPress={() => setShowProductModal(false)}>
                  <Ionicons name="close" size={20} color={colors.text} />
                </Pressable>
              </Block>

              {/* Search Input */}
              <Block flex={0} marginBottom={sizes.sm}>
                <Input
                  placeholder="Search product..."
                  value={productSearch}
                  onChangeText={setProductSearch}
                  style={{minHeight: 48, paddingHorizontal: sizes.s, fontSize: 14}}
                />
              </Block>

              {/* Product List - Use FlatList for virtualization */}
              <FlatList
                data={filteredProducts}
                keyExtractor={(item) => item.product_id.toString()}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
                initialNumToRender={20}
                maxToRenderPerBatch={20}
                windowSize={10}
                removeClippedSubviews={true}
                renderItem={({item}) => (
                  <Pressable
                    onPress={() => toggleProductSelection(item.product_id)}
                    style={{
                      padding: sizes.s,
                      borderBottomWidth: 1,
                      borderBottomColor: String(colors.gray) + '20',
                      backgroundColor: selectedProductIds.has(item.product_id)
                        ? String(colors.primary) + '10'
                        : 'transparent',
                    }}>
                    <Block flex={0} row align="center">
                      <Block flex={0} marginRight={sizes.s}>
                        <Ionicons
                          name={selectedProductIds.has(item.product_id) ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={selectedProductIds.has(item.product_id) ? colors.primary : colors.gray}
                        />
                      </Block>
                      <Block flex={1}>
                        <Text semibold size={12}>
                          {item.concatenated_product}
                        </Text>
                        <Text size={11} gray marginTop={2}>
                          Code: {item.product_code} | UOM: {item.uom_code}
                        </Text>
                      </Block>
                    </Block>
                  </Pressable>
                )}
                ListEmptyComponent={
                  <Block flex={0} align="center" justify="center" marginTop={sizes.xxl}>
                    <Ionicons name="search-outline" size={48} color={colors.gray} />
                    <Text gray marginTop={sizes.sm}>
                      {productSearch ? 'No products found' : loading ? 'Loading products...' : 'No products available'}
                    </Text>
                  </Block>
                }
              />

              {/* Add Button */}
              <Block
                flex={0}
                marginTop={sizes.sm}
                style={{
                  borderTopWidth: 1,
                  borderTopColor: String(colors.gray) + '20',
                  paddingTop: sizes.sm,
                }}>
                <Button
                  gradient={gradients.primary}
                  onPress={addSelectedProductsToOrder}
                  marginBottom={sizes.xl}
                  disabled={selectedProductIds.size === 0}>
                  <Text white semibold>
                    Add {selectedProductIds.size} Product{selectedProductIds.size !== 1 ? 's' : ''}
                  </Text>
                </Button>
              </Block>
            </Block>
          </Block>
        </KeyboardAvoidingView>
      </Modal>

      {/* Address Modal */}
      <Modal visible={showAddressModal} animationType="fade" transparent={true}>
        <Block flex={1} color="rgba(0,0,0,0.5)" justify="center" align="center">
          <Block
            flex={0}
            white
            padding={sizes.sm}
            marginHorizontal={sizes.sm}
            style={{
              borderRadius: sizes.cardRadius,
              maxWidth: '90%',
            }}>
            <Block flex={0} row align="center" justify="space-between" marginBottom={sizes.sm}>
              <Text h5 semibold>
                Your Address
              </Text>
              <Pressable onPress={() => setShowAddressModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </Block>

            {addressLoading ? (
              <Block flex={0} align="center" justify="center" padding={sizes.sm}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text gray marginTop={sizes.sm}>
                  Loading address...
                </Text>
              </Block>
            ) : addressData ? (
              <Block flex={0}>
                {/* Current Address */}
                <Block flex={0} marginBottom={sizes.sm}>
                  <Text p semibold marginBottom={sizes.xs}>
                    Current Address:
                  </Text>
                  <Block
                    flex={0}
                    padding={sizes.s}
                    style={{
                      backgroundColor: String(colors.primary) + '10',
                      borderRadius: sizes.inputRadius,
                      borderLeftWidth: 3,
                      borderLeftColor: colors.primary,
                    }}>
                    {addressData.current_address?.flat_no && (
                      <Text gray size={12} marginBottom={4}>
                        <Text semibold>Flat/House No: </Text>
                        {addressData.current_address.flat_no}
                      </Text>
                    )}
                    {addressData.current_address?.street && (
                      <Text gray size={12} marginBottom={4}>
                        <Text semibold>Street: </Text>
                        {addressData.current_address.street}
                      </Text>
                    )}
                    {addressData.current_address?.street_address && (
                      <Text gray size={12} marginBottom={4}>
                        <Text semibold>Address: </Text>
                        {addressData.current_address.street_address}
                      </Text>
                    )}
                    {addressData.current_address?.city?.city_name && (
                      <Text gray size={12} marginBottom={4}>
                        <Text semibold>City: </Text>
                        {addressData.current_address.city.city_name}
                      </Text>
                    )}
                    {addressData.current_address?.state?.state_name && (
                      <Text gray size={12} marginBottom={4}>
                        <Text semibold>State: </Text>
                        {addressData.current_address.state.state_name}
                      </Text>
                    )}
                    {addressData.current_address?.postal_code && (
                      <Text gray size={12}>
                        <Text semibold>Postal Code: </Text>
                        {addressData.current_address.postal_code}
                      </Text>
                    )}
                  </Block>
                </Block>

                {/* Permanent Address (if different) */}
                {addressData.same_address !== 'on' && (
                  <Block flex={0} marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>
                      Permanent Address:
                    </Text>
                    <Block
                      flex={0}
                      padding={sizes.s}
                      style={{
                        backgroundColor: String(colors.warning) + '10',
                        borderRadius: sizes.inputRadius,
                        borderLeftWidth: 3,
                        borderLeftColor: colors.warning,
                      }}>
                      {addressData.permanent_address?.flat_no && (
                        <Text gray size={12} marginBottom={4}>
                          <Text semibold>Flat/House No: </Text>
                          {addressData.permanent_address.flat_no}
                        </Text>
                      )}
                      {addressData.permanent_address?.street && (
                        <Text gray size={12} marginBottom={4}>
                          <Text semibold>Street: </Text>
                          {addressData.permanent_address.street}
                        </Text>
                      )}
                      {addressData.permanent_address?.street_address && (
                        <Text gray size={12} marginBottom={4}>
                          <Text semibold>Address: </Text>
                          {addressData.permanent_address.street_address}
                        </Text>
                      )}
                      {addressData.permanent_address?.city?.city_name && (
                        <Text gray size={12} marginBottom={4}>
                          <Text semibold>City: </Text>
                          {addressData.permanent_address.city.city_name}
                        </Text>
                      )}
                      {addressData.permanent_address?.state?.state_name && (
                        <Text gray size={12} marginBottom={4}>
                          <Text semibold>State: </Text>
                          {addressData.permanent_address.state.state_name}
                        </Text>
                      )}
                      {addressData.permanent_address?.postal_code && (
                        <Text gray size={12}>
                          <Text semibold>Postal Code: </Text>
                          {addressData.permanent_address.postal_code}
                        </Text>
                      )}
                    </Block>
                  </Block>
                )}
              </Block>
            ) : (
              <Block flex={0} align="center" justify="center" padding={sizes.sm}>
                <Text gray>No address information available</Text>
              </Block>
            )}
          </Block>
        </Block>
      </Modal>
    </KeyboardAvoidingView>
  );
};

export default SampleOrderCreate;

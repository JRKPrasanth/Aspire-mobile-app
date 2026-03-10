/**
 * ProductLineItem.tsx
 * 
 * Component for a single product line item in purchase quotation
 * Includes quantity, pricing, tax, and discount calculations
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  TextInput as RNTextInput,
  ScrollView,
} from 'react-native';
import { TextInput } from 'react-native-gesture-handler';

import { Product, QuotationLineItem } from '../services/PurchaseQuoteService';
import { useTheme } from '../hooks';

interface ProductLineItemProps {
  lineNumber: number;
  product: Product | null;
  onProductChange: (product: Product | null) => void;
  onQuantityChange: (qty: number) => void;
  onPriceChange: (price: number) => void;
  onDiscountChange?: (discount: number) => void;
  onDateChange: (date: string) => void;
  onRemove: () => void;
  availableProducts: Product[];
  initialData?: Partial<QuotationLineItem>;
}

const ProductLineItem: React.FC<ProductLineItemProps> = ({
  lineNumber,
  product,
  onProductChange,
  onQuantityChange,
  onPriceChange,
  onDiscountChange,
  onDateChange,
  onRemove,
  availableProducts,
  initialData,
}) => {
  const { colors, sizes } = useTheme();

  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [quantity, setQuantity] = useState<string>(
    (initialData?.qty?.toString() || '1')
  );
  const [unitPrice, setUnitPrice] = useState<string>(
    (initialData?.unit_price?.toString() || '')
  );
  const [discount, setDiscount] = useState<string>(
    (initialData?.discount_percentage?.toString() || '0')
  );
  const [promisedDate, setPromisedDate] = useState<string>(
    initialData?.promised_delivery_date || ''
  );
  const [comments, setComments] = useState<string>(
    initialData?.comments || ''
  );

  // Calculations
  const [lineTotal, setLineTotal] = useState<number>(0);

  /**
   * Filter products based on search
   */
  useEffect(() => {
    if (searchText.trim() === '') {
      setFilteredProducts(availableProducts.slice(0, 20));
    } else {
      const filtered = availableProducts.filter(
        (p) =>
          p.concatenated_product
            .toLowerCase()
            .includes(searchText.toLowerCase()) ||
          p.product_code.toLowerCase().includes(searchText.toLowerCase())
      );
      setFilteredProducts(filtered.slice(0, 20));
    }
  }, [searchText, availableProducts]);

  /**
   * Calculate line total when quantity, price, or discount changes
   */
  useEffect(() => {
    calculateLineTotal();
  }, [quantity, unitPrice, discount, product]);

  /**
   * Calculate line total and tax
   */
  const calculateLineTotal = () => {
    if (!product || !quantity || !unitPrice) {
      setLineTotal(0);
      return;
    }

    const qty = parseFloat(quantity) || 0;
    const price = parseFloat(unitPrice) || 0;
    const discountPct = parseFloat(discount) || 0;
    const taxPct = product.tax_percentage || 0;

    const subtotal = qty * price;
    const discountAmount = (subtotal * discountPct) / 100;
    const taxableAmount = subtotal - discountAmount;
    const taxAmount = (taxableAmount * taxPct) / 100;
    const total = taxableAmount + taxAmount;

    setLineTotal(total);
  };

  /**
   * Handle product selection
   */
  const handleProductSelect = (selectedProduct: Product) => {
    onProductChange(selectedProduct);
    setSearchText(selectedProduct.concatenated_product);
    setShowProductDropdown(false);
    setUnitPrice(selectedProduct.unit_price.toString());
    onPriceChange(selectedProduct.unit_price);
  };

  /**
   * Handle quantity change
   */
  const handleQuantityChange = (text: string) => {
    setQuantity(text);
    const qty = parseFloat(text) || 0;
    onQuantityChange(qty);
  };

  /**
   * Handle price change
   */
  const handlePriceChange = (text: string) => {
    setUnitPrice(text);
    const price = parseFloat(text) || 0;
    onPriceChange(price);
  };

  /**
   * Handle discount change
   */
  const handleDiscountChange = (text: string) => {
    setDiscount(text);
    const disc = parseFloat(text) || 0;
    if (onDiscountChange) {
      onDiscountChange(disc);
    }
  };

  /**
   * Get tax amount for display
   */
  const getTaxAmount = (): number => {
    if (!product || !quantity || !unitPrice) return 0;

    const qty = parseFloat(quantity) || 0;
    const price = parseFloat(unitPrice) || 0;
    const discountPct = parseFloat(discount) || 0;
    const taxPct = product.tax_percentage || 0;

    const subtotal = qty * price;
    const discountAmount = (subtotal * discountPct) / 100;
    const taxableAmount = subtotal - discountAmount;
    const taxAmount = (taxableAmount * taxPct) / 100;

    return taxAmount;
  };

  /**
   * Validate minimum order quantity
   */
  const validateMinQty = () => {
    if (!product) return;

    const qty = parseFloat(quantity) || 0;
    if (qty < product.min_order_qty) {
      Alert.alert(
        'Minimum Order Quantity',
        `Minimum order quantity is ${product.min_order_qty}`
      );
    }
  };

  /**
   * Validate maximum order quantity
   */
  const validateMaxQty = () => {
    if (!product) return;

    const qty = parseFloat(quantity) || 0;
    if (qty > product.max_order_qty) {
      Alert.alert(
        'Maximum Order Quantity',
        `Maximum order quantity is ${product.max_order_qty}`
      );
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}>
      {/* Line Header */}
      <View
        style={[
          styles.lineHeader,
          { backgroundColor: colors.primary + '10', borderBottomColor: colors.border },
        ]}>
        <Text style={[styles.lineNumber, { color: colors.text }]}>
          Line {lineNumber}
        </Text>
        <TouchableOpacity onPress={onRemove}>
          <Text style={[styles.removeBtn, { color: colors.danger }]}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* Product Selection */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: colors.text }]}>
          Product *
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
          placeholder="Search and select product..."
          placeholderTextColor={colors.gray}
          value={searchText}
          onChangeText={setSearchText}
          onFocus={() => setShowProductDropdown(true)}
        />

        {/* Product Dropdown */}
        {showProductDropdown && filteredProducts.length > 0 && (
          <View
            style={[
              styles.dropdown,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}>
            <ScrollView nestedScrollEnabled style={styles.dropdownList}>
              {filteredProducts.map((p) => (
                <TouchableOpacity
                  key={p.product_id}
                  style={[
                    styles.dropdownItem,
                    { borderBottomColor: colors.border },
                  ]}
                  onPress={() => handleProductSelect(p)}>
                  <Text
                    style={[styles.dropdownItemText, { color: colors.text }]}>
                    {p.product_code} - {p.concatenated_product}
                  </Text>
                  <Text style={[styles.dropdownItemPrice, { color: colors.gray }]}>
                    ₹{p.unit_price.toFixed(2)} (HSN: {p.hsn_code})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Product Info */}
        {product && (
          <View
            style={[
              styles.productInfo,
              { backgroundColor: colors.card, borderColor: colors.primary },
            ]}>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.gray }]}>
                HSN Code:
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {product.hsn_code}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.gray }]}>
                Tax:
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {product.tax_percentage}%
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.gray }]}>
                Min Order:
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {product.min_order_qty}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.gray }]}>
                Max Order:
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {product.max_order_qty}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Quantity */}
      <View style={styles.section}>
        <View style={styles.row}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>Qty *</Text>
            <TextInput
              style={[
                styles.input,
                styles.numericInput,
                {
                  backgroundColor: colors.card,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
              placeholder="0"
              placeholderTextColor={colors.gray}
              keyboardType="decimal-pad"
              value={quantity}
              onChangeText={handleQuantityChange}
              onBlur={() => {
                validateMinQty();
                validateMaxQty();
              }}
            />
          </View>

          {/* Unit Price */}
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.text }]}>
              Unit Price *
            </Text>
            <TextInput
              style={[
                styles.input,
                styles.numericInput,
                {
                  backgroundColor: colors.card,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
              placeholder="0.00"
              placeholderTextColor={colors.gray}
              keyboardType="decimal-pad"
              value={unitPrice}
              onChangeText={handlePriceChange}
              editable={true}
            />
          </View>
        </View>
      </View>

      {/* Discount */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: colors.text }]}>
          Discount % (Optional)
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
          placeholder="0"
          placeholderTextColor={colors.gray}
          keyboardType="decimal-pad"
          value={discount}
          onChangeText={handleDiscountChange}
        />
      </View>

      {/* Promised Delivery Date */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: colors.text }]}>
          Promised Delivery Date *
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
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.gray}
          value={promisedDate}
          onChangeText={(text) => {
            setPromisedDate(text);
            onDateChange(text);
          }}
        />
      </View>

      {/* Comments */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: colors.text }]}>
          Comments (Optional)
        </Text>
        <TextInput
          style={[
            styles.input,
            styles.multilineInput,
            {
              backgroundColor: colors.card,
              color: colors.text,
              borderColor: colors.border,
            },
          ]}
          placeholder="Add any special instructions..."
          placeholderTextColor={colors.gray}
          multiline
          numberOfLines={3}
          value={comments}
          onChangeText={setComments}
        />
      </View>

      {/* Line Total Summary */}
      {product && quantity && unitPrice && (
        <View
          style={[
            styles.totalSection,
            { backgroundColor: colors.primary + '15', borderColor: colors.primary },
          ]}>
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: colors.text }]}>
              Subtotal:
            </Text>
            <Text style={[styles.totalValue, { color: colors.text }]}>
              ₹{((parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0)).toFixed(2)}
            </Text>
          </View>

          {parseFloat(discount) > 0 && (
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.text }]}>
                Discount ({discount}%):
              </Text>
              <Text style={[styles.totalValue, { color: colors.text }]}>
                -₹{(
                  ((parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0) *
                    (parseFloat(discount) || 0)) /
                  100
                ).toFixed(2)}
              </Text>
            </View>
          )}

          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: colors.text }]}>
              Tax ({product.tax_percentage}%):
            </Text>
            <Text style={[styles.totalValue, { color: colors.text }]}>
              +₹{getTaxAmount().toFixed(2)}
            </Text>
          </View>

          <View
            style={[
              styles.totalRow,
              styles.grandTotalRow,
              { borderTopColor: colors.border },
            ]}>
            <Text style={[styles.grandTotalLabel, { color: colors.text }]}>
              Line Total:
            </Text>
            <Text style={[styles.grandTotalValue, { color: colors.primary }]}>
              ₹{lineTotal.toFixed(2)}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 12,
    overflow: 'hidden',
  },
  lineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  lineNumber: {
    fontSize: 14,
    fontWeight: '600',
  },
  removeBtn: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  section: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  numericInput: {
    textAlign: 'right',
  },
  multilineInput: {
    textAlignVertical: 'top',
    minHeight: 60,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  col: {
    flex: 1,
  },
  dropdown: {
    borderWidth: 1,
    borderRadius: 6,
    marginTop: 6,
    maxHeight: 200,
  },
  dropdownList: {
    maxHeight: 200,
  },
  dropdownItem: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  dropdownItemText: {
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 2,
  },
  dropdownItemPrice: {
    fontSize: 11,
  },
  productInfo: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    marginTop: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  infoLabel: {
    fontSize: 11,
  },
  infoValue: {
    fontSize: 11,
    fontWeight: '500',
  },
  totalSection: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  grandTotalRow: {
    borderTopWidth: 1,
    paddingTop: 8,
    marginTop: 8,
  },
  totalLabel: {
    fontSize: 12,
  },
  totalValue: {
    fontSize: 12,
    fontWeight: '500',
  },
  grandTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  grandTotalValue: {
    fontSize: 13,
    fontWeight: '700',
  },
});

export default ProductLineItem;

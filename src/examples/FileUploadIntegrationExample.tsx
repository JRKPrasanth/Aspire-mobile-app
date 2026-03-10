/**
 * Example: How to integrate FileUpload component in PurchaseQuoteCreate screen
 * This shows the complete integration with state management
 */

import React, { useState } from 'react';
import { View, ScrollView, Text, StyleSheet } from 'react-native';
import FileUpload from '../components/FileUpload';
import { FileMetadata } from '../services/FileUploadService';
import { useTheme } from '../hooks';

const PurchaseQuoteCreateWithFileUpload = () => {
  const { colors, sizes } = useTheme();

  // State for quotation
  const [quotationId, setQuotationId] = useState<string | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<FileMetadata[]>([]);
  const [supplierName, setSupplierName] = useState('');

  // ... other quotation states ...

  /**
   * Handle file upload success
   */
  const handleFileUploadSuccess = (file: FileMetadata) => {
    setUploadedFiles((prev) => [...prev, file]);
    console.log('File uploaded successfully:', file);
  };

  /**
   * Handle file upload error
   */
  const handleFileUploadError = (error: string) => {
    console.error('File upload error:', error);
  };

  /**
   * Submit quotation with files
   */
  const handleSubmitQuotation = async () => {
    try {
      // Submit quotation data
      const quotationData = {
        supplier_name: supplierName,
        // ... other fields ...
        attached_files: uploadedFiles.map((f) => ({
          file_id: f.id,
          file_name: f.name,
          file_url: f.serverUrl,
        })),
      };

      // Make API call to save quotation
      // const response = await api.post('/purchase/quote', quotationData);

      console.log('Quotation submitted with files:', quotationData);
    } catch (error) {
      console.error('Submit error:', error);
    }
  };

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <Text style={[styles.header, { color: colors.text }]}>
        Create Purchase Quotation
      </Text>

      {/* Quotation Form Fields */}
      <View style={styles.formSection}>
        {/* ... your existing form fields ... */}
      </View>

      {/* File Upload Section */}
      <View style={styles.fileSection}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Attachments
        </Text>
        
        <FileUpload
          entityId={quotationId || 'temp_' + Date.now()}
          entityType="purchase_quotation"
          onUploadSuccess={handleFileUploadSuccess}
          onUploadError={handleFileUploadError}
          maxFiles={10}
          allowMultiple={true}
          compressImages={true}
          initialFiles={uploadedFiles}
        />
      </View>

      {/* Submit Button */}
      {/* ... your submit button ... */}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#FFF',
  },
  header: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  formSection: {
    marginBottom: 24,
  },
  fileSection: {
    marginTop: 24,
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
});

export default PurchaseQuoteCreateWithFileUpload;

/**
 * ============================================================
 * ALTERNATIVE: Standalone File Upload Screen
 * ============================================================
 */

export const FileUploadStandaloneScreen = ({ route, navigation }: { route: any; navigation: any }) => {
  const { entityId, entityType } = route.params;
  const { colors } = useTheme();

  const handleUploadComplete = (files: FileMetadata[]) => {
    // Navigate back with uploaded files
    navigation.goBack();
    // Or pass files to previous screen
    route.params?.onFilesUploaded?.(files);
  };

  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: '#FFF' }}>
      <Text style={{ fontSize: 20, fontWeight: '600', marginBottom: 16 }}>
        Upload Files
      </Text>

      <FileUpload
        entityId={entityId}
        entityType={entityType}
        onUploadSuccess={(file) => {
          console.log('File uploaded:', file);
        }}
        maxFiles={10}
      />
    </View>
  );
};

/**
 * ============================================================
 * EXAMPLE: Using FileUpload Service Directly
 * ============================================================
 */

import fileUploadService from '../services/FileUploadService';

export const useFileUploadExample = () => {
  const [uploading, setUploading] = useState(false);

  const pickAndUploadFile = async (entityId: string) => {
    try {
      setUploading(true);

      // Step 1: Pick file
      const file = await fileUploadService.pickFile();
      if (!file) {
        setUploading(false);
        return null;
      }

      // Step 2: Validate file
      const validation = fileUploadService.validateFile(file);
      if (!validation.valid) {
        alert(validation.error);
        setUploading(false);
        return null;
      }

      // Step 3: Upload file
      const result = await fileUploadService.uploadFile(
        file,
        entityId,
        'purchase_quotation',
        true // compress images
      );

      setUploading(false);

      if (result && result.success) {
        return result;
      }

      return null;
    } catch (error) {
      console.error('Upload error:', error);
      setUploading(false);
      return null;
    }
  };

  const downloadFile = async (fileId: string) => {
    const localUri = await fileUploadService.downloadFile(fileId);
    return localUri;
  };

  const deleteFile = async (fileId: string) => {
    const success = await fileUploadService.deleteFile(fileId);
    return success;
  };

  return {
    pickAndUploadFile,
    downloadFile,
    deleteFile,
    uploading,
  };
};

/**
 * ============================================================
 * EXAMPLE: Multiple Files Upload at Once
 * ============================================================
 */

export const MultipleFilesUploadExample = () => {
  const [files, setFiles] = useState<FileMetadata[]>([]);
  const [uploading, setUploading] = useState(false);

  const uploadMultipleFiles = async (entityId: string, fileCount: number = 5) => {
    setUploading(true);
    const uploadedFiles: FileMetadata[] = [];

    for (let i = 0; i < fileCount; i++) {
      const file = await fileUploadService.pickFile();
      if (!file) continue;

      const validation = fileUploadService.validateFile(file);
      if (!validation.valid) {
        alert(`File ${i + 1}: ${validation.error}`);
        continue;
      }

      const result = await fileUploadService.uploadFile(
        file,
        entityId,
        'purchase_quotation',
        true
      );

      if (result && result.success) {
        uploadedFiles.push({
          id: result.file_id,
          name: result.file_name,
          serverUrl: result.file_url,
          uploadDate: new Date().toISOString(),
          expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
          size: file.size,
          mimeType: file.mimeType,
        });
      }
    }

    setFiles(uploadedFiles);
    setUploading(false);

    return uploadedFiles;
  };

  return { files, uploadMultipleFiles, uploading };
};

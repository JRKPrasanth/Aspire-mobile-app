/**
 * File Upload Component
 * Reusable component for file upload with validation, progress, and error handling
 * Production-ready with loading states and user feedback
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import fileUploadService, { FileMetadata } from '../services/FileUploadService';
import { useTheme } from '../hooks';

// ============================================================
// INTERFACES
// ============================================================

interface FileUploadProps {
  entityId: string;
  entityType?: string;
  onUploadSuccess?: (fileMetadata: FileMetadata) => void;
  onUploadError?: (error: string) => void;
  maxFiles?: number;
  allowMultiple?: boolean;
  compressImages?: boolean;
  initialFiles?: FileMetadata[];
}

// ============================================================
// COMPONENT
// ============================================================

const FileUpload: React.FC<FileUploadProps> = ({
  entityId,
  entityType = 'purchase_quotation',
  onUploadSuccess,
  onUploadError,
  maxFiles = 10,
  allowMultiple = true,
  compressImages = false,
  initialFiles = [],
}) => {
  const { colors, sizes } = useTheme();

  // State
  const [files, setFiles] = useState<FileMetadata[]>(initialFiles);
  const [uploading, setUploading] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);

  // Auto-cleanup on mount
  useEffect(() => {
    fileUploadService.autoCleanup();
  }, []);

  // ============================================================
  // FILE PICKING & UPLOAD
  // ============================================================

  /**
   * Handle file selection and upload
   */
  const handlePickAndUpload = async () => {
    // Check max files limit
    if (files.length >= maxFiles) {
      Alert.alert(
        'Maximum Files Reached',
        `You can only upload up to ${maxFiles} files.`
      );
      return;
    }

    try {
      // Pick file
      const pickedFile = await fileUploadService.pickFile();
      if (!pickedFile) return;

      // Validate file
      const validation = fileUploadService.validateFile(pickedFile);
      if (!validation.valid) {
        Alert.alert('Invalid File', validation.error || 'File validation failed');
        if (onUploadError) {
          onUploadError(validation.error || 'File validation failed');
        }
        return;
      }

      // Show file size
      const fileSizeStr = fileUploadService.formatFileSize(pickedFile.size);
      console.log(`Uploading file: ${pickedFile.name} (${fileSizeStr})`);

      // Upload file
      setUploading(true);
      const result = await fileUploadService.uploadFile(
        pickedFile,
        entityId,
        entityType,
        compressImages
      );

      if (result && result.success) {
        // Create file metadata
        const fileMetadata: FileMetadata = {
          id: result.file_id,
          name: result.file_name,
          serverUrl: result.file_url,
          uploadDate: new Date().toISOString(),
          expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
          size: pickedFile.size,
          mimeType: pickedFile.mimeType,
        };

        // Add to files list
        setFiles((prev) => [...prev, fileMetadata]);

        // Callback
        if (onUploadSuccess) {
          onUploadSuccess(fileMetadata);
        }

        Alert.alert('Success', 'File uploaded successfully');
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      const errorMsg = error.message || 'Failed to upload file';
      Alert.alert('Upload Error', errorMsg);
      if (onUploadError) {
        onUploadError(errorMsg);
      }
    } finally {
      setUploading(false);
    }
  };

  // ============================================================
  // FILE DOWNLOAD
  // ============================================================

  /**
   * Handle file download/open
   */
  const handleOpenFile = async (file: FileMetadata) => {
    try {
      setDownloadingFileId(file.id);

      // Download file if not available locally
      const localUri = await fileUploadService.downloadFile(file.id);

      if (localUri) {
        // Open file with system viewer
        // You can use expo-sharing or expo-file-system for this
        Alert.alert(
          'File Ready',
          `File downloaded to: ${localUri}\n\nUse a file viewer to open it.`
        );
        
        // Optional: Use expo-sharing to share/open the file
        // import * as Sharing from 'expo-sharing';
        // if (await Sharing.isAvailableAsync()) {
        //   await Sharing.shareAsync(localUri);
        // }
      }
    } catch (error: any) {
      console.error('Download error:', error);
      Alert.alert('Download Error', error.message || 'Failed to download file');
    } finally {
      setDownloadingFileId(null);
    }
  };

  // ============================================================
  // FILE DELETION
  // ============================================================

  /**
   * Handle file deletion
   */
  const handleDeleteFile = async (fileId: string) => {
    Alert.alert(
      'Delete File',
      'Are you sure you want to delete this file?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await fileUploadService.deleteFile(fileId);
            if (success) {
              setFiles((prev) => prev.filter((f) => f.id !== fileId));
              Alert.alert('Success', 'File deleted successfully');
            }
          },
        },
      ]
    );
  };

  // ============================================================
  // FILE ICON
  // ============================================================

  /**
   * Get icon name based on file type
   */
  const getFileIcon = (mimeType: string): string => {
    if (mimeType.includes('pdf')) return 'document-text';
    if (mimeType.includes('image')) return 'image';
    if (mimeType.includes('word')) return 'document';
    if (mimeType.includes('excel') || mimeType.includes('spreadsheet'))
      return 'stats-chart';
    if (mimeType.includes('powerpoint') || mimeType.includes('presentation'))
      return 'easel';
    return 'document-attach';
  };

  /**
   * Get file icon color based on type
   */
  const getFileIconColor = (mimeType: string): string => {
    if (mimeType.includes('pdf')) return '#FF0000';
    if (mimeType.includes('image')) return '#4CAF50';
    if (mimeType.includes('word')) return '#2196F3';
    if (mimeType.includes('excel') || mimeType.includes('spreadsheet'))
      return '#4CAF50';
    if (mimeType.includes('powerpoint') || mimeType.includes('presentation'))
      return '#FF9800';
    return String(colors.gray);
  };

  // ============================================================
  // RENDER FILE ITEM
  // ============================================================

  const renderFileItem = ({ item }: { item: FileMetadata }) => {
    const isDownloading = downloadingFileId === item.id;
    const uploadDate = new Date(item.uploadDate).toLocaleDateString();
    const fileSize = fileUploadService.formatFileSize(item.size);

    return (
      <View style={[styles.fileItem, { borderColor: String(colors.gray) }]}>
        {/* File Icon */}
        <View style={styles.fileIconContainer}>
          <Ionicons
            name={getFileIcon(item.mimeType) as any}
            size={32}
            color={getFileIconColor(item.mimeType)}
          />
        </View>

        {/* File Info */}
        <View style={styles.fileInfo}>
          <Text style={[styles.fileName, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.fileDetails, { color: colors.gray }]}>
            {fileSize} • {uploadDate}
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.fileActions}>
          {/* Download/Open Button */}
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleOpenFile(item)}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="download" size={20} color={colors.primary} />
            )}
          </TouchableOpacity>

          {/* Delete Button */}
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleDeleteFile(item.id)}
          >
            <Ionicons name="trash" size={20} color="#FF0000" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <View style={styles.container}>
      {/* Header with Upload Button */}
      <View style={styles.header}>
        <Text style={[styles.headerText, { color: colors.text }]}>
          Attachments ({files.length}/{maxFiles})
        </Text>

        <TouchableOpacity
          style={[
            styles.uploadButton,
            { backgroundColor: uploading ? colors.gray : colors.primary },
          ]}
          onPress={handlePickAndUpload}
          disabled={uploading || files.length >= maxFiles}
        >
          {uploading ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <>
              <Ionicons name="cloud-upload" size={18} color="#FFF" />
              <Text style={styles.uploadButtonText}>Upload File</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* File Type Info */}
      <Text style={[styles.infoText, { color: colors.gray }]}>
        Max {(1024 / 1024).toFixed(0)} MB • {fileUploadService.getAllowedFileTypesString()}
      </Text>

      {/* Files List */}
      {files.length > 0 ? (
        <FlatList
          data={files}
          renderItem={renderFileItem}
          keyExtractor={(item) => item.id}
          style={styles.filesList}
          contentContainerStyle={styles.filesListContent}
        />
      ) : (
        <View style={styles.emptyState}>
          <Ionicons name="cloud-upload-outline" size={48} color={colors.gray} />
          <Text style={[styles.emptyText, { color: colors.gray }]}>
            No files uploaded yet
          </Text>
        </View>
      )}
    </View>
  );
};

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerText: {
    fontSize: 16,
    fontWeight: '600',
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  uploadButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  infoText: {
    fontSize: 12,
    marginBottom: 12,
  },
  filesList: {
    flex: 1,
  },
  filesListContent: {
    gap: 8,
  },
  fileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#FFF',
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
  },
  fileIconContainer: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
  fileDetails: {
    fontSize: 12,
  },
  fileActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 14,
  },
});

export default FileUpload;

/**
 * File Upload Service
 * Handles file picking, validation, upload, download, and local cache management
 * Production-ready with comprehensive error handling and auto-cleanup
 */

// Dynamic imports for native modules (not available in Expo Go)
let DocumentPicker: typeof import('expo-document-picker') | null = null;
let FileSystem: typeof import('expo-file-system/legacy') | null = null;
let ImageManipulator: typeof import('expo-image-manipulator') | null = null;
let Sharing: typeof import('expo-sharing') | null = null;

try {
  DocumentPicker = require('expo-document-picker');
} catch (e) {
  console.warn('expo-document-picker not available');
}

try {
  FileSystem = require('expo-file-system/legacy');
} catch (e) {
  console.warn('expo-file-system not available');
}

try {
  ImageManipulator = require('expo-image-manipulator');
} catch (e) {
  console.warn('expo-image-manipulator not available');
}

try {
  Sharing = require('expo-sharing');
} catch (e) {
  console.warn('expo-sharing not available');
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import {Alert} from 'react-native';
import SessionGuardService from './SessionGuardService';

// ============================================================
// CONSTANTS
// ============================================================

const MAX_FILE_SIZE = 1 * 1024 * 1024; // 1 MB in bytes
const CACHE_EXPIRY_DAYS = 10;
const METADATA_STORAGE_KEY = '@file_metadata';
const LAST_CLEANUP_KEY = '@last_cleanup';

// Allowed file types with MIME types
const ALLOWED_FILE_TYPES: Record<string, {ext: string; name: string}> = {
  'application/pdf': {ext: 'pdf', name: 'PDF'},
  'image/jpeg': {ext: 'jpg', name: 'JPEG'},
  'image/jpg': {ext: 'jpg', name: 'JPG'},
  'image/png': {ext: 'png', name: 'PNG'},
  'application/msword': {ext: 'doc', name: 'DOC'},
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    name: 'DOCX',
  },
  'application/vnd.ms-excel': {ext: 'xls', name: 'XLS'},
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: 'xlsx',
    name: 'XLSX',
  },
  'application/vnd.ms-powerpoint': {ext: 'ppt', name: 'PPT'},
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: 'pptx',
    name: 'PPTX',
  },
};

// ============================================================
// INTERFACES
// ============================================================

export interface FileMetadata {
  id: string;
  name: string;
  serverUrl: string;
  localUri?: string;
  uploadDate: string;
  expiryDate: string;
  size: number;
  mimeType: string;
}

export interface UploadResponse {
  success: boolean;
  file_id: string;
  file_url: string;
  file_name: string;
  message?: string;
}

export interface PickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
}

// ============================================================
// FILE UPLOAD SERVICE CLASS
// ============================================================

export class FileUploadService {
  private apiBaseUrl: string;
  private authToken: string | null = null;

  constructor(apiBaseUrl: string) {
    this.apiBaseUrl = apiBaseUrl;
  }

  /**
   * Set authentication token for API requests
   */
  setAuthToken(token: string) {
    this.authToken = token;
  }

  /**
   * Get authentication token
   */
  getAuthToken(): string | null {
    return this.authToken;
  }

  // ============================================================
  // FILE PICKING & VALIDATION
  // ============================================================

  /**
   * Pick a file using Expo Document Picker
   */
  async pickFile(): Promise<PickedFile | null> {
    const [file] = await this.pickFiles();
    return file || null;
  }

  /**
   * Pick one or more files using Expo Document Picker.
   * Existing forms can continue using pickFile(), while forms that support
   * attachments can opt into native multi-selection.
   */
  async pickFiles(multiple = false): Promise<PickedFile[]> {
    if (!DocumentPicker) {
      Alert.alert(
        'Development Build Required',
        'File picking requires a development build. Run "npx expo run:android" or "npx expo run:ios".',
      );
      return [];
    }

    // Android opens the system Files activity, which temporarily backgrounds our app.
    // Keep the authenticated session until the picker resolves or is cancelled.
    const endExternalActivity =
      SessionGuardService.beginExternalActivity('document_picker');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: Object.keys(ALLOWED_FILE_TYPES),
        copyToCacheDirectory: true,
        multiple,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return [];
      }

      return result.assets.map((file) => ({
        uri: file.uri,
        name: file.name,
        size: file.size || 0,
        mimeType: file.mimeType || 'application/octet-stream',
      }));
    } catch (error) {
      console.error('Error picking file:', error);
      Alert.alert('Error', 'Failed to pick file. Please try again.');
      return [];
    } finally {
      endExternalActivity();
    }
  }

  /**
   * Validate file size and type
   */
  validateFile(file: PickedFile): {valid: boolean; error?: string} {
    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return {
        valid: false,
        error: `File size exceeds ${(MAX_FILE_SIZE / (1024 * 1024)).toFixed(1)} MB limit. Please select a smaller file.`,
      };
    }

    // Check file type
    if (!ALLOWED_FILE_TYPES[file.mimeType]) {
      const allowedTypes = Object.values(ALLOWED_FILE_TYPES)
        .map((t) => t.name)
        .join(', ');
      return {
        valid: false,
        error: `File type not allowed. Allowed types: ${allowedTypes}`,
      };
    }

    return {valid: true};
  }

  // ============================================================
  // IMAGE COMPRESSION (OPTIONAL)
  // ============================================================

  /**
   * Compress image if it's JPEG or PNG
   */
  async compressImage(uri: string, mimeType: string): Promise<string> {
    // Only compress images
    if (!mimeType.startsWith('image/')) {
      return uri;
    }

    // Check if ImageManipulator is available
    if (!ImageManipulator) {
      console.warn('ImageManipulator not available, skipping compression');
      return uri;
    }

    try {
      const manipResult = await ImageManipulator.manipulateAsync(
        uri,
        [{resize: {width: 1024}}], // Resize to max width 1024px
        {
          compress: 0.7, // 70% quality
          format:
            mimeType === 'image/png'
              ? ImageManipulator.SaveFormat.PNG
              : ImageManipulator.SaveFormat.JPEG,
        },
      );

      return manipResult.uri;
    } catch (error) {
      console.error('Error compressing image:', error);
      // Return original URI if compression fails
      return uri;
    }
  }

  // ============================================================
  // FILE UPLOAD
  // ============================================================

  /**
   * Upload file to Laravel backend
   */
  async uploadFile(
    file: PickedFile,
    entityId: string,
    entityType: string = 'purchase_quotation',
    compressImages: boolean = false,
  ): Promise<UploadResponse | null> {
    try {
      // Compress image if requested
      let fileUri = file.uri;
      if (compressImages && file.mimeType.startsWith('image/')) {
        fileUri = await this.compressImage(file.uri, file.mimeType);
      }

      // Create FormData
      const formData = new FormData();

      // Add file
      formData.append('file', {
        uri: fileUri,
        name: file.name,
        type: file.mimeType,
      } as any);

      // Add metadata
      formData.append('entity_id', entityId);
      formData.append('entity_type', entityType);

      // Ensure we have a valid auth token. Try TokenService and refresh if needed
      const TokenService = (await import('./tokenService')).default;
      const ApiService = (await import('./api')).default;

      let token = this.authToken || (await TokenService.getToken());

      // If token is missing or expired, try to refresh
      try {
        const isExpired = await TokenService.isTokenExpired();
        if ((!token || isExpired) && ApiService) {
          await ApiService.refreshTokenPublic();
          token = await TokenService.getToken();
        }
      } catch (err) {
        console.warn('Token refresh attempt failed or not available', err);
      }

      if (!token) {
        throw new Error('Unauthenticated. Please login.');
      }

      // Make API request with Authorization header
      const uploadUrl = `${this.apiBaseUrl}/files/upload`;
      console.log(
        '[FileUpload] Uploading to',
        uploadUrl,
        'token present:',
        !!token,
      );

      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          // Don't set Content-Type - let browser set it with boundary
        },
        body: formData,
      });

      let responseData: any = null;
      try {
        responseData = await response.json();
      } catch (parseErr) {
        console.error('[FileUpload] Failed to parse JSON response', parseErr);
        throw new Error('Upload failed: invalid server response');
      }

      if (!response.ok) {
        console.error('[FileUpload] Upload failed', {
          status: response.status,
          body: responseData,
        });
        throw new Error(responseData.message || 'Upload failed');
      }

      // Delete cached file after successful upload
      await this.deleteLocalFile(fileUri);

      // Save metadata
      await this.saveFileMetadata({
        id: responseData.file_id,
        name: responseData.file_name,
        serverUrl: responseData.file_url,
        uploadDate: new Date().toISOString(),
        expiryDate: this.calculateExpiryDate(),
        size: file.size,
        mimeType: file.mimeType,
      });

      return {
        success: true,
        file_id: responseData.file_id,
        file_url: responseData.file_url,
        file_name: responseData.file_name,
        message: responseData.message,
      };
    } catch (error: any) {
      console.error('Upload error:', error);
      Alert.alert('Upload Failed', error.message || 'Failed to upload file');
      return null;
    }
  }

  // ============================================================
  // FILE DOWNLOAD
  // ============================================================

  /**
   * Download file from server if not available locally
   */
  async downloadFile(fileId: string): Promise<string | null> {
    try {
      // Check if FileSystem is available
      if (!FileSystem) {
        Alert.alert(
          'Development Build Required',
          'File download requires a development build.',
        );
        return null;
      }

      // Check if file exists locally
      const metadata = await this.getFileMetadata(fileId);

      if (metadata?.localUri) {
        const fileInfo = await FileSystem.getInfoAsync(metadata.localUri);
        if (fileInfo.exists) {
          return metadata.localUri;
        }
      }

      // File not available locally, download from server
      if (!metadata?.serverUrl) {
        throw new Error('File metadata not found');
      }

      const fileName = metadata.name;
      const downloadPath = `${FileSystem.cacheDirectory}${fileName}`;

      const downloadResult = await FileSystem.downloadAsync(
        metadata.serverUrl,
        downloadPath,
        {
          headers: {
            Authorization: `Bearer ${this.authToken}`,
          },
        },
      );

      if (downloadResult.status !== 200) {
        throw new Error('Download failed');
      }

      // Update metadata with local URI
      await this.updateFileMetadata(fileId, {localUri: downloadResult.uri});

      return downloadResult.uri;
    } catch (error: any) {
      console.error('Download error:', error);
      Alert.alert(
        'Download Failed',
        error.message || 'Failed to download file',
      );
      return null;
    }
  }

  /**
   * Download file via API endpoint and open it
   * This method uses authenticated API call to download the file
   * @param fileId - The ID of the file from files_t table
   * @param fileName - The original filename
   */
  async downloadAndOpenFile(fileId: string, fileName: string): Promise<void> {
    try {
      // Check if FileSystem and Sharing are available
      if (!FileSystem || !Sharing) {
        Alert.alert(
          'Development Build Required',
          'File download and viewing requires a development build. Run "npx expo run:android" or "npx expo run:ios".',
        );
        return;
      }

      if (!this.authToken) {
        Alert.alert(
          'Error',
          'Authentication token not available. Please login again.',
        );
        return;
      }

      console.log(
        '[FileUploadService] Starting download for file:',
        fileId,
        fileName,
      );

      // Create a safe filename  (remove special characters and spaces)
      const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const downloadPath = `${FileSystem.cacheDirectory}${safeFileName}`;

      console.log('[FileUploadService] Download path:', downloadPath);

      // Download file using authenticated API endpoint
      const downloadUrl = `${this.apiBaseUrl}/files/${fileId}/download`;

      console.log('[FileUploadService] Downloading from:', downloadUrl);

      const downloadResult = await FileSystem.downloadAsync(
        downloadUrl,
        downloadPath,
        {
          headers: {
            Accept: '*/*',
            Authorization: `Bearer ${this.authToken}`,
          },
        },
      );

      console.log(
        '[FileUploadService] Download result:',
        downloadResult.status,
      );

      if (downloadResult.status !== 200) {
        throw new Error(
          `Download failed with status: ${downloadResult.status}`,
        );
      }

      // Check if file was downloaded successfully
      const fileInfo = await FileSystem.getInfoAsync(downloadResult.uri);
      if (!fileInfo.exists) {
        throw new Error('Downloaded file not found on device');
      }

      console.log(
        '[FileUploadService] File downloaded successfully, size:',
        fileInfo.size,
      );

      // Check if sharing is available on this device
      const isSharingAvailable = await Sharing.isAvailableAsync();
      if (!isSharingAvailable) {
        Alert.alert(
          'Cannot Open File',
          'File has been downloaded but your device does not support opening files. File saved at: ' +
            downloadResult.uri,
        );
        return;
      }

      // Open the file with device's default viewer
      console.log('[FileUploadService] Opening file with system viewer');
      await Sharing.shareAsync(downloadResult.uri, {
        mimeType: this.getMimeTypeFromFileName(fileName),
        dialogTitle: 'Open with',
        UTI: this.getUTIFromFileName(fileName),
      });
    } catch (error: any) {
      console.error('[FileUploadService] Download and open error:', error);
      Alert.alert(
        'Download Failed',
        error.message || 'Failed to download and open file. Please try again.',
      );
    }
  }

  /**
   * Get MIME type from filename extension
   */
  private getMimeTypeFromFileName(fileName: string): string {
    const ext = fileName.split('.').pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xls: 'application/vnd.ms-excel',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ppt: 'application/vnd.ms-powerpoint',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
    return mimeTypes[ext || ''] || 'application/octet-stream';
  }

  /**
   * Get UTI (Uniform Type Identifier) from filename for iOS
   */
  private getUTIFromFileName(fileName: string): string {
    const ext = fileName.split('.').pop()?.toLowerCase();
    const utiTypes: Record<string, string> = {
      pdf: 'com.adobe.pdf',
      jpg: 'public.jpeg',
      jpeg: 'public.jpeg',
      png: 'public.png',
      doc: 'com.microsoft.word.doc',
      docx: 'org.openxmlformats.wordprocessingml.document',
      xls: 'com.microsoft.excel.xls',
      xlsx: 'org.openxmlformats.spreadsheetml.sheet',
      ppt: 'com.microsoft.powerpoint.ppt',
      pptx: 'org.openxmlformats.presentationml.presentation',
    };
    return utiTypes[ext || ''] || 'public.data';
  }

  // ============================================================
  // LOCAL FILE MANAGEMENT
  // ============================================================

  /**
   * Delete local cached file
   */
  async deleteLocalFile(uri: string): Promise<void> {
    try {
      if (!FileSystem) {
        return; // FileSystem not available
      }
      const fileInfo = await FileSystem.getInfoAsync(uri);
      if (fileInfo.exists) {
        await FileSystem.deleteAsync(uri, {idempotent: true});
      }
    } catch (error) {
      console.error('Error deleting local file:', error);
    }
  }

  /**
   * Calculate expiry date (10 days from now)
   */
  private calculateExpiryDate(): string {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + CACHE_EXPIRY_DAYS);
    return expiryDate.toISOString();
  }

  // ============================================================
  // METADATA MANAGEMENT
  // ============================================================

  /**
   * Save file metadata to AsyncStorage
   */
  async saveFileMetadata(metadata: FileMetadata): Promise<void> {
    try {
      const existingMetadata = await this.getAllFileMetadata();
      existingMetadata[metadata.id] = metadata;
      await AsyncStorage.setItem(
        METADATA_STORAGE_KEY,
        JSON.stringify(existingMetadata),
      );
    } catch (error) {
      console.error('Error saving file metadata:', error);
    }
  }

  /**
   * Get file metadata by ID
   */
  async getFileMetadata(fileId: string): Promise<FileMetadata | null> {
    try {
      const allMetadata = await this.getAllFileMetadata();
      return allMetadata[fileId] || null;
    } catch (error) {
      console.error('Error getting file metadata:', error);
      return null;
    }
  }

  /**
   * Get all file metadata
   */
  async getAllFileMetadata(): Promise<Record<string, FileMetadata>> {
    try {
      const data = await AsyncStorage.getItem(METADATA_STORAGE_KEY);
      return data ? JSON.parse(data) : {};
    } catch (error) {
      console.error('Error getting all file metadata:', error);
      return {};
    }
  }

  /**
   * Update file metadata
   */
  async updateFileMetadata(
    fileId: string,
    updates: Partial<FileMetadata>,
  ): Promise<void> {
    try {
      const metadata = await this.getFileMetadata(fileId);
      if (metadata) {
        const updatedMetadata = {...metadata, ...updates};
        await this.saveFileMetadata(updatedMetadata);
      }
    } catch (error) {
      console.error('Error updating file metadata:', error);
    }
  }

  /**
   * Delete file metadata
   */
  async deleteFileMetadata(fileId: string): Promise<void> {
    try {
      const allMetadata = await this.getAllFileMetadata();
      delete allMetadata[fileId];
      await AsyncStorage.setItem(
        METADATA_STORAGE_KEY,
        JSON.stringify(allMetadata),
      );
    } catch (error) {
      console.error('Error deleting file metadata:', error);
    }
  }

  // ============================================================
  // AUTO-CLEANUP (Delete files older than 10 days)
  // ============================================================

  /**
   * Clean up expired cached files
   */
  async cleanupExpiredFiles(): Promise<void> {
    try {
      const allMetadata = await this.getAllFileMetadata();
      const now = new Date();

      for (const [fileId, metadata] of Object.entries(allMetadata)) {
        const expiryDate = new Date(metadata.expiryDate);

        if (now > expiryDate) {
          // Delete local file if exists
          if (metadata.localUri) {
            await this.deleteLocalFile(metadata.localUri);
          }

          // Update metadata to remove local URI
          await this.updateFileMetadata(fileId, {localUri: undefined});
        }
      }

      // Save last cleanup timestamp
      await AsyncStorage.setItem(LAST_CLEANUP_KEY, now.toISOString());
    } catch (error) {
      console.error('Error cleaning up expired files:', error);
    }
  }

  /**
   * Check and run cleanup if needed (run daily)
   */
  async autoCleanup(): Promise<void> {
    try {
      const lastCleanup = await AsyncStorage.getItem(LAST_CLEANUP_KEY);

      if (!lastCleanup) {
        await this.cleanupExpiredFiles();
        return;
      }

      const lastCleanupDate = new Date(lastCleanup);
      const now = new Date();
      const daysSinceLastCleanup = Math.floor(
        (now.getTime() - lastCleanupDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Run cleanup if it's been more than 1 day
      if (daysSinceLastCleanup >= 1) {
        await this.cleanupExpiredFiles();
      }
    } catch (error) {
      console.error('Error in auto cleanup:', error);
    }
  }

  // ============================================================
  // DELETE FILE FROM SERVER
  // ============================================================

  /**
   * Delete file from server and local cache
   */
  async deleteFile(fileId: string): Promise<boolean> {
    try {
      // Delete from server
      const response = await fetch(`${this.apiBaseUrl}/files/${fileId}`, {
        method: 'DELETE',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${this.authToken}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Delete failed');
      }

      // Delete local file
      const metadata = await this.getFileMetadata(fileId);
      if (metadata?.localUri) {
        await this.deleteLocalFile(metadata.localUri);
      }

      // Delete metadata
      await this.deleteFileMetadata(fileId);

      return true;
    } catch (error: any) {
      console.error('Delete error:', error);
      Alert.alert('Delete Failed', error.message || 'Failed to delete file');
      return false;
    }
  }

  // ============================================================
  // UTILITY METHODS
  // ============================================================

  /**
   * Get formatted file size
   */
  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Get file extension from name
   */
  getFileExtension(fileName: string): string {
    return fileName.split('.').pop()?.toLowerCase() || '';
  }

  /**
   * Get allowed file types string for display
   */
  getAllowedFileTypesString(): string {
    return Object.values(ALLOWED_FILE_TYPES)
      .map((t) => t.name)
      .join(', ');
  }
}

// ============================================================
// EXPORT SINGLETON INSTANCE
// ============================================================

// Initialize with your API base URL
// You can get this from your config
import {API_CONFIG} from '../config/api';

const fileUploadService = new FileUploadService(API_CONFIG.baseURL);

export default fileUploadService;

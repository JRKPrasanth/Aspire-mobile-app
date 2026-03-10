// Example: How to use authenticated API calls in your components

import React, { useEffect } from 'react';
import { View, Text, Button, ActivityIndicator } from 'react-native';
import { useApi } from '../hooks';
import ApiService from '../services/api';

export default function ExampleApiUsage() {
  const { data, loading, error, execute } = useApi();

  // Example 1: Fetch data on component mount
  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    // The token is automatically added by ApiService
    await execute(() => ApiService.get('/user'));
  };

  // Example 2: POST request to create/update data
  const updateProfile = async () => {
    const result = await execute(() => 
      ApiService.post('/profile/update', {
        name: 'John Doe',
        email: 'john@example.com'
      })
    );
    
    if (result) {
      console.log('Profile updated successfully');
    }
  };

  // Example 3: Direct API call without hook
  const deleteItem = async (itemId: number) => {
    const response = await ApiService.delete(`/items/${itemId}`);
    if (response.success) {
      console.log('Item deleted');
    } else {
      console.error('Error:', response.error);
    }
  };

  // Example 4: Custom endpoint
  const fetchCustomData = async () => {
    await execute(() => ApiService.get('/custom-endpoint'));
  };

  if (loading) {
    return <ActivityIndicator size="large" />;
  }

  if (error) {
    return (
      <View>
        <Text>Error: {error}</Text>
        <Button title="Retry" onPress={loadUserData} />
      </View>
    );
  }

  return (
    <View>
      <Text>Data: {JSON.stringify(data, null, 2)}</Text>
      <Button title="Update Profile" onPress={updateProfile} />
    </View>
  );
}

/*
 * IMPORTANT NOTES:
 * 
 * 1. All API calls through ApiService automatically:
 *    - Add the JWT token to the Authorization header
 *    - Refresh the token if it expires (401 response)
 *    - Retry the failed request with the new token
 * 
 * 2. Available methods:
 *    - ApiService.get(endpoint)
 *    - ApiService.post(endpoint, data)
 *    - ApiService.put(endpoint, data)
 *    - ApiService.delete(endpoint)
 *    - ApiService.login(credentials)
 *    - ApiService.logout()
 *    - ApiService.getUser()
 * 
 * 3. Token is automatically saved on login
 * 4. Token is automatically refreshed when expired
 * 5. User is logged out if refresh fails
 */

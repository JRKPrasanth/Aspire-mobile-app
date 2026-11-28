import React from 'react';
import {Pressable} from 'react-native';
import {
  CardStyleInterpolators,
  StackNavigationOptions,
} from '@react-navigation/stack';
import {useNavigation} from '@react-navigation/core';
import {DrawerActions} from '@react-navigation/native';

import {useData} from './useData';
import {useTranslation} from './useTranslation';

import Image from '../components/Image';
import Text from '../components/Text';
import useTheme from '../hooks/useTheme';
import Button from '../components/Button';
import Block from '../components/Block';

export default () => {
  const {t} = useTranslation();
  const {user} = useData();
  const navigation = useNavigation();
  const {icons, colors, sizes} = useTheme();
  const openSupportChat = () => navigation.navigate('SupportChat' as never);

  const renderChatAction = () => (
    <Pressable
      style={({pressed}) => [
        {
          width: 42,
          height: 42,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(131,146,171,0.14)',
          borderWidth: 1,
          borderColor: 'rgba(131,146,171,0.18)',
          opacity: pressed ? 0.6 : 1,
        },
      ]}
      onPress={openSupportChat}>
      <Image
        source={icons.chat}
        radius={0}
        color={colors.icon}
        width={20}
        height={20}
      />
    </Pressable>
  );

  const menu = {
    headerStyle: {elevation: 0},
    headerTitleAlign: 'left',
    headerTitleContainerStyle: {marginLeft: -sizes.sm},
    headerLeftContainerStyle: {paddingLeft: sizes.s},
    headerRightContainerStyle: {paddingRight: sizes.s},
    cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
    headerTitle: () => {
      const userName = (user?.first_name || user?.name || 'User').trim();
      const displayName = userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase();
      return (
        <Text style={{fontSize: 24, fontWeight: '600', color: '#000'}} >{`Hi, ${displayName}`}</Text>
      );
    },
    headerLeft: () => (
      <Button onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}>
        <Image source={icons.menu} radius={0} color={colors.icon} />
      </Button>
    ),
    headerRight: () => (
      <Block row flex={0} align="center" justify="flex-end" marginRight={sizes.padding}>
        {renderChatAction()}
      </Block>
    ),
  } as StackNavigationOptions;

  const options = {
    stack: menu,
    components: {
      ...menu,
      headerTitle: () => (
        <Text p white>
          {t('navigation.components')}
        </Text>
      ),
      headerRight: () => null,
      headerLeft: () => (
        <Button
          onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}>
          <Image source={icons.menu} radius={0} color={colors.white} />
        </Button>
      ),
    },
    pro: {
      ...menu,
      headerTransparent: true,
      headerTitle: () => (
        <Text p white semibold>
          {t('pro.title')}
        </Text>
      ),
      headerRight: () => null,
      headerLeft: () => (
        <Button
          onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}>
          <Image source={icons.menu} radius={0} color={colors.white} />
        </Button>
      ),
    },
    back: {
      ...menu,
      headerRight: () => null,
      headerLeft: () => (
        <Button onPress={() => navigation.goBack()}>
          <Image
            radius={0}
            width={10}
            height={18}
            color={colors.icon}
            source={icons.arrow}
            transform={[{rotate: '180deg'}]}
          />
        </Button>
      ),
    },
    profile: {
      ...menu,
      headerRight: () => (
        <Block row flex={0} align="center" marginRight={sizes.padding}>
          <Block marginRight={sizes.sm}>
            {renderChatAction()}
          </Block>
          <Pressable
            style={({pressed}) => [{
              opacity: pressed ? 0.6 : 1,
            }]}
            onPress={() =>
              navigation.navigate('Profile' as never)
            }>
            <Image
              radius={6}
              width={24}
              height={24}
              source={{uri: user.avatar}}
            />
          </Pressable>
        </Block>
      ),
    },
    support: {
      ...menu,
      headerTitle: () => (
        <Text p semibold>
          Support Chat
        </Text>
      ),
      headerRight: () => null,
    },
  };

  return options;
};

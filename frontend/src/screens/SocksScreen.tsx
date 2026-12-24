import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Body, Button, Hill, Loading, SockPicture, Stone, Title, alcoveSize, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { socksAPI } from '../services/api';
import { Sock } from '../types';
import { theme } from '../theme';
import { formatDate, isRecent } from '../utils/dates';

export default function SocksScreen({ navigation }: any) {
  const [socks, setSocks] = useState<Sock[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const token = useImageToken();
  const { width } = useWindowDimensions();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = async () => {
    try {
      setSocks(await socksAPI.list());
      setState('ready');
    } catch (error) {
      console.error('Failed to load socks:', error);
      setState((current) => (current === 'ready' ? current : 'failed'));
    } finally {
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  // A new sock appears as a photo first. Look again until its background is gone.
  useEffect(() => {
    if (socks.some((sock) => sock.is_processing_complete === false && isRecent(sock.created_at, 120))) {
      timer.current = setTimeout(load, 4000);
    }
    return () => clearTimeout(timer.current);
  }, [socks]);

  if (state === 'loading' || token === null) {
    return <Loading label="Opening the gate..." />;
  }

  const edge = pageEdge(width);
  const available = width - edge * 2;
  const columns = Math.min(6, Math.max(3, Math.floor(available / 180)));
  const gap = width < 720 ? 8 : 20;
  const stone = Math.floor((available - gap * (columns - 1)) / columns);

  const header = (
    <View>
      <View style={[styles.sky, { paddingHorizontal: edge }]}>
        <Title>{state === 'failed' ? 'The gate is stuck' : socks.length ? 'Your graveyard' : 'Nobody lies here yet'}</Title>
        <Body style={styles.intro}>
          {state === 'failed'
            ? 'Your socks could not be loaded. They are still there, so try again in a moment.'
            : socks.length
            ? `${socks.length} ${socks.length === 1 ? 'sock is' : 'socks are'} waiting for the other half.`
            : 'Next time a sock comes out of the wash alone, give it a place here.'}
        </Body>
        {state === 'failed' ? (
          <Button label="Try again" onPress={load} />
        ) : (
          <Button label="Bury a sock" onPress={() => navigation.navigate('Upload')} />
        )}
      </View>
      <Hill />
      {state === 'ready' && socks.length === 0 && (
        <View style={[styles.row, { paddingHorizontal: edge }]}>
          <Stone width={Math.min(200, available / 2)} />
        </View>
      )}
    </View>
  );

  return (
    <FlatList
      style={styles.page}
      contentContainerStyle={styles.list}
      data={socks}
      key={columns}
      numColumns={columns}
      keyExtractor={(sock) => String(sock.id)}
      columnWrapperStyle={[styles.row, { gap, paddingHorizontal: edge }]}
      ListHeaderComponent={header}
      ListFooterComponent={<View style={styles.grass} />}
      ListFooterComponentStyle={styles.grass}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      renderItem={({ item, index }) => (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Sock ${item.user_sequence_id}, buried on ${formatDate(item.created_at)}`}
          onPress={() => navigation.navigate('SockDetail', { sockId: item.id })}
          style={({ hovered, pressed }: any) => ({
            transform: [{ translateY: (index % columns) % 2 === 0 ? 8 : 0 }, { translateY: hovered || pressed ? -4 : 0 }],
          })}
        >
          <Stone width={stone} inscription={`No. ${item.user_sequence_id}`}>
            <SockPicture
              cutout={item.is_processing_complete === false ? undefined : socksAPI.getCutoutUrl(item.id, token)}
              photo={socksAPI.getImageUrl(item.id, token, true)}
              {...alcoveSize(stone)}
            />
          </Stone>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  list: {
    flexGrow: 1,
  },
  sky: {
    paddingTop: 24,
    paddingBottom: 12,
  },
  intro: {
    marginTop: 8,
    marginBottom: 20,
  },
  row: {
    paddingBottom: 24,
    backgroundColor: theme.colors.moss,
  },
  grass: {
    flexGrow: 1,
    minHeight: 32,
    backgroundColor: theme.colors.moss,
  },
});

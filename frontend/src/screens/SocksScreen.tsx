import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ProbablePairs, { PANEL_WIDTH } from '../components/ProbablePairs';
import { Body, Button, Hill, Loading, SockPicture, Stone, Title, alcoveSize, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { matchesAPI, socksAPI } from '../services/api';
import { Match, Sock, SuggestedPair } from '../types';
import { theme } from '../theme';
import { formatDate, isRecent } from '../utils/dates';

export default function SocksScreen({ navigation }: any) {
  const [socks, setSocks] = useState<Sock[]>([]);
  const [pairs, setPairs] = useState<SuggestedPair[]>([]);
  const [latest, setLatest] = useState<Match | null>(null); // the pair that was reunited just now
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const token = useImageToken();
  const { width } = useWindowDimensions();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const loadPairs = async () => {
    try {
      setPairs(await matchesAPI.suggestions());
    } catch (error) {
      // The graveyard works fine without suggestions
      console.warn('Could not load suggestions:', error);
    }
  };

  const load = async () => {
    try {
      // Together, so that the page doesn't shift when the suggestions arrive
      const [list] = await Promise.all([socksAPI.list(), loadPairs()]);
      setSocks(list);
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
      setLatest(null);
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
  const beside = width >= 1000;
  const panel = pairs.length === 0 && !latest ? null : (
    <ProbablePairs
      pairs={pairs}
      latest={latest}
      token={token}
      edge={edge}
      beside={beside}
      onReunited={(pair, match) => {
        setLatest(match);
        const gone = [pair.sock1.id, pair.sock2.id];
        setSocks((current) => current.filter((sock) => !gone.includes(sock.id)));
        loadPairs();
      }}
      onRejected={() => loadPairs()}
      onVisit={(matchId) => navigation.navigate('MatchDetail', { matchId })}
    />
  );
  const listPadding = { paddingLeft: edge, paddingRight: beside && panel ? 36 : edge };
  const available = width - edge * 2 - (beside && panel ? PANEL_WIDTH : 0);
  const columns = Math.min(6, Math.max(3, Math.floor(available / 180)));
  const gap = width < 720 ? 8 : 20;
  const stone = Math.floor((available - gap * (columns - 1)) / columns);

  const header = (
    <View>
      <View style={[styles.sky, listPadding]}>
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
      {!beside && panel}
      <Hill />
      {!beside && panel && socks.length > 0 && (
        <View style={[styles.row, listPadding]}>
          <Title small>Single socks</Title>
        </View>
      )}
      {state === 'ready' && socks.length === 0 && (
        <View style={[styles.row, listPadding]}>
          <Stone width={Math.min(200, available / 2)} />
        </View>
      )}
    </View>
  );

  const graves = (
    <FlatList
      style={styles.page}
      contentContainerStyle={styles.list}
      data={socks}
      key={columns}
      numColumns={columns}
      keyExtractor={(sock) => String(sock.id)}
      columnWrapperStyle={[styles.row, { gap }, listPadding]}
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

  return (
    <View style={styles.columns}>
      {graves}
      {beside && panel}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: theme.colors.background,
  },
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

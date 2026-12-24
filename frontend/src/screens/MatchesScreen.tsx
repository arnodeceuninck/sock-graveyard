import React, { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Clothesline from '../components/Clothesline';
import { Body, Button, Loading, Title, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { matchesAPI } from '../services/api';
import { Match } from '../types';
import { theme } from '../theme';
import { formatDate } from '../utils/dates';

export default function MatchesScreen({ navigation }: any) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const token = useImageToken();
  const { width } = useWindowDimensions();

  const load = async () => {
    try {
      setMatches(await matchesAPI.list());
      setState('ready');
    } catch (error) {
      console.error('Failed to load reunions:', error);
      setState((current) => (current === 'ready' ? current : 'failed'));
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  if (state === 'loading' || token === null) {
    return <Loading label="Taking in the laundry..." />;
  }

  const edge = pageEdge(width);
  const columns = width >= 1000 ? 3 : width >= 720 ? 2 : 1;
  const cell = (width - edge * 2) / columns;

  const header = (
    <View style={[styles.header, { paddingHorizontal: edge }]}>
      <Title>{state === 'failed' ? 'The line is tangled' : matches.length ? 'Together again' : 'No reunions yet'}</Title>
      <Body style={styles.intro}>
        {state === 'failed'
          ? 'Your pairs could not be loaded. Try again in a moment.'
          : matches.length
          ? `${matches.length} ${matches.length === 1 ? 'pair' : 'pairs'} made it back to the drawer.`
          : 'When a buried sock finds its other half, the two of them hang here.'}
      </Body>
      {state === 'failed' && <Button label="Try again" onPress={load} />}
      {state === 'ready' && matches.length === 0 && (
        <>
          <Button label="Bury a sock" onPress={() => navigation.navigate('Upload')} />
          <Image source={require('../../assets/landing/reunite.webp')} style={styles.empty} resizeMode="contain" />
        </>
      )}
    </View>
  );

  return (
    <FlatList
      style={styles.page}
      data={matches}
      key={columns}
      numColumns={columns}
      keyExtractor={(match) => String(match.id)}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      columnWrapperStyle={columns > 1 ? { paddingHorizontal: edge } : undefined}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Pair ${item.user_sequence_id}, reunited on ${formatDate(item.matched_at)}`}
          onPress={() => navigation.navigate('MatchDetail', { matchId: item.id })}
          style={({ hovered, pressed }: any) => [styles.pair, { width: columns > 1 ? cell : width }, (hovered || pressed) && styles.active]}
        >
          <Clothesline sockIds={[item.sock1_id, item.sock2_id]} token={token} size={Math.min(130, cell / 2 - 24)} />
          <Body style={styles.name}>Pair {item.user_sequence_id}</Body>
          <Body style={styles.date}>Reunited on {formatDate(item.matched_at)}</Body>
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
    paddingBottom: 32,
  },
  header: {
    paddingTop: 24,
    paddingBottom: 28,
  },
  intro: {
    marginTop: 8,
    marginBottom: 12,
  },
  empty: {
    width: 220,
    height: 250,
    marginTop: 36,
  },
  pair: {
    paddingBottom: 40,
  },
  active: {
    opacity: 0.8,
  },
  name: {
    marginTop: 12,
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 21,
    color: theme.colors.text,
  },
  date: {
    textAlign: 'center',
  },
});

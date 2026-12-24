import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Clothesline from '../components/Clothesline';
import { Body, Button, Loading, TextButton, Title, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { matchesAPI } from '../services/api';
import { Match } from '../types';
import { theme } from '../theme';
import { Alert } from '../utils/alert';
import { formatDate } from '../utils/dates';

export default function MatchDetailScreen({ route, navigation }: any) {
  const { matchId } = route.params;
  const [match, setMatch] = useState<Match | null>(null);
  const [failed, setFailed] = useState(false);
  const token = useImageToken();
  const { width } = useWindowDimensions();

  const goToReunions = () => navigation.navigate('MainTabs', { screen: 'Matches' });

  useEffect(() => {
    setMatch(null);
    setFailed(false);
    matchesAPI.get(matchId).then(setMatch, (error) => {
      console.error('Failed to load pair:', error);
      setFailed(true);
    });
  }, [matchId]);

  const undo = (keepSocks: boolean) => {
    const action = async () => {
      try {
        await matchesAPI.delete(matchId, keepSocks);
        goToReunions();
      } catch (error: any) {
        Alert.alert('That did not work', error.response?.data?.detail || 'Try again in a moment.');
      }
    };
    Alert.alert(
      keepSocks ? 'Separate this pair?' : 'Remove both socks?',
      keepSocks ? 'Both socks go back to your graveyard.' : 'Both socks and their photos are deleted for good.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: keepSocks ? 'Separate' : 'Remove', style: 'destructive', onPress: action },
      ]
    );
  };

  const edge = pageEdge(width);

  if (failed) {
    return (
      <View style={[styles.page, { paddingHorizontal: edge, paddingTop: 24 }]}>
        <Title>This line is empty</Title>
        <Body style={styles.text}>The pair was separated, or it could not be loaded.</Body>
        <Button label="Back to your reunions" onPress={goToReunions} />
      </View>
    );
  }
  if (!match || token === null) {
    return <Loading label="Taking in the laundry..." />;
  }

  const size = Math.min(230, (width - edge * 2 - 12) / 2);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={{ paddingHorizontal: edge }}>
        <Title>Pair {match.user_sequence_id}</Title>
        <Body style={styles.text}>Reunited on {formatDate(match.matched_at)}.</Body>
      </View>

      <Clothesline sockIds={[match.sock1.id, match.sock2.id]} token={token} size={size} />
      <View style={styles.names}>
        {[match.sock1, match.sock2].map((sock) => (
          <View key={sock.id} style={{ width: size }}>
            <Body style={styles.name}>Sock {sock.user_sequence_id}</Body>
            <Body style={styles.date}>Buried on {formatDate(sock.created_at)}</Body>
          </View>
        ))}
      </View>

      <View style={[styles.actions, { paddingHorizontal: edge }]}>
        <Button label="Separate them" kind="outline" onPress={() => undo(true)} />
        <Body>Not a pair after all? Both go back to your graveyard.</Body>
        <TextButton label="Remove both socks" danger onPress={() => undo(false)} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingTop: 24,
    paddingBottom: 48,
  },
  text: {
    marginTop: 8,
    marginBottom: 24,
  },
  names: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 12,
  },
  name: {
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 21,
    color: theme.colors.text,
  },
  date: {
    textAlign: 'center',
  },
  actions: {
    gap: 8,
    marginTop: 44,
  },
});

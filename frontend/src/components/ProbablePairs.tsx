import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Clothesline from './Clothesline';
import { Body, Button, TextButton, Title } from './ui';
import { matchesAPI } from '../services/api';
import { Match, SuggestedPair } from '../types';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

const CARD_WIDTH = 272;
const GUTTER = 36;
// Few enough to keep the graves within reach; the next ones move up after an answer
const STACKED = 3;
/** What the column takes from the graves, on top of the page's own edge */
export const PANEL_WIDTH = CARD_WIDTH + GUTTER * 2;

interface ProbablePairsProps {
  pairs: SuggestedPair[];
  latest: Match | null; // reunited just now
  token: string;
  edge: number; // space to the side of the page
  beside: boolean; // a column next to the graves, instead of a short list above them
  onReunited: (pair: SuggestedPair, match: Match) => void;
  onRejected: (pair: SuggestedPair) => void;
  onVisit: (matchId: number) => void;
}

/** Buried socks that look like each other's other half, ready to confirm */
export default function ProbablePairs({ pairs, latest, token, edge, beside, onReunited, onRejected, onVisit }: ProbablePairsProps) {
  const [busy, setBusy] = useState(false);

  const answer = async (pair: SuggestedPair, together: boolean) => {
    const socks = { sock1_id: pair.sock1.id, sock2_id: pair.sock2.id };
    setBusy(true);
    try {
      if (together) {
        onReunited(pair, await matchesAPI.create(socks));
      } else {
        await matchesAPI.reject(socks);
        onRejected(pair);
      }
    } catch (error: any) {
      Alert.alert('That did not work', error.response?.data?.detail || 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const choices = (pair: SuggestedPair) => (
    <>
      <Button label="Reunite" onPress={() => answer(pair, true)} disabled={busy} style={styles.reunite} />
      <TextButton label="Not a pair" onPress={() => answer(pair, false)} disabled={busy} />
    </>
  );

  const intro = (
    <View style={{ paddingHorizontal: beside ? 0 : edge }}>
      <Title small>Probably pairs</Title>
      <View accessibilityLiveRegion="polite">
        {latest ? (
          <TextButton label={`Pair ${latest.user_sequence_id} is back in the drawer`} onPress={() => onVisit(latest.id)} />
        ) : (
          <Body style={styles.hint}>These look a lot alike. Do they belong together?</Body>
        )}
      </View>
      {pairs.length === 0 && <Body>No other lookalikes for now.</Body>}
    </View>
  );

  if (beside) {
    return (
      <ScrollView style={[styles.column, { width: GUTTER + CARD_WIDTH + edge }]} contentContainerStyle={styles.columnContent}>
        {intro}
        {pairs.map((pair) => (
          <View key={`${pair.sock1.id}-${pair.sock2.id}`} style={styles.card}>
            <Clothesline sockIds={[pair.sock1.id, pair.sock2.id]} token={token} size={118} />
            <Body style={styles.names}>
              No. {pair.sock1.user_sequence_id} and No. {pair.sock2.user_sequence_id}, {Math.round(pair.similarity * 100)}% alike
            </Body>
            <View style={styles.choices}>{choices(pair)}</View>
          </View>
        ))}
      </ScrollView>
    );
  }
  return (
    <View style={styles.stack}>
      {intro}
      {pairs.slice(0, STACKED).map((pair) => (
        <View key={`${pair.sock1.id}-${pair.sock2.id}`} style={[styles.row, { paddingHorizontal: edge }]}>
          <View style={styles.rowLine}>
            <Clothesline sockIds={[pair.sock1.id, pair.sock2.id]} token={token} size={80} />
          </View>
          <View style={styles.rowWords}>
            <Body style={styles.rowNames}>
              No. {pair.sock1.user_sequence_id} and {pair.sock2.user_sequence_id}
            </Body>
            <Body>{Math.round(pair.similarity * 100)}% alike</Body>
            {choices(pair)}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: theme.colors.background,
  },
  columnContent: {
    paddingTop: 34,
    paddingLeft: GUTTER,
    paddingBottom: 40,
    width: GUTTER + CARD_WIDTH,
  },
  stack: {
    marginTop: 40,
    marginBottom: 48,
  },
  hint: {
    paddingVertical: 4,
  },
  card: {
    width: CARD_WIDTH,
    marginTop: 20,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginTop: 24,
  },
  rowLine: {
    width: 184,
  },
  rowWords: {
    flex: 1,
  },
  rowNames: {
    fontWeight: '600',
    color: theme.colors.text,
  },
  names: {
    marginTop: 10,
    marginBottom: 8,
    textAlign: 'center',
  },
  choices: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  reunite: {
    marginTop: 4,
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
});

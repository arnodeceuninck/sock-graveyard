import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Clothesline from './Clothesline';
import { Body, Button, SockPicture, Stone, TextButton, Title, alcoveSize, pageEdge } from './ui';
import { matchesAPI, socksAPI } from '../services/api';
import { SockMatch } from '../types';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

interface SimilarSocksListProps {
  matches: SockMatch[];
  sourceSockId: number; // the sock whose other half we're looking for
  token: string;
  onSockPress: (sockId: number) => void;
  onMatchCreated: (matchId: number) => void;
}

/** The buried socks that look most like this one, on their own patch of the hill */
export default function SimilarSocksList({ matches, sourceSockId, token, onSockPress, onMatchCreated }: SimilarSocksListProps) {
  const { width } = useWindowDimensions();
  const [candidate, setCandidate] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const available = width - pageEdge(width) * 2;
  const columns = Math.min(5, Math.max(3, Math.floor(available / 180)));
  const gap = width < 720 ? 8 : 20;
  const stone = Math.floor((available - gap * (columns - 1)) / columns);

  const reunite = async () => {
    if (!candidate) return;
    setIsSaving(true);
    try {
      const match = await matchesAPI.create({ sock1_id: sourceSockId, sock2_id: candidate });
      setCandidate(null);
      onMatchCreated(match.id);
    } catch (error: any) {
      Alert.alert('Could not reunite them', error.response?.data?.detail || 'Try again in a moment.');
    } finally {
      setIsSaving(false);
    }
  };

  const rejectCandidate = () => {
    // Only keeps it out of the suggestions, so there's no need to wait or to bother anyone if it fails
    matchesAPI.reject({ sock1_id: sourceSockId, sock2_id: candidate! }).catch(console.warn);
    setCandidate(null);
  };

  return (
    <View>
      <Title small>Is one of these its other half?</Title>
      <Body style={styles.hint}>The closest lookalikes come first. Pick one to compare them.</Body>

      <View style={[styles.graves, { columnGap: gap }]}>
        {matches.map((item) => (
          <Pressable
            key={item.sock_id}
            accessibilityRole="button"
            accessibilityLabel={`Compare with a buried sock, ${Math.round(item.similarity * 100)}% alike`}
            onPress={() => setCandidate(item.sock_id)}
            style={({ hovered, pressed }: any) => (hovered || pressed) && styles.raised}
          >
            <Stone width={stone} inscription={`${Math.round(item.similarity * 100)}% alike`}>
              <SockPicture
                cutout={socksAPI.getCutoutUrl(item.sock_id, token)}
                photo={socksAPI.getImageUrl(item.sock_id, token, true)}
                {...alcoveSize(stone)}
              />
            </Stone>
          </Pressable>
        ))}
      </View>

      <Modal visible={candidate !== null} transparent animationType="fade" onRequestClose={() => setCandidate(null)}>
        <View style={styles.overlay}>
          <View style={styles.panel}>
            {candidate !== null && <Clothesline sockIds={[sourceSockId, candidate]} token={token} size={130} />}
            <Title small style={styles.question}>Do these belong together?</Title>
            <View style={styles.choices}>
              <Button label={isSaving ? 'Reuniting...' : 'Reunite them'} onPress={reunite} disabled={isSaving} />
              <Button label="Not a pair" kind="outline" onPress={rejectCandidate} disabled={isSaving} />
            </View>
            <TextButton
              label="Visit the buried one first"
              disabled={isSaving}
              onPress={() => {
                const sockId = candidate!;
                setCandidate(null);
                onSockPress(sockId);
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    marginTop: 4,
    marginBottom: 20,
    color: theme.colors.text,
  },
  graves: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 20,
  },
  raised: {
    transform: [{ translateY: -4 }],
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(14, 16, 30, 0.88)',
  },
  panel: {
    width: '100%',
    maxWidth: 440,
    padding: 28,
    borderRadius: 4,
    backgroundColor: theme.colors.surfaceLight,
  },
  question: {
    marginTop: 20,
    marginBottom: 16,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 8,
  },
});

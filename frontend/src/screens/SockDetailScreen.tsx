import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import SimilarSocksList from '../components/SimilarSocksList';
import { Body, Button, Hill, Loading, SockPicture, Stone, TextButton, Title, alcoveSize, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { socksAPI } from '../services/api';
import { Sock, SockMatch } from '../types';
import { theme } from '../theme';
import { Alert } from '../utils/alert';
import { formatDate, formatTime, isRecent } from '../utils/dates';

const parsePalette = (palette?: string | null): string[] => {
  try {
    const colours = JSON.parse(palette || '[]');
    return Array.isArray(colours) ? colours : [];
  } catch {
    return [];
  }
};

export default function SockDetailScreen({ route, navigation }: any) {
  const { sockId } = route.params;
  const [sock, setSock] = useState<Sock | null>(null);
  const [turning, setTurning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lookalikes, setLookalikes] = useState<SockMatch[]>([]);
  const token = useImageToken();
  const { width } = useWindowDimensions();

  const goToGraveyard = () => navigation.navigate('MainTabs', { screen: 'Socks' });

  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout>;

    const load = async (first: boolean) => {
      try {
        const data = await socksAPI.get(sockId);
        if (!current) return;
        setSock(data);
        if (data.is_processing_complete === false && isRecent(data.created_at, 120)) {
          timer = setTimeout(() => load(false), 4000);
        }
        if (first && !data.is_matched) {
          const matches = await socksAPI.searchBySockId(sockId);
          if (current) setLookalikes(matches);
        }
      } catch (error) {
        console.error('Failed to load sock:', error);
        if (current && first) setFailed(true);
      }
    };

    setSock(null);
    setFailed(false);
    setLookalikes([]);
    load(true);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [sockId]);

  const handleTurn = async () => {
    setTurning(true);
    try {
      setSock(await socksAPI.turn(sockId));
    } catch (error: any) {
      Alert.alert('Could not turn it', error.response?.data?.detail || 'Try again in a moment.');
    } finally {
      setTurning(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Remove this sock?', 'The sock and its photos are deleted for good.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await socksAPI.delete(sockId);
            goToGraveyard();
          } catch (error: any) {
            Alert.alert('Could not remove it', error.response?.data?.detail || 'Try again in a moment.');
          }
        },
      },
    ]);
  };

  const edge = pageEdge(width);
  const wide = width >= 720;
  const stone = wide ? 320 : Math.min(250, width - edge * 2);

  if (failed && !sock) {
    return (
      <View style={[styles.page, { paddingHorizontal: edge, paddingTop: 24 }]}>
        <Title>This grave is empty</Title>
        <Body style={styles.text}>The sock was removed, or it could not be loaded.</Body>
        <Button label="Back to your graveyard" onPress={goToGraveyard} />
      </View>
    );
  }
  if (!sock || token === null) {
    return <Loading label="Finding the grave..." />;
  }

  const palette = parsePalette(sock.color_palette);
  const ready = sock.is_processing_complete !== false;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={[styles.sky, wide && styles.skyWide, { paddingHorizontal: edge }]}>
        <View style={[styles.words, wide && styles.wordsWide]}>
          <Title>Sock {sock.user_sequence_id}</Title>
          <Body style={styles.text}>
            Buried on {formatDate(sock.created_at)} at {formatTime(sock.created_at)}.{' '}
            {sock.is_matched ? 'Reunited with its other half since.' : 'Still waiting for its other half.'}
          </Body>
          {!ready && isRecent(sock.created_at, 120) && <Body style={styles.text}>The background is still being cut away.</Body>}
          {ready && !sock.has_cutout && (
            <Body style={styles.text}>It looks too much like its background to cut it out, so you see the photo.</Body>
          )}
          <View style={styles.evidence}>
            <Image
              source={{ uri: socksAPI.getImageUrl(sock.id, token, true) }}
              style={styles.photo}
              accessibilityLabel="The original photo"
            />
            {palette.length > 0 && (
              <View style={styles.palette} accessibilityLabel={`Colours: ${palette.join(', ')}`}>
                {palette.map((colour, index) => (
                  <View key={index} style={[styles.swatch, { backgroundColor: colour }]} />
                ))}
              </View>
            )}
          </View>
        </View>

        <View style={styles.grave}>
          <Stone width={stone} inscription={`No. ${sock.user_sequence_id}`}>
            <SockPicture
              cutout={sock.has_cutout ? socksAPI.getCutoutUrl(sock.id, token, sock.cutout_angle) : undefined}
              photo={socksAPI.getImageUrl(sock.id, token, true)}
              {...alcoveSize(stone)}
            />
          </Stone>
          {sock.has_cutout && <TextButton label="Turn the sock" onPress={handleTurn} disabled={turning} />}
        </View>
        <View style={styles.hill} pointerEvents="none">
          <Hill height={72} />
        </View>
      </View>

      <View style={[styles.ground, { paddingHorizontal: edge }]}>
        {lookalikes.length > 0 && (
          <SimilarSocksList
            matches={lookalikes}
            sourceSockId={sock.id}
            token={token}
            onSockPress={(id) => navigation.push('SockDetail', { sockId: id })}
            // Replaced, so that going back leads to the graveyard
            onMatchCreated={(matchId) => navigation.replace('MatchDetail', { matchId })}
          />
        )}
        {!sock.is_matched && (
          <View style={styles.remove}>
            <TextButton label="Remove this sock" danger onPress={handleDelete} />
          </View>
        )}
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
    flexGrow: 1,
  },
  sky: {
    paddingTop: 24,
  },
  skyWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 48,
  },
  words: {
    zIndex: 1,
  },
  wordsWide: {
    flex: 1,
    maxWidth: 540,
    paddingBottom: 72,
  },
  text: {
    marginTop: 8,
    marginBottom: 16,
  },
  evidence: {
    flexDirection: 'row',
    gap: 16,
  },
  photo: {
    width: 132,
    height: 132,
    borderRadius: 4,
    backgroundColor: theme.colors.surface,
  },
  palette: {
    width: 32,
    height: 132,
    borderRadius: 4,
    overflow: 'hidden',
  },
  swatch: {
    flex: 1,
  },
  grave: {
    zIndex: 1,
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 8,
  },
  hill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  ground: {
    flexGrow: 1,
    paddingTop: 24,
    paddingBottom: 48,
    backgroundColor: theme.colors.moss,
  },
  remove: {
    marginTop: 36,
  },
});

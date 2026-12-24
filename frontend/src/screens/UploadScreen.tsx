import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import SimilarSocksList from '../components/SimilarSocksList';
import { Body, Button, Hill, Stone, TextButton, Title, alcoveSize, pageEdge } from '../components/ui';
import { useImageToken } from '../hooks/useImageToken';
import { socksAPI } from '../services/api';
import { Sock, SockMatch } from '../types';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

export default function UploadScreen({ navigation }: any) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [sock, setSock] = useState<Sock | null>(null);
  const [lookalikes, setLookalikes] = useState<SockMatch[] | null>(null); // null: not looked yet
  const [isUploading, setIsUploading] = useState(false);
  const token = useImageToken();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (sock) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [sock]);

  const reset = () => {
    setPhoto(null);
    setSock(null);
    setLookalikes(null);
  };

  const bury = async (uri: string) => {
    reset();
    setPhoto(uri);
    setIsUploading(true);
    try {
      const buried = await socksAPI.upload(uri);
      setSock(buried);
      try {
        setLookalikes(await socksAPI.searchBySockId(buried.id));
      } catch (error) {
        // The sock is safe; its own page can look again
        console.warn('Could not look for lookalikes:', error);
      }
    } catch (error: any) {
      setPhoto(null);
      const detail = error.response?.data?.detail;
      Alert.alert('The burial failed', typeof detail === 'string' ? detail : 'Check your connection and try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const pick = async (from: 'camera' | 'library') => {
    const { status } = from === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission needed',
        from === 'camera'
          ? 'Allow the camera in your settings to photograph a sock.'
          : 'Allow access to your photos in your settings to choose one.'
      );
      return;
    }

    const options = { mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: false, quality: 0.8 };
    const result = from === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets[0]) await bury(result.assets[0].uri);
  };

  const edge = pageEdge(width);
  const wide = width >= 720;
  const stone = wide ? 300 : Math.min(230, width - edge * 2);

  let title = 'Bury a sock';
  let text = 'Lay a single sock flat, on a surface with a different colour, and take its picture. It is then compared with every sock you buried before.';
  if (isUploading) {
    title = 'Digging...';
    text = 'Your sock is being buried and compared with the others.';
  } else if (sock) {
    title = `Sock ${sock.user_sequence_id} is at rest`;
    text = lookalikes?.length
      ? 'It has its own headstone now. Check below whether its other half was already here.'
      : 'It has its own headstone now. Nobody else is waiting here yet, so its other half still has to turn up.';
  }

  return (
    <ScrollView ref={scroll} style={styles.page} contentContainerStyle={styles.content}>
      <View style={[styles.sky, wide && styles.skyWide, { paddingHorizontal: edge }]}>
        <View style={[styles.words, wide && styles.wordsWide]}>
          <Title>{title}</Title>
          <Body style={styles.text}>{text}</Body>
          {!isUploading && !sock && (
            <View style={styles.choices}>
              <Button label="Take a photo" onPress={() => pick('camera')} />
              <Button label="Choose a photo" kind="outline" onPress={() => pick('library')} />
            </View>
          )}
          {!isUploading && sock && (
            <View style={styles.choices}>
              <Button label="Bury another" onPress={reset} />
              <Button label="Go to your graveyard" kind="outline" onPress={() => { reset(); navigation.navigate('Socks'); }} />
            </View>
          )}
        </View>

        <View style={styles.grave}>
          <Stone width={stone} inscription={sock ? `No. ${sock.user_sequence_id}` : undefined}>
            {photo && <Image source={{ uri: photo }} style={[styles.photo, alcoveSize(stone)]} />}
            {isUploading && (
              <View style={styles.digging}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
              </View>
            )}
          </Stone>
        </View>
        <View style={styles.hill} pointerEvents="none">
          <Hill height={72} />
        </View>
      </View>

      <View style={[styles.ground, { paddingHorizontal: edge }]}>
        {sock && lookalikes && lookalikes.length > 0 && token !== null && (
          <SimilarSocksList
            matches={lookalikes}
            sourceSockId={sock.id}
            token={token}
            onSockPress={(sockId) => navigation.navigate('SockDetail', { sockId })}
            onMatchCreated={(matchId) => {
              reset();
              navigation.navigate('MatchDetail', { matchId });
            }}
          />
        )}
        {sock && lookalikes === null && !isUploading && (
          <TextButton label="Look for its other half" onPress={() => navigation.navigate('SockDetail', { sockId: sock.id })} />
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
    marginBottom: 20,
  },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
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
  photo: {
    borderRadius: 4,
  },
  digging: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 23, 43, 0.55)',
  },
  ground: {
    flexGrow: 1,
    paddingTop: 24,
    paddingBottom: 48,
    backgroundColor: theme.colors.moss,
  },
});

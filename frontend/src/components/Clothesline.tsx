import React from 'react';
import { StyleSheet, View } from 'react-native';
import Rope from './Rope';
import { SockPicture } from './ui';
import { socksAPI } from '../services/api';
import { theme } from '../theme';

interface ClotheslineProps {
  sockIds: number[];
  token: string;
  size: number; // width of one sock
}

/** Socks that belong together, pegged up next to each other */
export default function Clothesline({ sockIds, token, size }: ClotheslineProps) {
  return (
    <View>
      <Rope />
      <View style={styles.socks}>
        {sockIds.map((id) => (
          <View key={id} style={styles.hanging}>
            <View style={styles.peg} />
            <SockPicture
              cutout={socksAPI.getCutoutUrl(id, token)}
              photo={socksAPI.getImageUrl(id, token, true)}
              width={size}
              height={size * 1.25}
              hanging
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  socks: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  hanging: {
    alignItems: 'center',
    paddingTop: 22,
  },
  peg: {
    position: 'absolute',
    zIndex: 1,
    top: 4,
    width: 9,
    height: 27,
    borderWidth: 2,
    borderColor: theme.colors.ink,
    borderRadius: 2,
    backgroundColor: theme.colors.peg,
  },
});

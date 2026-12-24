import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp } from 'react-native';
import { theme } from '../theme';

const { colors, fonts } = theme;

export const CONTENT_WIDTH = 1152;
export const pageEdge = (width: number) => Math.max(20, (width - CONTENT_WIDTH) / 2);

/** Text in the app's own typeface */
export function Body({ style, ...props }: TextProps) {
  return <Text {...props} style={[styles.body, style]} />;
}

export function Title({ style, small, ...props }: TextProps & { small?: boolean }) {
  return <Text accessibilityRole="header" {...props} style={[styles.title, small && styles.titleSmall, style]} />;
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'outline';
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, disabled, kind = 'primary', style }: ButtonProps) {
  const outline = kind === 'outline';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed, hovered }: any) => [
        styles.button,
        outline && styles.buttonOutline,
        (pressed || hovered) && (outline ? styles.buttonOutlineActive : styles.buttonActive),
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.buttonLabel, outline && styles.buttonLabelOutline]}>{label}</Text>
    </Pressable>
  );
}

export function TextButton({ label, onPress, disabled, danger }: ButtonProps & { danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.textButton, disabled && styles.disabled]}>
      <Text style={[styles.textButtonLabel, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

/** The curve where the night sky meets the grass */
export function Hill({ height = 56 }: { height?: number }) {
  return (
    <View style={[styles.hillClip, { height }]}>
      <View style={[styles.hill, { height: height * 2 }]} />
    </View>
  );
}

const PALE_EDGE: any = Platform.select({
  web: { filter: ['1px 0', '-1px 0', '0 1px', '0 -1px'].map((offset) => `drop-shadow(${offset} 0 ${colors.rope})`).join(' ') },
});

interface SockPictureProps {
  cutout?: string; // preferred: the sock without its background
  photo: string; // used while there is no cut-out
  width: number;
  height: number;
  hanging?: boolean; // starts at the top of its box, with a pale edge so that dark socks show at night
}

export function SockPicture({ cutout, photo, width, height, hanging }: SockPictureProps) {
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null); // height / width
  useEffect(() => {
    setFailed(false);
    setRatio(null);
  }, [cutout]);

  if (cutout && !failed && hanging) {
    const fitted = ratio === null ? height : Math.min(height, width * ratio);
    return (
      <View style={{ width, height }}>
        <Image
          source={{ uri: cutout }}
          style={[{ width, height: fitted }, PALE_EDGE]}
          resizeMode="contain"
          onError={() => setFailed(true)}
          onLoad={(event: any) => {
            const { width: w, height: h } = event.nativeEvent?.source ?? {};
            if (w && h) setRatio(h / w);
          }}
        />
      </View>
    );
  }

  if (cutout && !failed) {
    return <Image source={{ uri: cutout }} style={{ width, height }} resizeMode="contain" onError={() => setFailed(true)} />;
  }
  return <Image source={{ uri: photo }} style={{ width, height, borderRadius: 4 }} resizeMode="cover" />;
}

interface StoneProps {
  width: number;
  inscription?: string;
  children?: React.ReactNode;
}

/** A headstone. What lies under it goes in the alcove. */
export function Stone({ width, inscription, children }: StoneProps) {
  const height = (width * 420) / 405;
  return (
    <View style={{ width, height }}>
      <Image source={require('../../assets/landing/stone.webp')} style={{ position: 'absolute', width, height }} />
      <View style={[styles.alcove, { top: height * 0.22, left: width * 0.27, width: width * 0.46, height: height * 0.52 }]}>
        {children}
      </View>
      {inscription ? (
        <Text numberOfLines={1} style={[styles.inscription, { bottom: height * 0.058, fontSize: Math.min(26, Math.max(14, width * 0.1)) }]}>
          {inscription}
        </Text>
      ) : null}
    </View>
  );
}

export const alcoveSize = (width: number) => ({ width: width * 0.44, height: width * 0.5 });

export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Body style={{ marginTop: 16 }}>{label}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    fontFamily: fonts.body,
    fontSize: 19,
    lineHeight: 28,
    color: colors.textSecondary,
  },
  title: {
    fontFamily: fonts.display,
    fontWeight: '600',
    fontSize: 46,
    lineHeight: 48,
    color: colors.text,
  },
  titleSmall: {
    fontSize: 32,
    lineHeight: 36,
  },
  button: {
    alignSelf: 'flex-start',
    alignItems: 'center',
    paddingTop: 11,
    paddingBottom: 13,
    paddingHorizontal: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  buttonActive: {
    backgroundColor: colors.primaryLight,
  },
  buttonOutline: {
    backgroundColor: 'transparent',
  },
  buttonOutlineActive: {
    backgroundColor: colors.surfaceLight,
  },
  buttonLabel: {
    fontFamily: fonts.body,
    fontWeight: '600',
    fontSize: 20,
    lineHeight: 24,
    color: colors.ink,
  },
  buttonLabelOutline: {
    color: colors.primary,
  },
  textButton: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  textButtonLabel: {
    fontFamily: fonts.body,
    fontWeight: '600',
    fontSize: 19,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  disabled: {
    opacity: 0.5,
  },
  hillClip: {
    overflow: 'hidden',
  },
  hill: {
    position: 'absolute',
    top: 0,
    left: '-10%',
    right: '-10%',
    backgroundColor: colors.moss,
    // An ellipse on the web; close enough elsewhere
    borderTopLeftRadius: (fonts.body ? '50% 50%' : 400) as any,
    borderTopRightRadius: (fonts.body ? '50% 50%' : 400) as any,
  },
  alcove: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inscription: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.body,
    fontWeight: '600',
    color: colors.ink,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
});

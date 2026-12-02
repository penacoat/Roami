import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../../design/tokens';

export function WritePostcardButton({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Write a postcard"
      onPress={onPress}
      style={styles.button}
    >
      <Text style={styles.text}>+</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 30, color: palette.primary },
});

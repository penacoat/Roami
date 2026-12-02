import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { buttonOutline } from '../buttonStyles';
import { callApi } from '../../api';
import { fonts, palette, type } from '../../design/tokens';
import { INTEREST_CHOICES } from '../profile/profileForm';

interface Props {
  placeId: string;
  placeName: string;
  onSent: () => void;
}

// lets you write the postcard recommendation for a place
export function WritePostcard({ placeId, placeName, onSent }: Props) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');

  // tap a tag to pick it, tap again to unpick it
  function toggleTag(tag: string) {
    if (tags.includes(tag)) {
      setTags(tags.filter((item) => item !== tag));
    } else {
      setTags([...tags, tag]);
    }
  }

  async function send() {
    if (note.trim() === '') {
      setMessage('Please write a note before sending :)');
      return;
    }

    setSending(true);
    try {
      await callApi('createRecommendation', {
        placeId: placeId,
        description: note.trim(),
        tags: tags,
      });
      setNote('');
      setTags([]);
      setOpen(false);
      setMessage('Postcard sent! You can find it in Postcards.');
      onSent();
    } catch {
      setMessage('Could not send your postcard. Try again.');
    }
    setSending(false);
  }

  // button
  if (!open) {
    return (
      <View>
        <Pressable onPress={() => setOpen(true)} style={styles.button}>
          <Text style={styles.buttonText}>✎ Write a postcard</Text>
        </Pressable>
        <Text style={styles.message}>{message}</Text>
      </View>
    );
  }

  // open the form to write a postcard
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Postcard about {placeName}</Text>
      <TextInput
        accessibilityLabel="Your note"
        placeholder="What should a friend know about this place?"
        value={note}
        onChangeText={setNote}
        multiline
        style={[styles.input, styles.noteInput]}
      />
      <Text style={styles.label}>Tags</Text>
      <View style={styles.chips}>
        {INTEREST_CHOICES.map((tag) => (
          <Pressable
            key={tag}
            accessibilityRole="button"
            accessibilityState={{ selected: tags.includes(tag) }}
            onPress={() => toggleTag(tag)}
            style={[styles.chip, tags.includes(tag) && styles.chipOn]}
          >
            <Text style={[styles.chipText, tags.includes(tag) && styles.chipTextOn]}>{tag}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.message}>{message}</Text>
      <View style={styles.row}>
        <Pressable onPress={send} disabled={sending} style={[styles.button, styles.sendButton]}>
          <Text style={[styles.buttonText, styles.sendText]}>
            {sending ? 'Sending…' : 'Send postcard'}
          </Text>
        </Pressable>
        <Pressable onPress={() => setOpen(false)} style={styles.button}>
          <Text style={styles.buttonText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 14,
    gap: 8,
  },
  title: {
    color: palette.primary,
    fontFamily: fonts.serif,
    fontSize: 18,
  },
  input: {
    ...type.body,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 8,
    padding: 10,
  },
  label: { ...type.caption, color: palette.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    ...buttonOutline,
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 18,
  },
  chipOn: {
    backgroundColor: palette.primary,
  },
  chipText: {
    ...type.caption,
    color: palette.primary,
  },
  chipTextOn: {
    color: palette.card,
  },
  noteInput: {
    minHeight: 100,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    ...buttonOutline,
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  buttonText: {
    ...type.action,
    color: palette.primary,
  },
  sendButton: {
    backgroundColor: palette.primary,
  },
  sendText: {
    color: palette.card,
  },
  message: {
    ...type.caption,
    color: palette.ink,
  },
});

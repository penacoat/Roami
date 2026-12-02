import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { palette, type } from '../../design/tokens';
import { CommentList } from './commentList';

// reasons people can pick when reporting a postcard
const REPORT_REASONS = ['Spam', 'Offensive', 'Wrong information'];

interface Props {
  recommendationId: string;
  placeName: string;
  liked: boolean;
  likeCount: number;
  onToggleLike: () => Promise<void>;
}

// like, comment, and report buttons under a postcard
export function PostcardSocial({
  recommendationId,
  placeName,
  liked,
  likeCount,
  onToggleLike,
}: Props) {
  const [showComments, setShowComments] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [message, setMessage] = useState('');

  // like or unlike the postcard
  async function like() {
    try {
      await onToggleLike();
      setMessage('');
    } catch {
      setMessage('Could not update your like. Try again.');
    }
  }

  // report the postcard
  async function report(reason: string) {
    try {
      await callApi('reportContent', {
        contentType: 'recommendation',
        contentId: recommendationId,
        reason: reason,
      });
      setShowReport(false);
      setMessage('Thanks for reporting. A moderator will take a look.');
    } catch {
      setMessage('Could not send the report. Try again.');
    }
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            liked ? `Unlike postcard for ${placeName}` : `Like postcard for ${placeName}`
          }
          accessibilityState={{ selected: liked }}
          onPress={like}
          style={styles.button}
        >
          <Text style={[styles.buttonText, liked && styles.liked]}>
            {`${liked ? '♥' : '♡'} ${likeCount}`}
          </Text>
        </Pressable>
        <Pressable onPress={() => setShowComments(!showComments)} style={styles.button}>
          <Text style={styles.buttonText}>{showComments ? 'Hide comments' : 'Comments'}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Report postcard for ${placeName}`}
          onPress={() => setShowReport(!showReport)}
          style={styles.button}
        >
          <Text style={styles.reportText}>Report</Text>
        </Pressable>
      </View>

      {showReport && (
        <View style={styles.panel}>
          <Text style={styles.muted}>Why are you reporting this postcard?</Text>
          <View style={styles.row}>
            {REPORT_REASONS.map((reason) => (
              <Pressable key={reason} onPress={() => report(reason)} style={styles.button}>
                <Text style={styles.buttonText}>{reason}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {showComments && <CommentList targetType="recommendation" targetId={recommendationId} />}

      {message !== '' && <Text style={styles.muted}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  button: {
    ...buttonOutline,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  buttonText: { ...type.action, color: palette.primary },
  liked: { color: palette.red },
  reportText: { ...type.action, color: palette.muted },
  panel: {
    gap: 6,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 10,
  },
  muted: { ...type.caption, color: palette.muted },
});

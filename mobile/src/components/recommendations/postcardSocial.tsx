import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { callApi } from '../../api';
import { Bookmark } from '../../design/Bookmark';
import { CommentBubble, Heart } from '../../design/socialIcons';
import { palette, type } from '../../design/tokens';
import { CommentList } from './commentList';

// reasons people can pick when reporting a postcard
const REPORT_REASONS = ['Spam', 'Offensive', 'Wrong Information'];

interface Props {
  recommendationId: string;
  placeName: string;
  liked: boolean;
  likeCount: number;
  onToggleLike: () => Promise<void>;
  saved: boolean;
  onToggleSave: () => void;
  // the follow button, shown next to Report
  children?: React.ReactNode;
}

// like, comment, and report buttons under a postcard
export function PostcardSocial({
  recommendationId,
  placeName,
  liked,
  likeCount,
  onToggleLike,
  saved,
  onToggleSave,
  children,
}: Props) {
  const [showComments, setShowComments] = useState(false);
  // which panel is open: '' (none), 'comments', or 'report' - only one accessed at a time
  const [open, setOpen] = useState('');
  const [message, setMessage] = useState('');

  // tap a panel's button to open it, tap again to close it
  function toggle(panel: string) {
    setOpen(open === panel ? '' : panel);
  }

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
      setOpen('');
      setMessage('Thanks for reporting. A moderator will take a look.');
    } catch {
      setMessage('Could not send the report. Try again.');
    }
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        {/* heart and like count */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            liked ? `Unlike postcard for ${placeName}` : `Like postcard for ${placeName}`
          }
          accessibilityState={{ selected: liked }}
          onPress={like}
          style={[styles.small, styles.iconRow]}
        >
          <Heart liked={liked} />
          <Text style={styles.text}>{likeCount}</Text>
        </Pressable>

        {/* speech bubble opens the comments */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open === 'comments' ? 'Hide comments' : 'Show comments'}
          onPress={() => toggle('comments')}
          style={styles.small}
        >
          <CommentBubble open={open === 'comments'} />
        </Pressable>

        {/* bookmark saves the postcard, same icon as on Places */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            saved ? `Unsave postcard for ${placeName}` : `Save postcard for ${placeName}`
          }
          accessibilityState={{ selected: saved }}
          onPress={onToggleSave}
          style={styles.small}
        >
          <Bookmark saved={saved} />
        </Pressable>

        {/* pushes Follow and Report to the right side */}
        <View style={styles.spacer} />

        {children}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Report postcard for ${placeName}`}
          onPress={() => toggle('report')}
          style={styles.small}
        >
          <Text style={styles.muted}>Report</Text>
        </Pressable>
      </View>

      {open === 'report' && (
        <View style={styles.panel}>
          <Text style={styles.muted}>Why are you reporting this postcard?</Text>
          <View style={styles.row}>
            {REPORT_REASONS.map((reason) => (
              <Pressable key={reason} onPress={() => report(reason)} style={styles.small}>
                <Text style={styles.text}>{reason}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {open === 'comments' && (
        <CommentList targetType="recommendation" targetId={recommendationId} />
      )}

      {message !== '' && <Text style={styles.muted}>{message}</Text>}
    </View>
  );
}

// styles for the social buttons and panels
const styles = StyleSheet.create({
  box: { gap: 4, marginTop: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 },
  // no box around these, just enough height to tap easily
  small: { minHeight: 44, justifyContent: 'center' },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  spacer: { flex: 1 },
  text: { ...type.action, color: palette.primary },
  muted: { ...type.caption, color: palette.muted },
  panel: {
    gap: 6,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 10,
  },
});

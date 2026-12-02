import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CommentId, CommentView } from '@roami/shared';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { palette, type } from '../../design/tokens';

interface Props {
  targetType: 'recommendation' | 'place';
  targetId: string;
  // true on places: new posts are questions - match with backend
  questions?: boolean;
}

// comments (or questions) with replies, for a postcard or a place
export function CommentList({ targetType, targetId, questions = false }: Props) {
  const [comments, setComments] = useState<CommentView[]>([]);
  const [newText, setNewText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentView | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');

  // load the comments when this opens
  useEffect(() => {
    async function load() {
      try {
        const response = await callApi('listComments', {
          targetType: targetType,
          targetId: targetId,
        });
        setComments(response.comments);
      } catch {
        setMessage('Could not load comments. Try again.');
      }
    }
    load();
  }, [targetType, targetId]);

  async function send() {
    if (newText.trim() === '') {
      setMessage('Write something first.');
      return;
    }
    setSending(true);
    try {
      const response = await callApi('addComment', {
        targetType: targetType,
        targetId: targetId,
        text: newText,
        parentCommentId: replyTo ? replyTo.id : null,
        isQuestion: questions && !replyTo,
      });
      setComments([...comments, response.comment]);
      setNewText('');
      setReplyTo(null);
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not post. Try again.');
    }
    setSending(false);
  }

  // remove a comment (or question) that you wrote
  async function remove(comment: CommentView) {
    try {
      await callApi('deleteComment', { commentId: comment.id });
      setComments(comments.filter((item) => item.id !== comment.id));
    } catch {
      setMessage('Could not delete that. Try again.');
    }
  }
  return (
    <View style={styles.panel}>
      {comments.length === 0 && (
        <Text style={styles.muted}>
          {questions ? 'No questions yet. Ask the first one!' : 'No comments yet. Be the first!'}
        </Text>
      )}

      {comments.map((comment) => (
        // replies are pushed in a little
        <View key={comment.id} style={comment.parentCommentId ? styles.reply : null}>
          <Text style={styles.comment}>
            <Text style={styles.author}>{comment.author?.name ?? 'Roami user'}: </Text>
            {comment.text}
          </Text>
          <View style={styles.row}>
            <Pressable onPress={() => setReplyTo(comment)}>
              <Text style={styles.link}>Reply</Text>
            </Pressable>
            {comment.isMine && (
              <Pressable onPress={() => remove(comment)}>
                <Text style={styles.link}>Delete</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}

      {replyTo && (
        <Pressable onPress={() => setReplyTo(null)}>
          <Text style={styles.muted}>
            Replying to {replyTo.author?.name ?? 'Roami user'} · Cancel
          </Text>
        </Pressable>
      )}
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={questions ? 'Ask a question' : 'Add a comment'}
          placeholder={replyTo ? 'Write a reply' : questions ? 'Ask a question' : 'Add a comment'}
          value={newText}
          onChangeText={setNewText}
          style={styles.input}
        />
        <Pressable onPress={send} disabled={sending} style={styles.button}>
          <Text style={styles.buttonText}>{sending ? '…' : 'Post'}</Text>
        </Pressable>
      </View>
      {message !== '' && <Text style={styles.muted}>{message}</Text>}
    </View>
  );
}

// styles for screen and comments
const styles = StyleSheet.create({
  panel: {
    gap: 8,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 10,
  },
  reply: { marginLeft: 20 },
  comment: { ...type.body, color: palette.ink },
  author: { fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  link: { ...type.caption, color: palette.primary },
  muted: { ...type.caption, color: palette.muted },
  input: {
    ...type.body,
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 8,
    padding: 8,
  },
  button: {
    ...buttonOutline,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  buttonText: { ...type.action, color: palette.primary },
});

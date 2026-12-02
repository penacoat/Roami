import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { callApi, resetFixtures } from '../src/api';
import { CommentList } from '../src/components/recommendations/commentList';
import { PostcardSocial } from '../src/components/recommendations/postcardSocial';
import { RecommendationsScreen } from '../src/components/recommendations/recommendationsScreen';

// stand-in again
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View };
});

beforeEach(() => {
  resetFixtures();
});

// like and unlike a postcard in the feed
it('likes and unlikes a postcard in the feed', async () => {
  const before = (await callApi('getLikes', { recommendationIds: ['r2'] })).likes.r2.count;
  await render(<RecommendationsScreen onOpenPlace={() => {}} />);
  await waitFor(() =>
    expect(screen.getByLabelText('Like postcard for Kerry Park')).toHaveTextContent(`${before}`),
  );
  await fireEvent.press(screen.getByLabelText('Like postcard for Kerry Park'));
  await screen.findByLabelText('Unlike postcard for Kerry Park');

  const { likes } = await callApi('getLikes', { recommendationIds: ['r2'] });
  expect(likes.r2).toEqual({ count: before + 1, likedByMe: true });
  expect(screen.getByLabelText('Unlike postcard for Kerry Park')).toHaveTextContent(
    `${before + 1}`,
  );

  await fireEvent.press(screen.getByLabelText('Unlike postcard for Kerry Park'));
  await screen.findByLabelText('Like postcard for Kerry Park');
});

// shows comments and replies, then posts, replies, and deletes
it('shows comments with replies, then posts, replies, and deletes', async () => {
  await render(<CommentList targetType="recommendation" targetId="r1" />);
  await screen.findByText(/Is there a cover charge on weekends\?/);
  expect(screen.getByText(/Usually \$10 after 8pm/)).toBeTruthy();

  // a new comment
  await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'Great trio!');
  await fireEvent.press(screen.getByText('Post'));
  await screen.findByText(/Great trio!/);

  // a reply to Jonas's question
  await fireEvent.press(screen.getAllByText('Reply')[0]);
  await screen.findByText('Replying to Jonas · Cancel');
  await fireEvent.changeText(screen.getByLabelText('Add a comment'), 'Thanks for asking!');
  await fireEvent.press(screen.getByText('Post'));
  await screen.findByText(/Thanks for asking!/);

  const { comments } = await callApi('listComments', {
    targetType: 'recommendation',
    targetId: 'r1',
  });
  const reply = comments.find((c) => c.text === 'Thanks for asking!');
  expect(reply?.parentCommentId).toBe('c1');

  // only your own comments have Delete
  await fireEvent.press(screen.getAllByText('Delete')[0]);
  await screen.findByText(/Thanks for asking!/);
  expect(screen.queryByText(/Great trio!/)).toBeNull();
});

// ask a question about a place
it('asks a question about a place', async () => {
  await render(<CommentList targetType="place" targetId="p-pike" questions />);
  await screen.findByText(/Any good bakery nearby/);
  await fireEvent.changeText(screen.getByLabelText('Ask a question'), 'Is it open on Sundays?');
  await fireEvent.press(screen.getByText('Post'));
  await screen.findByText(/Is it open on Sundays\?/);

  const { comments } = await callApi('listComments', { targetType: 'place', targetId: 'p-pike' });
  expect(comments.find((c) => c.text === 'Is it open on Sundays?')?.isQuestion).toBe(true);
});

// can't post an empty comment
it('asks for text before posting', async () => {
  await render(<CommentList targetType="recommendation" targetId="r2" />);
  await screen.findByText('No comments yet. Be the first!');
  await fireEvent.press(screen.getByText('Post'));
  expect(screen.getByText('Write something first.')).toBeTruthy();
});

// report a postcard, and show an error when a like fails
it('reports a postcard and shows a failed like', async () => {
  await render(
    <PostcardSocial
      recommendationId="r2"
      placeName="Kerry Park"
      liked={false}
      likeCount={0}
      saved={false}
      onToggleSave={() => {}}
      onToggleLike={async () => {
        throw new Error('offline');
      }}
    />,
  );
  await fireEvent.press(screen.getByLabelText('Report postcard for Kerry Park'));
  await fireEvent.press(screen.getByText('Spam'));
  await screen.findByText('Thanks for reporting. A moderator will take a look.');

  await fireEvent.press(screen.getByLabelText('Like postcard for Kerry Park'));
  await screen.findByText('Could not update your like. Try again.');
});

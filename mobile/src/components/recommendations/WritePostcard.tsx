import React from 'react';
import { PostcardForm } from './PostcardForm';
import { notifyPostcardCreated } from '../../hooks/usePostcardChanges';

export function WritePostcard({
  placeId,
  placeName,
  onSent,
}: {
  placeId: string;
  placeName: string;
  onSent: () => void;
}) {
  return (
    <PostcardForm
      inline
      placeId={placeId}
      placeName={placeName}
      onSent={() => {
        notifyPostcardCreated('inline');
        onSent();
      }}
    />
  );
}

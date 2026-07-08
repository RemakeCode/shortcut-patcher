import type { FC, KeyboardEvent } from 'react';
import { joinClassNames } from '@decky/ui';

interface MediaCardProps {
  label: string;
  title?: string;
  imageUrl?: string;
  isTallArtwork?: boolean;
  classes: {
    ArtItem: string;
    PreviewContainer: string;
    Preview: string;
    Focusable: string;
    BottomSection: string;
    DescriptionRow: string;
  };
}

const MediaCard: FC<MediaCardProps> = ({ label, title, imageUrl, classes, isTallArtwork }) => {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
  };

  return (
    <div className={classes.ArtItem}>
      <div className={classes.PreviewContainer}>
        <div style={{ display: 'none' }}>{label}</div>
        {imageUrl && (
          <img
            style={{ aspectRatio: !isTallArtwork ? '16/9' : '' }}
            role='button'
            className={joinClassNames(classes.Preview, classes.Focusable)}
            tabIndex={0}
            src={imageUrl}
            onKeyDown={onKeyDown}
          />
        )}
      </div>
      {title && (
        <div className={classes.BottomSection}>
          <div className={classes.DescriptionRow}>{title}</div>
        </div>
      )}
    </div>
  );
};

export default MediaCard;

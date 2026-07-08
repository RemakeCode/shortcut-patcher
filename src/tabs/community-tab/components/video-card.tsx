import type { CSSProperties, FC } from 'react';

interface VideoCardProps {
  label: string;
  title?: string;
  thumbnailUrl?: string;
  videoId?: string;
  classes: {
    ArtItem: string;
    PreviewContainer: string;
    Panel: string;
    VideoPreview: string;
    PlayLogo: string;
    BottomSection: string;
    DescriptionRow: string;
  };
  style?: CSSProperties;
}

const VideoCard: FC<VideoCardProps> = ({ label, title, videoId, thumbnailUrl, classes }) => {
  const bgImage = videoId ? `https://img.youtube.com/vi/${videoId}/0.jpg` : thumbnailUrl;

  return (
    <div className={classes.ArtItem}>
      <div className={classes.PreviewContainer}>
        <div style={{ display: 'none' }}>{label}</div>
        <div
          role='button'
          className={classes.Panel}

          style={{ width: '100%', position: 'relative', paddingBottom: '56.25%' }}
        >
          <div
            className={classes.VideoPreview}
            style={{
              backgroundImage: bgImage ? `url('${bgImage}')` : undefined,
              position: 'absolute',
              inset: 0
            }}
          >
            <img
              className={classes.PlayLogo}
              src='https://steamcommunity.com/public/shared/images/apphubs/play_icon80.png'
              alt=''
            />
          </div>
        </div>
      </div>
      {title && (
        <div className={classes.BottomSection}>
          <div className={classes.DescriptionRow}>{title}</div>
        </div>
      )}
    </div>
  );
};

export default VideoCard;

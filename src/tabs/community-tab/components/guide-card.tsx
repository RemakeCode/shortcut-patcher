import type { FC } from 'react';
import { joinClassNames } from '@decky/ui';

interface GuideCardProps {
  label: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  classes: {
    Guide: string;
    GuideTitle: string;
    Body: string;
    TopSection: string;
    TopSectionInner: string;
    PreviewContainer: string;
    Preview: string;
    Header: string;
    Title: string;
    BottomSection: string;
    Description: string;
    Panel: string;
  };
}

const GuideCard: FC<GuideCardProps> = ({ label, title, description, imageUrl, classes }) => {
  return (
    <div className={joinClassNames(classes.Guide, classes.Panel)} role='button' tabIndex={0}>
      <div className={classes.GuideTitle}>{label}</div>
      <div className={classes.Body}>
        <div className={classes.TopSection}>
          <div className={classes.TopSectionInner}>
            <div className={classes.PreviewContainer}>
              <img className={classes.Preview} src={imageUrl} alt='' />
            </div>
            {title && (
              <div className={classes.Header}>
                <div className={classes.Title}>
                  <span>{title}</span>
                </div>
              </div>
            )}
          </div>
        </div>
        {description && (
          <div className={classes.BottomSection}>
            <div className={classes.Description}>{description}</div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GuideCard;

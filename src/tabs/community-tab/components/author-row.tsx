import type { FC } from 'react';
import { joinClassNames } from '@decky/ui';

interface AuthorRowProps {
  avatarUrl?: string;
  creatorName: string;
  classes: {
    AuthorSection: string;
    Avatar: string;
    AuthorName: string;
    avatarHolder: string;
    avatarStatus: string;
    avatar: string;
    Small: string;
  };
}

const AuthorRow: FC<AuthorRowProps> = ({ avatarUrl, creatorName, classes }) => {
  return (
    <div className={classes.AuthorSection}>
      <div className={joinClassNames(classes.avatarHolder, classes.Avatar)}>
        <div className={classes.avatarStatus} />
        {avatarUrl && <img className={classes.avatar} src={avatarUrl} draggable={false} alt='' />}
      </div>
      <div className={classes.AuthorName}>{creatorName}</div>
    </div>
  );
};

export default AuthorRow;

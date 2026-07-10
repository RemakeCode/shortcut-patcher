// Missing data (placeholders until data becomes available):
// - createdAt/timestamp: not in SteamCommunityFeedItem, needs separate fetch
// - appIcon: needs Steam app ID to build URL, not in item data
// - comments: not in item data, needs separate API call to Steam community endpoint
// - reactions detail: item has reaction_type + count arrays, not yet wired
import type { FC } from 'react';
import { DialogButton } from '@decky/ui';
import { cls, fileDetailsClasses, commentModules, avatarClasses } from '@/shared/utils/utils';

//language=css
const MODAL_STYLE = `
  .gsp-artwork-modal {
    width: 100% !important;
    height: 100%;
  }
  .gsp-close-button {
    width:50% !important;
    align-self: center;
  }
  .gsp-comments-area {
    margin-top: 24px;
  }
`;

interface FileDetailsComment {
  authorName: string;
  authorAvatar?: string;
  text: string;
  date: string;
}

export interface FileDetailsModalProps {
  imageUrl?: string;
  creatorName?: string;
  creatorAvatar?: string;
  createdAt?: string;
  appIcon?: string;
  votesFor?: number;
  commentCount?: number;
  comments?: FileDetailsComment[];
  onClose?: () => void;
}

const Avatar: FC<{ avatarUrl?: string; name: string; wrapperClass?: string }> = ({ avatarUrl, name, wrapperClass }) => (
  <div aria-label={name} className={cls(wrapperClass, 'Panel')} style={{ width: 'fit-content' }}>
    <div className={cls(avatarClasses['avatarHolder'], 'no-drag', 'Small', 'offline')}>
      <div className={cls(avatarClasses['avatarStatus'], 'right')} />
      <img className={cls(avatarClasses['avatar'])} draggable={false} src={avatarUrl} />
    </div>
  </div>
);

const ArrowIcon: FC = () => (
  <svg
    version='1.1'
    id='arrowBase'
    xmlns='http://www.w3.org/2000/svg'
    className={cls('SVGIcon_Button', 'SVGIcon_Arrow')}
    x='0px'
    y='0px'
    width='256px'
    height='256px'
    viewBox='0 0 256 256'
    style={{ transform: 'rotate(180deg)' }}
  >
    <polyline
      fill='none'
      stroke='#ffffff'
      strokeWidth='10'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeMiterlimit='10'
      points='128,247.688 128,8.313 181.061,61.674 '
    />
    <polyline
      fill='none'
      stroke='#ffffff'
      strokeWidth='10'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeMiterlimit='10'
      points='128,247.688 128,8.313 74.939,61.674 '
    />
  </svg>
);

const ReactionBar: FC<{ reactions?: number; likes?: number; commentCount?: number }> = ({
  reactions = 0,
  likes = 0,
  commentCount = 0
}) => (
  <div className={cls(commentModules['RatingContainer'], commentModules['HasComments'])}>
    <div className={cls(commentModules['RatingBar'])}>
      <div className={cls(commentModules['RatingDetails'])} />
      <div className={cls(commentModules['Reactions'], commentModules['CanClick'])}>
        <div className={cls(commentModules['ReactionCount'])}>{reactions}</div>
        <div className={cls(commentModules['ReactionIcon'])}>
          <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36' fill='none'>
            <path
              d='M30 30.05H26L24 34.05L20.11 27.57L22.9 24.8701L26.9 24.81L30 30.05ZM13.1 24.8701L9.1 24.81L6 30.05H10L12 34.05L15.89 27.57L13.1 24.8701ZM22.5 13.05C22.5 12.16 22.2361 11.29 21.7416 10.55C21.2471 9.80996 20.5443 9.23318 19.7221 8.89259C18.8998 8.552 17.995 8.46288 17.1221 8.63651C16.2492 8.81015 15.4474 9.23873 14.818 9.86807C14.1887 10.4974 13.7601 11.2992 13.5865 12.1721C13.4128 13.0451 13.5019 13.9499 13.8425 14.7721C14.1831 15.5944 14.7599 16.2972 15.4999 16.7917C16.24 17.2861 17.11 17.55 18 17.55C18.5913 17.5514 19.1771 17.4359 19.7236 17.2102C20.2702 16.9845 20.7668 16.6531 21.1849 16.235C21.603 15.8168 21.9345 15.3202 22.1601 14.7737C22.3858 14.2271 22.5013 13.6414 22.5 13.05ZM29 13.05L25.85 16.3L25.78 20.83L21.25 20.9L18 24.05L14.75 20.9L10.22 20.83L10.15 16.3L7 13.05L10.15 9.80005L10.22 5.27005L14.75 5.20005L18 2.05005L21.25 5.20005L25.78 5.27005L25.85 9.80005L29 13.05Z'
              fill='currentColor'
            />
          </svg>
        </div>
      </div>
      <div className={cls(commentModules['ButtonSpacer'])} />
      <div className={cls(commentModules['CommentButton'], commentModules['CanClick'])}>
        <div className={cls(commentModules['CommentCount'])}>{commentCount}</div>
        <div className={cls(commentModules['CommentIcon'])}>
          <svg
            xmlns='http://www.w3.org/2000/svg'
            viewBox='0 0 36 36'
            fill='none'
            className={cls(commentModules['RatingIcon'])}
          >
            <path
              fillRule='evenodd'
              clipRule='evenodd'
              d='M2 4V16V20L7 16H24V4H2ZM12 20V32H29L34 36V32V20H12Z'
              fill='currentColor'
            />
          </svg>
        </div>
      </div>
      <div className={cls(commentModules['ButtonSpacer'])} />
      <div className={cls(commentModules['LikeButton'], commentModules['CanClick'])}>
        <div className={cls(commentModules['LikeCount'])}>{likes}</div>
        <div className={cls(commentModules['LikeIcon'])}>
          <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36' fill='none'>
            <path
              d='M13.1279 16.06L20.1616 2.48999L22.5621 3.74599C23.4622 4.21691 24.1493 5.01262 24.4842 5.97166C24.819 6.93069 24.7765 7.9812 24.3651 8.90999L21.1988 16.06H33.875L30.865 32.05H13L13.1279 16.06ZM9 16.05H3V32.05H9V16.05Z'
              fill='currentColor'
            />
          </svg>
        </div>
      </div>
    </div>
  </div>
);

export const FileDetailsContent: FC<FileDetailsModalProps> = ({
  imageUrl,
  creatorName,
  creatorAvatar,
  createdAt,
  appIcon,
  votesFor = 0,
  commentCount = 0,
  comments = [],
  onClose
}) => (
  <>
    <style>{MODAL_STYLE}</style>
    <div className={cls(fileDetailsClasses['ArtworkModalContainer'])}>
      <div className={cls(fileDetailsClasses['ArtworkContainer'], 'Panel')} tabIndex={0}>
        <img src={imageUrl} style={{ maxWidth: '100%', width: 'auto', maxHeight: '600px', objectFit: 'contain' }} />
        <div className={cls(fileDetailsClasses['FileDetails'])}>
          <div className={cls(fileDetailsClasses['Fields'])}>
            <div className={cls(fileDetailsClasses['CreatedBy'])}>
              <div className={cls(fileDetailsClasses['Label'])}>Created by</div>
              <Avatar avatarUrl={creatorAvatar} name={creatorName ?? 'Unknown'} />
              <span className={cls('offline')}>
                <span className={cls('playerName')}>{creatorName ?? 'Unknown'}</span>
              </span>
            </div>
            <div className={cls(fileDetailsClasses['IconAndDate'])}>
              {appIcon && <img className={cls(fileDetailsClasses['AppIcon'])} src={appIcon} />}
              <div className={cls(fileDetailsClasses['Timestamp'])}>{createdAt}</div>
            </div>
          </div>
        </div>
      </div>
      <div className={cls(fileDetailsClasses['ArtworkModalDetails'])}>
        <div className={cls(fileDetailsClasses['Header'])}>
          <DialogButton className={cls(fileDetailsClasses['ModalArtCloseButton'], 'gsp-close-button')} onClick={onClose}>
            Close
          </DialogButton>
          <div className={cls(fileDetailsClasses['ScrollForMore'])}>
            <ArrowIcon />
            Scroll down for comments
            <ArrowIcon />
          </div>
        </div>
        <div className='gsp-comments-area'>
          <div className={cls(commentModules['CommentThread'], commentModules['Shown'], commentModules['HasComments'])}>
            <div className={cls(commentModules['ActivityCommentThread'])}>
              <ReactionBar reactions={0} likes={votesFor} commentCount={commentCount} />
              <div>
                {comments.map((comment, index) => (
                  <div key={index} className={cls(commentModules['Comment'], 'Panel')} tabIndex={0}>
                    <Avatar
                      avatarUrl={comment.authorAvatar}
                      name={comment.authorName}
                      wrapperClass={commentModules['CommentAvatar']}
                    />
                    <div className={cls(commentModules['HeaderandBody'])}>
                      <div className={cls(commentModules['CommentHeader'])}>
                        <div className={cls(commentModules['CommenterandTime'])}>
                          <span className={cls(commentModules['ActorName'], 'offline')}>
                            <span className={cls('playerName')}>{comment.authorName}</span>
                          </span>
                          <div className={cls(commentModules['CommentTime'])}>{comment.date}</div>
                        </div>
                      </div>
                      <div className={cls(commentModules['CommentBody'])}>
                        <div className={cls(commentModules['CommentText'])}>{comment.text}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </>
);

const FileDetailsModal: FC<FileDetailsModalProps> = (props) => <FileDetailsContent {...props} />;

export default FileDetailsModal;

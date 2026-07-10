import { findClassModule, joinClassNames } from '@decky/ui';

function findClassModuleByKey(key: string): Record<string, string> | undefined {
  return findClassModule((m: Record<string, unknown>) => m[key] !== undefined) as Record<string, string> | undefined;
}

const communityClasses = findClassModuleByKey('CommunityContentContainer') ?? {};
const sectionClasses = findClassModuleByKey('AppDetailsSection') ?? {};
const seekClasses = findClassModuleByKey('SeekTarget') ?? {};
const focusClasses = findClassModuleByKey('FocusRingRoot') ?? {};
const resetClasses = findClassModuleByKey('Reset') ?? {};
const headerClasses = findClassModuleByKey('HeaderStyles') ?? {};
const avatarClasses = findClassModuleByKey('avatar') ?? {};
const fileDetailsClasses = findClassModuleByKey('FileDetails') ?? {};
const modalRootClasses = findClassModuleByKey('ModalPosition') ?? {};
const commentModules = findClassModuleByKey('ActivityCommentThreadMinimized') ?? {};

import type { CardVariant } from '@/shared/types';

const TYPE_LABELS: Record<number, string> = {
  4: 'Video',
  3: 'Artwork',
  9: 'Community Guide',
  5: 'Screenshot'
};

function getCardVariant(type: number, imageWidth?: number, imageHeight?: number): CardVariant {
  if (type === 9) return 'guide';
  if (type === 4) return 'video';
  if (type === 3 && (!imageWidth || !imageHeight || imageHeight > imageWidth * 1.15)) return 'tall-artwork';
  if (imageHeight && imageWidth && imageHeight > imageWidth * 1.15) return 'tall-artwork';
  return 'standard';
}

function cls(...classes: Array<string | false | null | undefined>): string {
  return joinClassNames(...classes.filter((c): c is string => Boolean(c)));
}

export {
  cls,
  findClassModuleByKey,
  communityClasses,
  sectionClasses,
  seekClasses,
  focusClasses,
  resetClasses,
  headerClasses,
  avatarClasses,
  fileDetailsClasses,
  modalRootClasses,
  commentModules,
  TYPE_LABELS,
  getCardVariant
};

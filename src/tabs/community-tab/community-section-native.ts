import type { ComponentType } from 'react';
import { createElement, useEffect, useRef } from 'react';
import { findModuleDetailsByExport, ModalRoot, showModal } from '@decky/ui';

const LOG_PREFIX = '[Game Shortcut Patcher][Native Community]';
const SHORTCUT_COMMUNITY_SELECTOR = '[data-gsp-shortcut-community="true"]';
const YOUTUBE_PLAYER_MODAL_CLASS = 'gsp-youtube-player-modal';

//language=css
const YOUTUBE_PLAYER_MODAL_STYLE = `
  .${YOUTUBE_PLAYER_MODAL_CLASS} {
    width: min(90vw, 960px) !important;
    max-width: calc(100vw - 48px) !important;
  }
`;

export interface NativeCommunitySectionProps {
  appid: number;
}

type NativeCommunitySection = ComponentType<NativeCommunitySectionProps>;
type SteamModuleExports = Record<string, unknown>;

interface NativeCommunityVideoInstance {
  props?: {
    strVideoID?: unknown;
  };
  m_elContainerRef?: {
    current?: unknown;
  };
}

type NativeCommunityVideoMethod = (this: NativeCommunityVideoInstance, ...args: unknown[]) => unknown;

interface NativeCommunityVideoPrototype {
  PlayVideo: NativeCommunityVideoMethod;
  PauseVideo: (...args: unknown[]) => unknown;
}

interface NativeCommunityVideoConstructor {
  prototype: NativeCommunityVideoPrototype;
}

interface ResolvedNativeCommunityModule {
  CommunitySection: NativeCommunitySection;
  VideoComponent: NativeCommunityVideoConstructor;
}

let cachedNativeCommunityModule: ResolvedNativeCommunityModule | undefined;
let didWarnAboutResolution = false;
let videoPatchUseCount = 0;
let patchedVideoPrototype: NativeCommunityVideoPrototype | undefined;
let originalPlayVideoDescriptor: PropertyDescriptor | undefined;
let shortcutPlayVideoGetter: (() => NativeCommunityVideoMethod) | undefined;

interface YouTubePlayerModalProps {
  videoId: string;
  closeModal: () => void;
}

function isNativeCommunityVideoComponent(value: unknown): value is NativeCommunityVideoConstructor {
  if (typeof value !== 'function') return false;

  const prototype = value.prototype as NativeCommunityVideoPrototype | undefined;
  return typeof prototype?.PlayVideo === 'function' && typeof prototype?.PauseVideo === 'function';
}

function warnResolutionFailure(message: string): void {
  if (didWarnAboutResolution) return;
  didWarnAboutResolution = true;
  console.warn(`${LOG_PREFIX} ${message}`);
}

function isElementInsideShortcutCommunity(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;

  const closest = (value as { closest?: unknown }).closest;
  return typeof closest === 'function' && Boolean(closest.call(value, SHORTCUT_COMMUNITY_SELECTOR));
}

function isCurrentRouteShortcut(): boolean {
  const appId = window.location.pathname.match(/\/library\/app\/(\d+)/)?.[1];
  if (!appId) return false;

  try {
    const overview = window.appStore.GetAppOverviewByAppID(Number(appId)) as { BIsShortcut?: () => boolean } | null;
    return overview?.BIsShortcut?.() ?? false;
  } catch {
    return false;
  }
}

function isShortcutCommunityVideo(instance: NativeCommunityVideoInstance, args: unknown[]): boolean {
  const eventTarget = (args[0] as { currentTarget?: unknown } | undefined)?.currentTarget;
  const container = instance.m_elContainerRef?.current;
  const nestedContainer = (container as { m_elContainerRef?: { current?: unknown } } | undefined)?.m_elContainerRef
    ?.current;
  return (
    isElementInsideShortcutCommunity(eventTarget) ||
    isElementInsideShortcutCommunity(container) ||
    isElementInsideShortcutCommunity(nestedContainer) ||
    isCurrentRouteShortcut()
  );
}

function YouTubePlayerModal({ videoId, closeModal }: YouTubePlayerModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(
    () => () => {
      const iframe = iframeRef.current;
      if (!iframe) return;

      iframe.src = 'about:blank';
      iframe.remove();
    },
    []
  );

  return createElement(
    ModalRoot,
    {
      closeModal,
      onCancel: closeModal,
      bAllowFullSize: true,
      className: YOUTUBE_PLAYER_MODAL_CLASS
    },
    createElement('style', undefined, YOUTUBE_PLAYER_MODAL_STYLE),
    createElement(
      'div',
      {
        style: {
          width: '100%',
          maxWidth: '100%',
          aspectRatio: '16 / 9',
          overflow: 'hidden',
          background: '#000'
        }
      },
      createElement('iframe', {
        ref: iframeRef,
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&controls=1&rel=0&playsinline=1`,
        title: 'YouTube video player',
        referrerPolicy: 'origin',
        allow: 'autoplay; fullscreen; picture-in-picture',
        allowFullScreen: true,
        style: {
          display: 'block',
          width: '100%',
          height: '100%',
          border: 0,
          background: '#000'
        }
      })
    )
  );
}

function openYouTubePlayer(videoId: string): void {
  let modal: ReturnType<typeof showModal> | undefined;
  const closeModal = () => modal?.Close();

  try {
    modal = showModal(createElement(YouTubePlayerModal, { videoId, closeModal }), undefined, {
      strTitle: 'YouTube',
      bNeverPopOut: true
    });
  } catch (error) {
    console.warn(`${LOG_PREFIX} YouTube player modal failed`, error);
  }
}

function resolveNativeCommunityModule(): ResolvedNativeCommunityModule | undefined {
  if (cachedNativeCommunityModule) return cachedNativeCommunityModule;

  const [moduleExports, videoComponent] = findModuleDetailsByExport(isNativeCommunityVideoComponent, 2);
  if (!moduleExports || !videoComponent || typeof moduleExports !== 'object') {
    warnResolutionFailure('Steam Community module was not found');
    return undefined;
  }

  const siblingComponents = Object.values(moduleExports as SteamModuleExports).filter(
    (value): value is NativeCommunitySection => value !== videoComponent && typeof value === 'function'
  );

  if (siblingComponents.length !== 1) {
    warnResolutionFailure(`Steam Community module had ${siblingComponents.length} possible root components`);
    return undefined;
  }

  cachedNativeCommunityModule = {
    CommunitySection: siblingComponents[0],
    VideoComponent: videoComponent as NativeCommunityVideoConstructor
  };
  return cachedNativeCommunityModule;
}

/**
 * Finds Steam's App Details Community section through its sibling video component.
 * The current module id and minified export names are intentionally not part of
 * the contract because Steam changes them between client builds.
 */
export function resolveNativeCommunitySection(): NativeCommunitySection | undefined {
  return resolveNativeCommunityModule()?.CommunitySection;
}

/**
 * Replaces the native embedded-player action only while shortcut Community content
 * is mounted. The original descriptor is restored after the final shortcut user
 * unmounts, leaving ordinary Steam app Community tabs unchanged.
 */
export function installShortcutCommunityVideoPatch(): () => void {
  const nativeModule = resolveNativeCommunityModule();
  if (!nativeModule) return () => undefined;

  const videoPrototype = nativeModule.VideoComponent.prototype;

  if (videoPatchUseCount === 0) {
    const playVideoDescriptor = Object.getOwnPropertyDescriptor(videoPrototype, 'PlayVideo');
    const originalPlayVideo = videoPrototype.PlayVideo;

    if (!playVideoDescriptor || typeof originalPlayVideo !== 'function') {
      console.warn(`${LOG_PREFIX} Steam Community video method could not be patched`);
      return () => undefined;
    }

    const callOriginalPlayVideo = (instance: NativeCommunityVideoInstance, args: unknown[]) => {
      const originalMethod =
        'value' in playVideoDescriptor ? playVideoDescriptor.value : playVideoDescriptor.get?.call(instance);
      if (typeof originalMethod === 'function')
        return (originalMethod as NativeCommunityVideoMethod).apply(instance, args);
      return undefined;
    };

    const patchedPlayVideo: NativeCommunityVideoMethod = function (...args) {
      if (!this || !isShortcutCommunityVideo(this, args)) return callOriginalPlayVideo(this, args);

      const videoId = this.props?.strVideoID;
      const normalizedVideoId = typeof videoId === 'string' ? videoId.trim() : '';
      if (!normalizedVideoId) return callOriginalPlayVideo(this, args);

      openYouTubePlayer(normalizedVideoId);
    };

    try {
      const patchedGetter = function (this: NativeCommunityVideoInstance): NativeCommunityVideoMethod {
        return patchedPlayVideo.bind(this);
      };
      const patchedDescriptor: PropertyDescriptor = {
        configurable: playVideoDescriptor.configurable,
        enumerable: playVideoDescriptor.enumerable,
        get: patchedGetter,
        set: playVideoDescriptor.set
      };
      Object.defineProperty(videoPrototype, 'PlayVideo', patchedDescriptor);
      shortcutPlayVideoGetter = patchedGetter;
    } catch (error) {
      console.warn(`${LOG_PREFIX} Steam Community video method patch failed`, error);
      return () => undefined;
    }

    patchedVideoPrototype = videoPrototype;
    originalPlayVideoDescriptor = playVideoDescriptor;
  }

  videoPatchUseCount += 1;
  let isInstalled = true;

  return () => {
    if (!isInstalled) return;
    isInstalled = false;
    videoPatchUseCount = Math.max(0, videoPatchUseCount - 1);

    if (
      videoPatchUseCount === 0 &&
      patchedVideoPrototype &&
      originalPlayVideoDescriptor &&
      Object.getOwnPropertyDescriptor(patchedVideoPrototype, 'PlayVideo')?.get === shortcutPlayVideoGetter
    ) {
      try {
        Object.defineProperty(patchedVideoPrototype, 'PlayVideo', originalPlayVideoDescriptor);
      } catch (error) {
        console.warn(`${LOG_PREFIX} Steam Community video method cleanup failed`, error);
      }
      patchedVideoPrototype = undefined;
      originalPlayVideoDescriptor = undefined;
      shortcutPlayVideoGetter = undefined;
    }
  };
}

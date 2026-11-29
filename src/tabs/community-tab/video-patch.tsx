import { createElement, useEffect, useRef, useState } from 'react';
import { findModuleExport, findVar, Focusable, GamepadButton, ModalRoot, showModal } from '@decky/ui';

const LOG_PREFIX = '[Game Shortcut Patcher][Community Video]';
const YOUTUBE_PLAYER_MODAL_CLASS = 'gsp-youtube-player-modal';

//language=css
const YOUTUBE_PLAYER_MODAL_STYLE = `
  .${YOUTUBE_PLAYER_MODAL_CLASS} {
    width: min(90vw, 960px) !important;
    max-width: calc(100vw - 48px) !important;
  }
`;

interface NativeCommunityVideoInstance {
  props?: {
    strVideoID?: unknown;
  };
}

type NativeCommunityVideoMethod = (this: NativeCommunityVideoInstance, ...args: unknown[]) => unknown;

interface NativeCommunityVideoPrototype {
  PlayVideo: NativeCommunityVideoMethod;
  PauseVideo: NativeCommunityVideoMethod;
}

interface NativeCommunityVideoConstructor {
  prototype: NativeCommunityVideoPrototype;
}

let cachedNativeCommunityVideoComponent: NativeCommunityVideoConstructor | undefined;
let didWarnAboutResolution = false;
let videoPatchUseCount = 0;
let patchedVideoPrototype: NativeCommunityVideoPrototype | undefined;
let originalPlayVideoDescriptor: PropertyDescriptor | undefined;
let shortcutPlayVideoGetter: (() => NativeCommunityVideoMethod) | undefined;
const eligibleAppUseCounts = new Map<number, number>();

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

function isCurrentRouteEligible(): boolean {
  const appId = window.location.pathname.match(/\/library\/app\/(\d+)/)?.[1];
  if (!appId) return false;
  return eligibleAppUseCounts.has(Number(appId));
}

function YouTubePlayerModal({ videoId, closeModal }: YouTubePlayerModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const sendPlayerCommand = (func: 'pauseVideo' | 'playVideo'): void => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
  };

  const togglePlayback = (): void => {
    const nextState = !isPlaying;
    sendPlayerCommand(nextState ? 'playVideo' : 'pauseVideo');
    setIsPlaying(nextState);
  };

  const toggleFullscreen = async (): Promise<void> => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const ownerDocument = iframe.ownerDocument;

    try {
      if (ownerDocument.fullscreenElement) await ownerDocument.exitFullscreen();
      else await iframe.requestFullscreen();
    } catch (error: unknown) {
      console.warn(`${LOG_PREFIX} fullscreen request failed`, error);
    }
  };

  const exitFullscreenIfActive = async (): Promise<boolean> => {
    const ownerDocument = iframeRef.current?.ownerDocument ?? document;
    if (!ownerDocument.fullscreenElement) return false;

    try {
      await ownerDocument.exitFullscreen();
    } catch (error: unknown) {
      console.warn(`${LOG_PREFIX} fullscreen exit failed`, error);
    }
    return true;
  };

  const handleModalCancel = (): void => {
    const ownerDocument = iframeRef.current?.ownerDocument ?? document;
    if (ownerDocument.fullscreenElement) {
      void exitFullscreenIfActive();
      return;
    }
    closeModal();
  };

  useEffect(() => {
    const ownerDocument = iframeRef.current?.ownerDocument ?? document;
    const handleFullscreenChange = (): void => {
      setIsFullscreen(Boolean(ownerDocument.fullscreenElement));
    };

    handleFullscreenChange();
    ownerDocument.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => ownerDocument.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(
    () => () => {
      const ownerDocument = iframeRef.current?.ownerDocument ?? document;
      if (ownerDocument.fullscreenElement) void ownerDocument.exitFullscreen().catch((): void => undefined);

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
      onCancel: handleModalCancel,
      onEscKeypress: handleModalCancel,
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
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&controls=1&enablejsapi=1&rel=0&playsinline=1`,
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
      }),
      createElement(Focusable, {
        children: null,
        noFocusRing: true,
        preferredFocus: true,
        onActivate: togglePlayback,
        onSecondaryButton: (event) => {
          event.preventDefault();
          event.stopPropagation();
          void toggleFullscreen();
        },
        onCancelButton: (event) => {
          event.preventDefault();
          event.stopPropagation();
          handleModalCancel();
        },
        onOKActionDescription: 'Play/Pause',
        onCancelActionDescription: isFullscreen ? 'Exit Fullscreen' : 'Close',
        actionDescriptionMap: {
          [GamepadButton.SECONDARY]: 'Fullscreen',
          [GamepadButton.CANCEL]: isFullscreen ? 'Exit Fullscreen' : 'Close'
        },
        style: {
          position: 'absolute',
          width: 1,
          height: 1,
          opacity: 0,
          pointerEvents: 'none'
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

function resolveNativeCommunityVideoComponent(): NativeCommunityVideoConstructor | undefined {
  if (cachedNativeCommunityVideoComponent) return cachedNativeCommunityVideoComponent;

  const videoComponent: NativeCommunityVideoConstructor | undefined =
    findModuleExport(isNativeCommunityVideoComponent) ?? findVar(isNativeCommunityVideoComponent);
  if (!videoComponent) {
    warnResolutionFailure('Steam Community video component was not found');
    return undefined;
  }

  cachedNativeCommunityVideoComponent = videoComponent;
  return cachedNativeCommunityVideoComponent;
}

/**
 * Replaces the native embedded-player action only while an eligible App Details
 * page is mounted. The original descriptor is restored after the final host
 * unmounts, leaving every other Steam Community view unchanged.
 */
export function installCommunityVideoPatch(appId: number): () => void {
  const videoComponent = resolveNativeCommunityVideoComponent();
  if (!videoComponent) return () => undefined;

  const videoPrototype = videoComponent.prototype;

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
      if (!this || !isCurrentRouteEligible()) return callOriginalPlayVideo(this, args);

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

  eligibleAppUseCounts.set(appId, (eligibleAppUseCounts.get(appId) ?? 0) + 1);
  videoPatchUseCount += 1;
  let isInstalled = true;

  return () => {
    if (!isInstalled) return;
    isInstalled = false;
    const remainingAppUses = (eligibleAppUseCounts.get(appId) ?? 1) - 1;
    if (remainingAppUses > 0) eligibleAppUseCounts.set(appId, remainingAppUses);
    else eligibleAppUseCounts.delete(appId);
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

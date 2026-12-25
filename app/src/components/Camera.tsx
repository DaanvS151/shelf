/** The phone's camera inside the app: live view, sharp stills, the torch, and another way in without one. */
import { Flashlight, FlashlightOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { factsOf, missed, note } from '../lib/diary';
import { photosIn } from '../lib/files';
import { inClaudeApp } from '../lib/watch';
import { CopyLink } from './CopyLine';

export interface Camera {
  video: RefObject<HTMLVideoElement | null>;
  state: 'starting' | 'on' | 'none';
  /** Whether the torch is lit; undefined when the phone doesn't let us use it. */
  torch?: boolean;
  switchTorch: () => void;
  /** `sharp` asks the sensor for its full resolution, which takes a moment longer. */
  shoot: (sharp?: boolean) => Promise<Blob | undefined>;
}

const WANTED: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
};

/** Some browsers never answer when they are asked for the camera. After this many seconds there is another way in. */
const PATIENCE = 6;

/**
 * Whether the app can show the camera itself. In an app around the page it mostly can't, and then
 * the phone's own camera has to open straight from somebody's tap.
 */
let live = import.meta.env.MODE !== 'demo' && Boolean(navigator.mediaDevices?.getUserMedia);
export const isLive = () => live;
/** Somebody or something said no to it, which is more than that there is none. */
let forbidden = false;
void navigator.permissions
  ?.query({ name: 'camera' as PermissionName })
  .then(({ state }) => (live = state === 'granted' || (live && state !== 'denied')))
  .catch(() => undefined);

export function useCamera(): Camera {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(undefined);
  const [state, setState] = useState<Camera['state']>('starting');
  const [torch, setTorch] = useState<boolean>();
  useEffect(() => {
    if (state === 'on' || state === 'none') live = state === 'on';
  }, [state]);

  useEffect(() => {
    let gone = false;
    let turn = 0;
    const close = () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = undefined;
    };
    const open = async () => {
      if (stream.current) return;
      const mine = ++turn;
      try {
        const found = await navigator.mediaDevices.getUserMedia(WANTED);
        if (gone || document.hidden || mine !== turn) return found.getTracks().forEach((t) => t.stop());
        stream.current = found;
        const track = found.getVideoTracks()[0];
        track.addEventListener('ended', close);
        setTorch(track.getCapabilities?.().torch ? false : undefined);
        if (video.current) {
          video.current.srcObject = found;
          await video.current.play().catch(missed('the picture of the camera'));
        }
        forbidden = false;
        setState('on');
      } catch (error) {
        if (gone) return;
        clearTimeout(waited);
        const why = factsOf(error).what;
        note('refused', { what: 'camera', why });
        forbidden = why === 'NotAllowedError';
        setState('none'); // refused, or there is no camera
      }
    };
    // The camera belongs to whoever is on screen; give it back when the app isn't.
    const onVisibility = () => (document.hidden ? close() : void open());
    const waited = setTimeout(() => {
      if (!stream.current && !gone && !document.hidden) note('refused', { what: 'camera', why: 'no answer', seconds: PATIENCE });
      setState((now) => (now === 'starting' ? 'none' : now));
    }, PATIENCE * 1000);
    void open();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      gone = true;
      clearTimeout(waited);
      document.removeEventListener('visibilitychange', onVisibility);
      close();
    };
  }, []);

  const switchTorch = useCallback(() => {
    const track = stream.current?.getVideoTracks()[0];
    setTorch((lit) => {
      void track?.applyConstraints({ advanced: [{ torch: !lit }] }).catch(() => undefined);
      return !lit;
    });
  }, []);

  const shoot = useCallback(async (sharp = false) => {
    const track = stream.current?.getVideoTracks()[0];
    const view = video.current;
    if (!track || !view?.videoWidth) return undefined;
    if (sharp && window.ImageCapture) {
      try {
        const sensor = new window.ImageCapture(track);
        const { imageWidth, imageHeight } = await sensor.getPhotoCapabilities();
        return await sensor.takePhoto({ imageWidth: imageWidth?.max, imageHeight: imageHeight?.max });
      } catch (error) {
        note('photo', { what: 'the sharp photo', why: factsOf(error).what }); // some phones refuse; the live view is still a good photo
      }
    }
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [view.videoWidth, view.videoHeight];
    canvas.getContext('2d')!.drawImage(view, 0, 0);
    return await new Promise<Blob | undefined>((done) => canvas.toBlob((b) => done(b ?? undefined), 'image/jpeg', 0.9));
  }, []);

  return { video, state, torch, switchTorch, shoot };
}

/** The live view, with whatever lies over it. */
export function Finder({ camera, children }: { camera: Camera; children?: ReactNode }) {
  return (
    <div className="finder">
      <video ref={camera.video} playsInline muted autoPlay aria-hidden className={camera.state === 'on' ? 'is-on' : ''} />
      {children}
    </div>
  );
}

export function TorchButton({ camera }: { camera: Camera }) {
  if (camera.torch === undefined) return null;
  return (
    <button type="button" className="round" aria-label="Light" aria-pressed={camera.torch} onClick={camera.switchTorch}>
      {camera.torch ? <Flashlight /> : <FlashlightOff />}
    </button>
  );
}

/** Asking for the camera app has given a photo on this visit. In an app around the page it may do nothing. */
let cameraWorks = false;
/** It was asked for, and no photo came. */
let inVain = false;
/** Whoever closes the camera again has seen it. What is over sooner than this never opened. */
const SEEN = 1500;

interface PhotoInputProps {
  onPhotos: (photos: File[]) => void;
  from?: 'camera' | 'photos';
  multiple?: boolean;
  /** Whoever gets the photo opens HEIC, also when this browser can't. */
  heicToo?: boolean;
}

/**
 * Opens the phone's own camera app or its photos; works everywhere, but only straight from a tap.
 * When the camera app was asked for and nothing came of it, the next press opens the photos.
 */
export function PhotoInput({ onPhotos, from = 'photos', multiple = false, heicToo = false, ref }: PhotoInputProps & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      ref={ref}
      tabIndex={ref ? -1 : undefined} // then another button opens it
      aria-hidden={ref ? true : undefined}
      type="file"
      accept="image/*"
      multiple={multiple}
      className="unseen"
      onClick={({ currentTarget: input, timeStamp }) => {
        if (from === 'photos') return;
        if (inVain) note('refused', { what: 'camera app', why: 'no photo came' });
        if (inVain) input.removeAttribute('capture');
        else input.setAttribute('capture', 'environment');
        inVain = true;
        input.oncancel = (e) => void (input.hasAttribute('capture') && e.timeStamp - timeStamp > SEEN && (inVain = false));
      }}
      onChange={async ({ currentTarget: input }) => {
        const files = [...(input.files ?? [])];
        input.value = '';
        const photos = await photosIn(files, heicToo);
        if (!photos.length) return;
        if (input.hasAttribute('capture')) cameraWorks = true;
        if (from === 'camera') inVain = !cameraWorks;
        onPhotos(photos);
      }}
    />
  );
}

/** A button that opens the camera app or the photos. */
export const PhotoButton = ({ className = 'button', label, children, ...input }: PhotoInputProps & { className?: string; label?: string; children: ReactNode }) => (
  <label className={className} aria-label={label}>
    <PhotoInput {...input} />
    {children}
  </label>
);

/** Where this page is found, for another browser. */
const ADDRESS = import.meta.env.VITE_ADDRESS as string | undefined;

/** For whoever presses the button and sees no camera. */
export function NoCamera({ many = false }: { many?: boolean }) {
  if (ADDRESS && inClaudeApp())
    return (
      <p className="hint">
        The Claude app doesn't let Shelf use the camera. It does work in Brave or Chrome. <CopyLink link={ADDRESS} then="Copied. Paste it into the address bar of Brave or Chrome" />
      </p>
    );
  if (forbidden) return <p className="hint">The camera is blocked for this page. Allow it in the settings of your browser, then open Shelf again.</p>;
  return (
    !cameraWorks && (
      <p className="hint">
        Camera doesn't open? Take the {many ? 'photos' : 'photo'} with your camera app, then choose {many ? 'them' : 'it'} here.
      </p>
    )
  );
}

/** One shelf from side to side, as it should be in the photo. */
export function GoodPhoto() {
  const books = [13, 9, 17, 11, 8, 15, 12, 19, 9, 14, 10, 16, 12, 9, 15];
  let x = 13;
  return (
    <svg className="goodphoto" viewBox="0 0 240 132" aria-hidden>
      <path className="goodphoto__board" d="M10 14h220M10 114h220" />
      {books.map((w, n) => {
        const [left, tall] = [x, 56 + ((n * 29) % 24)];
        x += w + 1.5;
        return <rect key={n} x={left} y={111 - tall} width={w} height={tall} rx="1" fill={['#8d3a34', '#d9cfb4', '#3b5a70', '#c08a3e', '#5c7050', '#a9b7bf', '#6b2e46'][(n * 5) % 7]} />;
      })}
      <path className="goodphoto__frame" d="M4 26V4h22M214 4h22v22M236 106v22h-22M26 128H4v-22" />
    </svg>
  );
}

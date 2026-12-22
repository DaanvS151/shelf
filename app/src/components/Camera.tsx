/** The phone's camera inside the app: live view, sharp stills, the torch, and another way in without one. */
import { Flashlight, FlashlightOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

export interface Camera {
  video: RefObject<HTMLVideoElement | null>;
  state: 'off' | 'starting' | 'on' | 'none';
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

/** `on` false leaves the camera alone, so nobody is asked for permission before they want it. */
export function useCamera(on = true): Camera {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream>(undefined);
  const [state, setState] = useState<Camera['state']>(on ? 'starting' : 'off');
  const [torch, setTorch] = useState<boolean>();

  useEffect(() => {
    if (!on) return setState('off');
    setState('starting');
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
          await video.current.play().catch(() => undefined);
        }
        setState('on');
      } catch {
        if (!gone) setState('none'); // refused, or there is no camera
      }
    };
    // The camera belongs to whoever is on screen; give it back when the app isn't.
    const onVisibility = () => (document.hidden ? close() : void open());
    void open();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisibility);
      close();
    };
  }, [on]);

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
      } catch {
        /* some phones refuse; the live view is still a good photo */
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

/** Opens the phone's own camera app or its photos; works everywhere. */
export function PhotoButton({
  onPhotos,
  from = 'photos',
  multiple = false,
  className = 'button',
  label,
  children,
}: {
  onPhotos: (photos: File[]) => void;
  from?: 'camera' | 'photos';
  multiple?: boolean;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <label className={className} aria-label={label}>
      <input
        type="file"
        accept="image/*"
        capture={from === 'camera' ? 'environment' : undefined}
        multiple={multiple}
        className="unseen"
        onChange={(e) => {
          const photos = [...(e.target.files ?? [])];
          e.target.value = '';
          if (photos.length) onPhotos(photos);
        }}
      />
      {children}
    </label>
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

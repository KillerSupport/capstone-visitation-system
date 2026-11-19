import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Save, X } from 'lucide-react';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function VisitorIdDocumentCapture({ onSave, saving = false }: {
  onSave: (document: { idType: string; idNumber: string; imageDataUrl: string }) => Promise<void> | void;
  saving?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [idType, setIdType] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [error, setError] = useState('');

  const stopCamera = () => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    setCameraOpen(false);
  };
  useEffect(() => () => { stream.current?.getTracks().forEach(track => track.stop()); }, []);

  const useFile = (file?: File) => {
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) { setError('Choose a JPG or PNG image.'); return; }
    if (file.size > MAX_IMAGE_BYTES) { setError('The ID photo must be 5 MB or smaller.'); return; }
    const reader = new FileReader();
    reader.onload = () => setImageDataUrl(String(reader.result || ''));
    reader.onerror = () => setError('Could not read the selected ID photo.');
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) { setError('Camera capture is unavailable in this browser. Use the photo upload option.'); return; }
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      stream.current = nextStream;
      setCameraOpen(true);
      requestAnimationFrame(() => { if (video.current) video.current.srcObject = nextStream; });
    } catch {
      setError('Camera access was not granted or no camera is available. Use the photo upload option.');
    }
  };

  const capture = () => {
    const element = video.current;
    if (!element?.videoWidth || !element.videoHeight) { setError('Wait for the camera image to appear, then capture again.'); return; }
    const scale = Math.min(1, 1600 / element.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(element.videoWidth * scale);
    canvas.height = Math.round(element.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(element, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL('image/jpeg', 0.88);
    const bytes = Math.floor((image.length - image.indexOf(',') - 1) * 3 / 4);
    if (bytes > MAX_IMAGE_BYTES) { setError('The captured image is over 5 MB. Move closer and try again.'); return; }
    setImageDataUrl(image);
    stopCamera();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!idType.trim() || !idNumber.trim() || !imageDataUrl) { setError('Enter the ID type and number, then capture or upload its photo.'); return; }
    try { await onSave({ idType: idType.trim(), idNumber: idNumber.trim(), imageDataUrl }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save the inspected ID.'); }
  };

  return <form onSubmit={submit} className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-slate-900">
    <div><h4 className="text-sm font-bold">Save inspected visitor ID</h4><p className="mt-1 text-xs text-slate-600">Personnel must inspect the physical ID before saving. This stores a reference photo for future visits; it does not perform automated government ID verification.</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-xs font-semibold">ID type *<input required maxLength={80} value={idType} onChange={event => setIdType(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-sm font-normal" placeholder="For example, PhilSys ID" /></label>
      <label className="block text-xs font-semibold">ID number *<input required maxLength={100} value={idNumber} onChange={event => setIdNumber(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-sm font-normal" /></label>
    </div>
    <div className="flex flex-wrap gap-2">
      <label className="inline-flex cursor-pointer items-center gap-2 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"><ImagePlus size={15}/>Upload photo<input className="sr-only" type="file" accept="image/jpeg,image/png" onChange={event => useFile(event.target.files?.[0])}/></label>
      {!cameraOpen ? <button type="button" onClick={() => void openCamera()} className="inline-flex items-center gap-2 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"><Camera size={15}/>Use camera</button> : <><button type="button" onClick={capture} className="inline-flex items-center gap-2 rounded border border-blue-700 bg-blue-700 px-3 py-2 text-xs font-semibold text-white"><Camera size={15}/>Capture photo</button><button type="button" onClick={stopCamera} className="inline-flex items-center gap-2 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"><X size={15}/>Close camera</button></>}
    </div>
    {cameraOpen && <video ref={video} autoPlay playsInline muted className="max-h-72 w-full rounded-lg bg-slate-900 object-contain" />}
    {imageDataUrl && <img src={imageDataUrl} alt="Captured visitor ID preview" className="max-h-52 rounded-lg border border-slate-300 object-contain"/>}
    {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
    <button type="submit" disabled={saving || !imageDataUrl || !idType.trim() || !idNumber.trim()} className="inline-flex items-center gap-2 rounded bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Save size={14}/>{saving ? 'Saving ID…' : 'Save ID photo'}</button>
  </form>;
}

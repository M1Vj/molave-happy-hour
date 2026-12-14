import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { RequestError } from "../shared";

export const formats = "image/jpeg,image/png,image/webp,image/avif";
export const limits = "JPG, PNG, WebP or AVIF · 5 MB maximum per photo";
export type Crop = { file: File; x: number; y: number; ready: boolean; error: string };
export function cropFor(file: File): Crop {
  return { file, x: 50, y: 0, ready: false, error: !formats.split(",").includes(file.type) ?
    "Unsupported image format." : file.size > 5 * 1024 * 1024 ? "Larger than 5 MB." : "" };
}

export function CropEditor({ crop, update, disabled }: {
  crop: Crop; update: (patch: Partial<Crop>) => void; disabled?: boolean;
}) {
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  useEffect(() => {
    if (!image.current) return;
    const url = URL.createObjectURL(crop.file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [crop.file]);
  function move(x: number, y: number) {
    if (!disabled) update({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  }
  return <div className="stack tight">
    <strong>{crop.file.name}</strong>
    {crop.error ? <small role="alert">{crop.error}</small> : <>
      {/* Local object URLs are revoked on unmount. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="crop" ref={image} alt="Square crop preview" draggable={false}
        onLoad={() => update({ ready: true })} onError={() => update({ error: "Couldn’t read image." })}
        style={{ objectPosition: crop.x + "% " + crop.y + "%" }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, left: crop.x, top: crop.y };
        }} onPointerMove={e => {
          const d = drag.current;
          if (d) move(d.left + d.x - e.clientX, d.top + d.y - e.clientY);
        }} onLostPointerCapture={() => { drag.current = null; }} />
      <div className="actions">
        {([[-10, 0, "left", ArrowLeft], [10, 0, "right", ArrowRight], [0, -10, "up", ArrowUp], [0, 10, "down", ArrowDown]] as const)
          .map(([x, y, label, Icon]) => <button key={label} disabled={disabled} type="button"
            aria-label={"Move crop " + label} onClick={() => move(crop.x + x, crop.y + y)}><Icon /></button>)}
      </div>
    </>}
  </div>;
}

async function thumbnail(crop: Crop) {
  const bitmap = await createImageBitmap(crop.file, { imageOrientation: "from-image" }).catch(() => {
    throw new RequestError(400, "Couldn’t decode this photo. Choose another image.");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 384;
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) * crop.x / 100,
      (bitmap.height - side) * crop.y / 100, side, side, 0, 0, 384, 384);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob =>
      blob ? resolve(blob) : reject(new RequestError(400, "Couldn’t prepare this photo.")), "image/webp", 0.84));
  } finally { bitmap.close(); }
}

export async function upload(crop: Crop, id?: string, progress?: (n: number) => void) {
  const data = new FormData();
  data.set("file", await thumbnail(crop), "portrait.webp");
  if (id) data.set("occupant_id", id);
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = e => { if (e.lengthComputable) progress?.(Math.round(e.loaded / e.total * 95)); };
    xhr.onload = () => {
      if (xhr.status === 401) window.dispatchEvent(new Event("session-expired"));
      if (xhr.status === 200 && xhr.response?.photo_url) resolve(xhr.response.photo_url);
      else reject(new RequestError(xhr.status, xhr.response?.error || "Upload failed."));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error());
    xhr.timeout = 60000;
    xhr.send(data);
  });
}

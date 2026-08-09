"use client";

import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type MouseEvent,
} from "react";
import { isSafeImageSource } from "./image-source";
import {
  MAX_IMAGE_UPLOAD_BYTES,
  SUPPORTED_IMAGE_UPLOAD_TYPES,
  prepareImageUpload,
  type PreparedImageUpload,
} from "./media-authoring";

export type ImageAttachmentControlProps = {
  label: string;
  description?: string;
  currentSource?: string;
  currentFileName?: string;
  compact?: boolean;
  onAttach: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemove?: () => void;
};

const acceptedTypes = SUPPORTED_IMAGE_UPLOAD_TYPES.join(",");

export function ImageAttachmentControl({
  label,
  description = "PNG, JPEG or WebP. Large images are optimised for the lesson.",
  currentSource,
  currentFileName,
  compact = false,
  onAttach,
  onRemove,
}: ImageAttachmentControlProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const attachFile = async (file?: File) => {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    try {
      const prepared = await prepareImageUpload(file);
      if (!prepared.ok) {
        setError(prepared.error);
        return;
      }
      const attachmentError = await onAttach(prepared.upload);
      if (attachmentError) setError(attachmentError);
    } catch {
      setError("That image could not be prepared. Try a PNG, JPEG or WebP file.");
    } finally {
      setBusy(false);
    }
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    void attachFile(file);
  };

  const stopParentSelection = (event: MouseEvent<HTMLElement>) => event.stopPropagation();

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current += 1;
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth.current = 0;
    setDragging(false);
    void attachFile(event.dataTransfer.files?.[0]);
  };

  const safeCurrentSource = isSafeImageSource(currentSource) ? currentSource.trim() : undefined;
  const hasImage = Boolean(safeCurrentSource);
  const sizeLabel = `${Math.round(MAX_IMAGE_UPLOAD_BYTES / 1_000_000)} MB maximum before optimisation`;

  return <div
    className={`image-attachment-control${compact ? " compact" : ""}${hasImage ? " has-image" : ""}${dragging ? " dragging" : ""}${busy ? " busy" : ""}`}
    data-image-drop-target
    aria-busy={busy || undefined}
    onClick={stopParentSelection}
    onDragEnter={onDragEnter}
    onDragLeave={onDragLeave}
    onDragOver={onDragOver}
    onDrop={onDrop}
  >
    {hasImage && <div className="image-attachment-preview" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- local authored images are portable data sources */}
      <img src={safeCurrentSource} alt="" />
    </div>}
    <div className="image-attachment-copy">
      <strong>{busy ? "Preparing image..." : dragging ? "Drop image here" : hasImage ? "Image attached" : label}</strong>
      <small>{currentFileName || description}</small>
      {!compact && <em>{sizeLabel}</em>}
    </div>
    <div className="image-attachment-actions">
      <button type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
        {hasImage ? "Replace image" : "Choose image"}
      </button>
      {hasImage && onRemove && <button className="remove" type="button" onClick={onRemove} disabled={busy}>Remove</button>}
    </div>
    <input
      id={inputId}
      ref={inputRef}
      className="image-attachment-input"
      type="file"
      accept={acceptedTypes}
      onChange={onInputChange}
      tabIndex={-1}
      aria-label={label}
    />
    {error && <p className="image-attachment-error" role="alert">{error}</p>}
  </div>;
}

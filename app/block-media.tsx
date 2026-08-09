/* eslint-disable @next/next/no-img-element -- Authored lesson media must stay portable for standalone HTML export. */
import { ImageAttachmentControl } from "./image-attachment-control";
import { normalizeOptionalImageSource } from "./image-source";
import type {
  AssetIntent,
  IframeBlock,
  ImageBlock,
  VideoBlock,
} from "./lesson-document";
import { normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";

type MediaBlock = ImageBlock | VideoBlock | IframeBlock;

type BlockMediaProps = {
  block: MediaBlock;
  asset?: AssetIntent;
  mode: "build" | "preview";
  selected?: boolean;
  onAttachImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onRemoveImage?: () => void;
};

function safeHttpsUrl(value?: string) {
  const result = normalizeOptionalHttpsUrl(value ?? "");
  return result.ok ? result.url : undefined;
}

function safeImageSource(value?: string) {
  const result = normalizeOptionalImageSource(value ?? "");
  return result.ok ? result.url : undefined;
}

function ImageContent({
  asset,
  mode,
  selected,
  onAttachImage,
  onRemoveImage,
}: {
  asset?: AssetIntent;
  mode: BlockMediaProps["mode"];
  selected?: boolean;
  onAttachImage?: BlockMediaProps["onAttachImage"];
  onRemoveImage?: BlockMediaProps["onRemoveImage"];
}) {
  const source = safeImageSource(asset?.url);
  const alternativeText = asset?.altTextDraft?.trim();
  const canDisplayImage = asset?.status === "ready" && Boolean(source) && (mode === "build" || Boolean(alternativeText));
  const attachmentControl = mode === "build" && selected && onAttachImage
    ? <ImageAttachmentControl
        compact
        label="Add an image"
        description="Drop a PNG, JPEG or WebP here, or choose a file."
        currentSource={source}
        currentFileName={asset?.fileName}
        onAttach={onAttachImage}
        onRemove={source ? onRemoveImage : undefined}
      />
    : null;

  if (!canDisplayImage || !source) {
    return <div className="image-authoring-surface">
      <div className="media-placeholder image-placeholder">
        <span aria-hidden="true">IMG</span>
        <strong>Image placeholder</strong>
        <small>{asset?.purpose ?? "Asset intent required"}</small>
        <em>{asset?.aspectRatio ?? "16:9"} · {!source ? "Add an image" : "Add alternative text"}</em>
      </div>
      {attachmentControl}
    </div>;
  }

  return <div className="image-authoring-surface">
    <figure className={`authored-media authored-image ${mode}`}>
      <img
        src={source}
        alt={alternativeText ?? ""}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
      />
      {mode === "build" && <span className={`media-source-status${alternativeText ? "" : " needs-alt-text"}`}>{alternativeText ? (asset.fileName ? `Uploaded · ${asset.fileName}` : `Hosted image · ${asset.aspectRatio}`) : "Image attached · Add alternative text"}</span>}
    </figure>
    {attachmentControl}
  </div>;
}
function VideoContent({
  block,
  asset,
  mode,
}: {
  block: VideoBlock;
  asset?: AssetIntent;
  mode: BlockMediaProps["mode"];
}) {
  const source = safeHttpsUrl(asset?.url);
  if (asset?.status !== "ready" || !source) {
    return <div className="media-placeholder video-placeholder">
      <span className="play-mark" aria-hidden="true">▶</span>
      <strong>Video placeholder</strong>
      <small>{asset?.purpose ?? "Asset intent required"}</small>
      <em>{asset?.aspectRatio ?? "16:9"} · Add hosted source</em>
    </div>;
  }

  return <figure className={`authored-media authored-video ${mode}`}>
    <video
      src={source}
      controls
      playsInline
      preload="metadata"
      aria-label={block.caption?.trim() || block.title}
      aria-hidden={mode === "build" || undefined}
      tabIndex={mode === "build" ? -1 : undefined}
    />
    {(block.caption?.trim() || mode === "build") && <figcaption>
      {block.caption?.trim() || "Add a concise video caption in block settings."}
    </figcaption>}
    {asset.transcript?.trim() && <details className="media-transcript">
      <summary>Read transcript</summary>
      <p>{asset.transcript}</p>
    </details>}
    {mode === "build" && <span className="media-source-status">Hosted video · {asset.aspectRatio}</span>}
  </figure>;
}

function IframeContent({
  block,
  mode,
}: {
  block: IframeBlock;
  mode: BlockMediaProps["mode"];
}) {
  const source = safeHttpsUrl(block.embedUrl);
  const fallback = safeHttpsUrl(block.fallbackUrl);
  const accessibleTitle = block.accessibleTitle.trim();
  const fallbackLink = fallback && <a
    className="embed-fallback"
    href={fallback}
    target="_blank"
    rel="noopener noreferrer"
    tabIndex={mode === "build" ? -1 : undefined}
    aria-hidden={mode === "build" || undefined}
    onClick={(event) => event.stopPropagation()}
  >Open accessible fallback <span className="new-tab-cue">(opens in a new tab)</span></a>;

  if (!source || !accessibleTitle) {
    return <div className="embed-placeholder">
      <div aria-hidden="true"><i /><i /><i /><span>Secure embed source required</span></div>
      <strong>Embedded activity placeholder</strong>
      <small>{accessibleTitle || "Add a specific accessible title"}</small>
      {fallbackLink}
    </div>;
  }

  return <div className={`authored-embed ${mode}`}>
    <iframe
      src={source}
      title={accessibleTitle}
      loading="lazy"
      sandbox="allow-forms allow-pointer-lock allow-presentation allow-scripts"
      allow="fullscreen"
      referrerPolicy="no-referrer"
      allowFullScreen
      tabIndex={mode === "build" ? -1 : undefined}
      aria-hidden={mode === "build" || undefined}
    />
    {mode === "build" && <span className="embed-authoring-shield">Interactive in Preview</span>}
    {fallbackLink}
  </div>;
}

export function BlockMedia({ block, asset, mode, selected, onAttachImage, onRemoveImage }: BlockMediaProps) {
  if (block.kind === "image") return <ImageContent asset={asset} mode={mode} selected={selected} onAttachImage={onAttachImage} onRemoveImage={onRemoveImage} />;
  if (block.kind === "video") return <VideoContent block={block} asset={asset} mode={mode} />;
  return <IframeContent block={block} mode={mode} />;
}

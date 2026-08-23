/* eslint-disable @next/next/no-img-element -- Authored lesson media must stay portable for standalone HTML export. */
import { normalizeOptionalImageSource } from "./image-source";
import {
  getMediaAspectRatioPresentation,
  type MediaAspectRatioPresentation,
} from "./block-presentation";
import type {
  AssetIntent,
  IframeBlock,
  ImageBlock,
  VideoBlock,
} from "./lesson-document";
import { normalizeOptionalHttpsUrl } from "./media-authoring";

type MediaBlock = ImageBlock | VideoBlock | IframeBlock;

type BlockMediaProps = {
  block: MediaBlock;
  asset?: AssetIntent;
  mode: "build" | "preview";
};

function safeHttpsUrl(value?: string) {
  const result = normalizeOptionalHttpsUrl(value ?? "");
  return result.ok ? result.url : undefined;
}

function safeImageSource(value?: string) {
  const result = normalizeOptionalImageSource(value ?? "");
  return result.ok ? result.url : undefined;
}

function MediaRatioSpacer({ presentation }: { presentation: MediaAspectRatioPresentation }) {
  if (presentation.key !== "custom") return null;
  return <svg
    className="media-ratio-spacer"
    viewBox={`0 0 ${presentation.width} ${presentation.height}`}
    width={presentation.width}
    height={presentation.height}
    aria-hidden="true"
    focusable="false"
  />;
}

function ImageContent({
  asset,
  mode,
}: {
  asset?: AssetIntent;
  mode: BlockMediaProps["mode"];
}) {
  const source = safeImageSource(asset?.url);
  const alternativeText = asset?.altTextDraft?.trim();
  const mediaRatio = getMediaAspectRatioPresentation(asset?.aspectRatio);
  const canDisplayImage = asset?.status === "ready" && Boolean(source) && (mode === "build" || Boolean(alternativeText));
  if (!canDisplayImage || !source) {
    return <div className="image-authoring-surface">
      <div className="media-placeholder image-placeholder" data-media-ratio={mediaRatio.key}>
        <MediaRatioSpacer presentation={mediaRatio} />
        <div className="media-placeholder-copy">
          <span aria-hidden="true">IMG</span>
          <strong>Image placeholder</strong>
          <small>{asset?.purpose ?? "Asset intent required"}</small>
          <em>{asset?.aspectRatio ?? "16:9"} · {!source ? "Add an image" : "Add alternative text"}</em>
        </div>
      </div>
    </div>;
  }

  return <div className="image-authoring-surface">
    <figure className={`authored-media authored-image ${mode}`}>
      <div className="media-stage" data-media-ratio={mediaRatio.key}>
        <MediaRatioSpacer presentation={mediaRatio} />
        <img
          src={source}
          alt={alternativeText ?? ""}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
        />
        {mode === "build" && <span className={`media-source-status${alternativeText ? "" : " needs-alt-text"}`}>{alternativeText ? (asset.fileName ? `Uploaded · ${asset.fileName}` : `Hosted image · ${asset.aspectRatio}`) : "Image attached · Add alternative text"}</span>}
      </div>
    </figure>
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
  const mediaRatio = getMediaAspectRatioPresentation(asset?.aspectRatio);
  const caption = block.caption?.trim();
  if (asset?.status !== "ready" || !source) {
    return <div className="media-placeholder video-placeholder" data-media-ratio={mediaRatio.key}>
      <MediaRatioSpacer presentation={mediaRatio} />
      <div className="media-placeholder-copy">
        <span className="play-mark" aria-hidden="true">▶</span>
        <strong>Video placeholder</strong>
        <small>{asset?.purpose ?? "Asset intent required"}</small>
        <em>{asset?.aspectRatio ?? "16:9"} · Add hosted source</em>
      </div>
    </div>;
  }

  return <figure className={`authored-media authored-video ${mode}`}>
    <div className="media-stage" data-media-ratio={mediaRatio.key}>
      <MediaRatioSpacer presentation={mediaRatio} />
      <video
        src={source}
        controls
        playsInline
        preload="metadata"
        aria-label={caption ? undefined : block.title}
        aria-labelledby={caption ? `${block.id}-caption` : undefined}
        aria-hidden={mode === "build" || undefined}
        tabIndex={mode === "build" ? -1 : undefined}
      />
      {mode === "build" && <span className="media-source-status">Hosted video · {asset.aspectRatio}</span>}
    </div>
    {(caption || mode === "build") && <figcaption id={`${block.id}-caption`}>
      {caption || "Add a concise video caption in block settings."}
    </figcaption>}
    {asset.transcript?.trim() && <details className="media-transcript">
      <summary>Read transcript</summary>
      <p>{asset.transcript}</p>
    </details>}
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

export function BlockMedia({ block, asset, mode }: BlockMediaProps) {
  if (block.kind === "image") return <ImageContent asset={asset} mode={mode} />;
  if (block.kind === "video") return <VideoContent block={block} asset={asset} mode={mode} />;
  return <IframeContent block={block} mode={mode} />;
}

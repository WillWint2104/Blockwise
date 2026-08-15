"use client";

import { useId, useState } from "react";
import {
  HERO_COVER_FOCAL_POSITIONS,
  HERO_COVER_OVERLAYS,
  resolveLessonHeroPresentation,
  type HeroCoverFocalPosition,
  type HeroCoverOverlay,
  type LessonHeroCover,
  type LessonHeroPresentation,
  type LessonTitleSection,
} from "./lesson-document";
import { ImageAttachmentControl } from "./image-attachment-control";
import { isEmbeddedImageSource } from "./image-source";
import { normalizeOptionalHttpsUrl, type PreparedImageUpload } from "./media-authoring";

const FOCAL_POSITION_LABELS: Record<HeroCoverFocalPosition, string> = {
  "top-left": "Top left",
  "top-center": "Top centre",
  "top-right": "Top right",
  "center-left": "Centre left",
  center: "Centre",
  "center-right": "Centre right",
  "bottom-left": "Bottom left",
  "bottom-center": "Bottom centre",
  "bottom-right": "Bottom right",
};

const OVERLAY_LABELS: Record<HeroCoverOverlay, string> = {
  off: "Off",
  soft: "Soft",
  balanced: "Balanced",
  strong: "Strong",
};

export type TitlePageInspectorProps = {
  /** Canonical schema 1.2 title section. When supplied, it takes precedence over primitive props. */
  section?: LessonTitleSection;
  onSectionChange?: (section: LessonTitleSection) => void;
  /** Legacy fixed-page props retained while older integrations migrate to `section`. */
  title?: string;
  heroCover?: LessonHeroCover;
  heroPresentation?: LessonHeroPresentation;
  onTitleChange?: (title: string) => void;
  onHeroCoverChange?: (heroCover: LessonHeroCover | undefined) => void;
  onAttachImage?: (upload: PreparedImageUpload) => void | string | Promise<void | string>;
  onHeroPresentationChange?: (presentation: LessonHeroPresentation) => void;
  onClose: () => void;
};

type TitleSectionPresentationPatch = Partial<Omit<LessonTitleSection["presentation"], "variant">>;

export function updateTitleSectionPresentation(
  section: LessonTitleSection,
  patch: TitleSectionPresentationPatch,
): LessonTitleSection {
  const presentation = {
    ...section.presentation,
    ...patch,
    variant: section.presentation.variant,
  };
  if (Object.prototype.hasOwnProperty.call(patch, "cover") && !patch.cover) {
    delete presentation.cover;
  }
  return { ...section, presentation };
}

export function TitlePageInspector({
  section,
  onSectionChange,
  title: legacyTitle,
  heroCover: legacyHeroCover,
  heroPresentation,
  onTitleChange,
  onHeroCoverChange,
  onAttachImage,
  onHeroPresentationChange,
  onClose,
}: TitlePageInspectorProps) {
  const title = section?.title ?? legacyTitle ?? "";
  const heroCover = section ? section.presentation.cover : legacyHeroCover;
  const errorId = useId();
  const [imageUrl, setImageUrl] = useState(isEmbeddedImageSource(heroCover?.url) ? "" : heroCover?.url ?? "");
  const [focalPosition, setFocalPosition] = useState<HeroCoverFocalPosition>(
    heroCover?.focalPosition ?? "center",
  );
  const [imageError, setImageError] = useState<string | null>(null);
  const presentation = resolveLessonHeroPresentation(section?.presentation ?? heroPresentation, heroCover);

  const applyImage = () => {
    const normalized = normalizeOptionalHttpsUrl(imageUrl);
    if (!normalized.ok || !normalized.url) {
      setImageError(normalized.ok ? "Enter a complete HTTPS image URL." : normalized.error);
      return;
    }

    setImageUrl(normalized.url);
    setImageError(null);
    changeHeroCover({
      url: normalized.url,
      focalPosition,
      fileName: undefined,
    });
  };

  const clearImage = () => {
    setImageUrl("");
    setFocalPosition("center");
    setImageError(null);
    changeHeroCover(undefined);
  };

  const changeTitle = (nextTitle: string) => {
    if (section && onSectionChange) {
      onSectionChange({ ...section, title: nextTitle });
      return;
    }
    onTitleChange?.(nextTitle);
  };

  const changeHeroCover = (nextCover: LessonHeroCover | undefined) => {
    if (section && onSectionChange) {
      onSectionChange(updateTitleSectionPresentation(section, { cover: nextCover }));
      return;
    }
    onHeroCoverChange?.(nextCover);
  };

  const changeFocalPosition = (nextPosition: HeroCoverFocalPosition) => {
    setFocalPosition(nextPosition);
    if (heroCover) {
      changeHeroCover({
        ...heroCover,
        focalPosition: nextPosition,
      });
    }
  };

  const changePresentation = (patch: Partial<LessonHeroPresentation>) => {
    if (section && onSectionChange) {
      onSectionChange(updateTitleSectionPresentation(section, patch));
      return;
    }
    onHeroPresentationChange?.({ ...presentation, ...patch });
  };

  return (
    <aside className="inspector title-page-inspector" aria-label="Title page settings">
      <div className="panel-head">
        <div>
          <span className="eyebrow">TITLE PAGE</span>
          <strong>Hero</strong>
        </div>
        <button type="button" onClick={onClose} aria-label="Close title page settings">x</button>
      </div>

      <div className="panel-body title-page-panel-body">
        <section className="title-page-setting-group" aria-labelledby={`${errorId}-content`}>
          <span className="field-label" id={`${errorId}-content`}>CONTENT</span>
          <label className="title-page-field">
            <span>Lesson title</span>
            <input
              value={title}
              onChange={(event) => changeTitle(event.target.value)}
            />
          </label>
        </section>

        <section className="title-page-setting-group" aria-labelledby={`${errorId}-image`}>
          <div className="title-page-setting-heading">
            <span className="field-label" id={`${errorId}-image`}>COVER IMAGE</span>
            <small>Optional</small>
          </div>
          <ImageAttachmentControl
            label="Attach a cover image"
            currentSource={heroCover?.url}
            currentFileName={heroCover?.fileName}
            onAttach={async (upload) => {
              const attachmentError = onAttachImage
                ? await onAttachImage(upload)
                : "Image uploads are unavailable in this editor context.";
              if (!attachmentError) {
                setImageUrl("");
                setImageError(null);
              }
              return attachmentError;
            }}
            onRemove={clearImage}
          />
          <label className="title-page-field">
            <span>Or use an image URL</span>
            <input
              type="url"
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              value={imageUrl}
              placeholder="https://images.example.com/lesson-cover.jpg"
              aria-invalid={imageError ? "true" : undefined}
              aria-describedby={imageError ? errorId : undefined}
              onChange={(event) => {
                setImageUrl(event.target.value);
                setImageError(null);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                applyImage();
              }}
            />
          </label>
          <p className="title-page-field-help">Optional: use a credential-free HTTPS image URL instead of a local file.</p>
          {imageError && <p className="title-page-error" id={errorId} role="alert">{imageError}</p>}
          <div className="title-page-image-actions">
            <button className="title-page-apply" type="button" onClick={applyImage}>Apply image</button>
            <button className="title-page-clear" type="button" onClick={clearImage} disabled={!heroCover && !imageUrl}>Remove image</button>
          </div>
          <label className="title-page-field">
            <span>Focal position</span>
            <select
              value={focalPosition}
              onChange={(event) => changeFocalPosition(event.target.value as HeroCoverFocalPosition)}
            >
              {HERO_COVER_FOCAL_POSITIONS.map((position) => (
                <option key={position} value={position}>{FOCAL_POSITION_LABELS[position]}</option>
              ))}
            </select>
          </label>
        </section>

        <section className="title-page-setting-group" aria-labelledby={`${errorId}-treatment`}>
          <span className="field-label" id={`${errorId}-treatment`}>TREATMENT</span>
          <label className="title-page-field">
            <span>Gradient</span>
            <select
              value={presentation.overlay}
              onChange={(event) => changePresentation({ overlay: event.target.value as HeroCoverOverlay })}
            >
              {HERO_COVER_OVERLAYS.map((overlay) => (
                <option key={overlay} value={overlay}>{OVERLAY_LABELS[overlay]}</option>
              ))}
            </select>
          </label>
          <label className="title-page-toggle">
            <span>
              <strong>Show theme pattern</strong>
              <small>Add the theme&apos;s quiet graphic texture.</small>
            </span>
            <input
              type="checkbox"
              checked={presentation.showPattern}
              onChange={(event) => changePresentation({ showPattern: event.target.checked })}
            />
          </label>
          <label className="title-page-toggle">
            <span>
              <strong>Show decorative motif</strong>
              <small>Display the theme&apos;s supporting hero mark.</small>
            </span>
            <input
              type="checkbox"
              checked={presentation.showMotif}
              onChange={(event) => changePresentation({ showMotif: event.target.checked })}
            />
          </label>
        </section>
      </div>
    </aside>
  );
}

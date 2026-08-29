import {
  CONTENT_LAYOUTS,
  HERO_COVER_FOCAL_POSITIONS,
  MAX_SECTION_ITEMS_PER_PAGE,
  OUTCOMES_IMAGE_PLACEMENTS,
  SECTION_PAGING_MODES,
  resolveLessonContentPresentation,
  resolveLessonHeroPresentation,
  resolveLessonOutcomesPresentation,
  type AssetIntent,
  type BlockInteraction,
  type ButtonBlock,
  type HeroCoverFocalPosition,
  type IframeBlock,
  type LessonBlock,
  type LessonContentLayout,
  type LessonDocument,
  type LessonHeroCover,
  type LessonOutcomesImage,
  type LessonSection,
  type LessonSyllabusLink,
  type QuestionBlock,
  type SectionPagingMode,
} from "./lesson-document";
import {
  getAllowedBlockKinds,
  getLessonSectionDefinition,
  isLessonSectionType,
  sectionAcceptsBlocks,
} from "./lesson-section-registry";
import {
  getLessonThemePreset,
  getLessonThemePresetId,
  LESSON_THEME_PRESETS,
} from "./lesson-themes";
import {
  getCalloutPresentation,
  getMediaAspectRatioPresentation,
  getQuestionTypeLabel,
  normalizeBlockVariant,
  type MediaAspectRatioPresentation,
} from "./block-presentation";
import { normalizeOptionalHttpsUrl } from "./media-authoring";
import { isEmbeddedImageSource, normalizeOptionalImageSource } from "./image-source";
import {
  parseAlgebraicExpression,
  questionCanBeGraded,
} from "./question-engine";
import {
  getWidgetDefinition,
  type WidgetDefinition,
} from "./widget-registry";

export type LessonHtmlExport = {
  filename: string;
  html: string;
  warnings: string[];
};

export type LessonHtmlExportOptions = {
  bundledWidgetRegistryKeys?: readonly string[];
};

export type ExportableWidget = {
  domId: string;
  registryKey: string;
  launchLabel: string;
  definition: WidgetDefinition;
};

const HTML_STYLE = String.raw`
*{box-sizing:border-box}
:root{color-scheme:light;--accent:#1f6b4f;--surface:#fff;--text:#18241f;--muted:#53605a;--border:#ceddd5;--callout:#f6f2e8;--question:#f3f8f5;--focus:#e6b75f;--on-accent:#fff;--heading:Georgia,"Times New Roman",serif}
body.theme-corporate{--accent:#176B57;--surface:#fff;--text:#17211d;--muted:#56645e;--border:#d5e0db;--callout:#edf6f2;--question:#f4f8f6;--focus:#0b6b50;--on-accent:#fff;--heading:Inter,ui-sans-serif,system-ui,sans-serif}
body.theme-business{--accent:#00705F;--surface:#FFFDF8;--text:#102632;--muted:#53636B;--border:#BAC7C9;--callout:#F4EFE3;--question:#E6F0EE;--focus:#A5701B;--on-accent:#fff;--heading:Inter,ui-sans-serif,system-ui,sans-serif}
body.theme-studio{--accent:#265fca;--surface:#fff;--text:#17223b;--muted:#56627a;--border:#ccd7ed;--callout:#f2f5fb;--question:#eef4ff;--focus:#5d8ff0;--on-accent:#fff;--heading:Inter,ui-sans-serif,system-ui,sans-serif}
body.theme-contrast{--accent:#111;--surface:#fff;--text:#000;--muted:#292929;--border:#595959;--callout:#fff6ce;--question:#f4f4f4;--focus:#f0bd00;--on-accent:#fff;--heading:Georgia,"Times New Roman",serif}
html{scroll-behavior:smooth}
body{margin:0;background:color-mix(in srgb,var(--accent) 5%,#f4f7f5);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6}
.skip-link{position:fixed;z-index:50;top:8px;left:8px;transform:translateY(-150%);border-radius:8px;background:var(--accent);color:var(--on-accent);padding:9px 12px;font-weight:850}.skip-link:focus{transform:translateY(0);outline:3px solid var(--focus);outline-offset:2px}.sr-only{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important}
button,input{font:inherit}.reading-progress{position:fixed;inset:0 0 auto;z-index:20;height:4px;background:color-mix(in srgb,var(--accent) 13%,transparent)}.reading-progress progress{display:block;width:100%;height:4px;appearance:none;border:0;background:transparent}.reading-progress progress::-webkit-progress-bar{background:transparent}.reading-progress progress::-webkit-progress-value{background:var(--accent)}.reading-progress progress::-moz-progress-bar{background:var(--accent)}
.lesson-header{padding:68px 22px 48px;background:var(--surface);border-bottom:1px solid var(--border)}.lesson-header-inner,.lesson-main,.lesson-footer{width:min(840px,calc(100% - 32px));margin-inline:auto}.lesson-kicker{margin:0 0 10px;color:var(--accent);font-size:.75rem;font-weight:850;letter-spacing:.12em;text-transform:uppercase}.lesson-header h1{max-width:760px;margin:0;font-family:var(--heading);font-size:clamp(2.25rem,7vw,4.65rem);font-weight:500;line-height:1.02;letter-spacing:-.035em}.lesson-summary{max-width:680px;margin:20px 0 0;color:var(--muted);font-size:1.05rem}.lesson-meta{display:flex;flex-wrap:wrap;gap:9px;margin-top:24px}.lesson-meta span{border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--accent) 4%,var(--surface));padding:7px 11px;color:var(--muted);font-size:.76rem;font-weight:750}.lesson-outcomes{margin:30px 0 0;padding:18px 20px 18px 42px;border-left:4px solid var(--accent);border-radius:0 12px 12px 0;background:color-mix(in srgb,var(--accent) 6%,var(--surface))}.lesson-outcomes strong{display:block;margin-left:-21px;margin-bottom:7px;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase}.lesson-outcomes li{padding-left:3px;color:var(--muted)}
.lesson-main{padding-block:34px 72px}.lesson-block{position:relative;margin:0 0 20px;padding:clamp(22px,4vw,36px);border:1px solid var(--border);border-radius:16px;background:var(--surface);box-shadow:0 9px 28px #13291f0b;transition:opacity .18s,transform .18s,box-shadow .18s}.lesson-block.callout{background:var(--callout)}.lesson-block.question{background:var(--question)}.lesson-block.is-muted{opacity:.16}.lesson-block.is-focused{z-index:2;transform:scale(1.01);box-shadow:0 22px 62px #13291f22}.block-heading{margin:0;font-family:var(--heading);font-size:clamp(1.55rem,4vw,2.25rem);font-weight:500;line-height:1.15}.block-body{margin:12px 0 0;color:var(--muted);white-space:pre-line}.callout-mark{width:34px;height:34px;display:grid;place-items:center;margin-bottom:14px;border-radius:50%;background:var(--accent);color:var(--on-accent);font-weight:900}.focus-control{position:absolute;top:12px;right:12px;border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--accent);padding:7px 10px;font-size:.72rem;font-weight:850;cursor:pointer}.focus-control:focus-visible,.question-form input:focus-visible,.question-form button:focus-visible,.embed-fallback:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
.authored-media{margin:0 0 24px;overflow:hidden;border:1px solid var(--border);border-radius:12px;background:#0d1511}.authored-media img,.authored-media video{display:block;width:100%;max-height:620px;object-fit:contain}.authored-media figcaption{padding:11px 14px;background:var(--surface);color:var(--muted);font-size:.84rem}.media-transcript{border-top:1px solid var(--border);background:var(--surface)}.media-transcript summary{padding:11px 14px;color:var(--accent);font-size:.84rem;font-weight:850;cursor:pointer}.media-transcript p{margin:0;padding:0 14px 16px;color:var(--muted);white-space:pre-wrap}.media-placeholder,.embed-placeholder{min-height:180px;display:grid;place-items:center;align-content:center;gap:5px;margin:0 0 24px;padding:24px;border:1px dashed var(--border);border-radius:12px;background:color-mix(in srgb,var(--accent) 4%,var(--surface));text-align:center}.media-placeholder strong,.embed-placeholder strong{font-family:var(--heading);font-size:1.15rem}.media-placeholder small,.embed-placeholder small{max-width:520px;color:var(--muted)}.authored-embed{margin-bottom:24px}.authored-embed iframe{display:block;width:100%;min-height:440px;border:1px solid var(--border);border-radius:12px;background:#fff}.embed-fallback{display:inline-block;margin-top:9px;color:var(--accent);font-size:.82rem;font-weight:800}.new-tab-cue{font-weight:500}
.code-example{margin-top:20px;overflow:hidden;border:1px solid #33443b;border-radius:11px;background:#121a16;color:#edf5f0}.code-example figcaption{padding:9px 13px;border-bottom:1px solid #33443b;color:#a9bbb1;font-size:.74rem;font-weight:800}.code-example pre{margin:0;overflow:auto;padding:17px;line-height:1.55;tab-size:2}.code-example code{font-family:"SFMono-Regular",Consolas,"Liberation Mono",monospace;font-size:.86rem;white-space:pre}
.question-form{margin-top:23px}.question-field{display:grid;gap:7px}.question-field>span,.choice-fieldset legend{font-size:.78rem;font-weight:850}.question-input-row{display:flex;flex-wrap:wrap;gap:9px}.question-input-row input{min-width:190px;flex:1;border:1px solid var(--border);border-radius:9px;background:var(--surface);padding:11px 12px}.question-form button{border:0;border-radius:9px;background:var(--accent);color:var(--on-accent);padding:10px 17px;font-weight:850;cursor:pointer}.choice-fieldset{display:grid;gap:9px;margin:0;padding:0;border:0}.choice-option{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--border);border-radius:10px;background:var(--surface);padding:12px;cursor:pointer}.choice-option:has(input:checked){border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 15%,transparent)}.choice-option input{margin-top:.32em;accent-color:var(--accent)}.choice-fieldset>button{justify-self:start;margin-top:5px}.question-result{min-height:1.5em;margin:12px 0 0;font-weight:760}.question-form.is-correct .question-result{color:#17623f}.question-form.is-incorrect .question-result{color:#963e32}.question-unavailable{margin-top:20px;border:1px dashed var(--border);border-radius:9px;padding:12px;color:var(--muted);font-size:.86rem}
.lesson-footer{padding:24px 0 44px;border-top:1px solid var(--border);color:var(--muted);font-size:.76rem;text-align:center}
@media(max-width:600px){.lesson-header{padding-top:50px}.lesson-header-inner,.lesson-main,.lesson-footer{width:min(100% - 20px,840px)}.lesson-block{padding:22px 18px}.lesson-block:has(.focus-control) .block-heading{padding-right:80px}.authored-embed iframe{min-height:330px}.question-input-row{display:grid}.question-input-row input{min-width:0}.focus-control{font-size:.68rem}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.lesson-block{transition:none}}
@media print{.reading-progress,.focus-control,.question-form button{display:none!important}body{background:#fff}.lesson-header{padding-top:20px}.lesson-block{break-inside:avoid;box-shadow:none}}
:root{--canvas:#edf3ef;--hero-bg:#173e31;--hero-gradient:linear-gradient(145deg,#173d30 0%,#245f48 62%,#3f7b61 100%);--hero-ink:#f8f3e9;--hero-muted:#c9d9d1;--hero-line:#6c9a87;--hero-pattern:radial-gradient(circle at 88% 12%,#debd7738 0 14%,transparent 14.2%),linear-gradient(125deg,transparent 0 58%,#ffffff08 58% 59%,transparent 59%);--outcomes-bg:#f4eee2;--flow-shadow:0 28px 80px #173e3114}
body.theme-corporate{--canvas:#f1f5f3;--hero-bg:#123d32;--hero-gradient:linear-gradient(135deg,#123d32 0%,#17634e 100%);--hero-ink:#fff;--hero-muted:#cce7de;--hero-line:#b4f1dc;--hero-pattern:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);--outcomes-bg:#edf3f0;--flow-shadow:0 20px 55px #123d321a}
body.theme-business{--canvas:#E8EEF0;--hero-bg:#0D1F2A;--hero-gradient:linear-gradient(104deg,#0D1F2A 0%,#142F3A 63%,#00705F 63%,#008A73 100%);--hero-ink:#fff;--hero-muted:#C4D1D2;--hero-line:#E0BF76;--hero-pattern:linear-gradient(#ffffff0d 1px,transparent 1px),linear-gradient(90deg,#ffffff0b 1px,transparent 1px),linear-gradient(90deg,transparent 0 72%,#e0bf763d 72% 72.2%,transparent 72.2%);--outcomes-bg:#F4EFE3;--flow-shadow:0 16px 42px #0d1f2a21}
body.theme-studio{--canvas:#edf2fb;--hero-bg:#10285c;--hero-gradient:linear-gradient(140deg,#0d1b35 0%,#173c77 58%,#266ce0 100%);--hero-ink:#f6f8ff;--hero-muted:#c8d5f0;--hero-line:#7397e2;--hero-pattern:radial-gradient(circle at 82% 22%,#5d8ff05c 0 17%,transparent 17.2%),linear-gradient(135deg,transparent 0 66%,#8cacff21 66% 67%,transparent 67%);--outcomes-bg:#e9f0ff;--flow-shadow:0 28px 80px #10285c1a}
body.theme-contrast{--canvas:#fff;--hero-bg:#111;--hero-gradient:#000;--hero-ink:#fff;--hero-muted:#e5e5e5;--hero-line:#f0bd00;--hero-pattern:linear-gradient(135deg,transparent 0 73%,#f0bd00 73% 74.5%,transparent 74.5%);--outcomes-bg:#fff6ce;--flow-shadow:none}
body{background:var(--canvas)}
.lesson-hero{position:relative;isolation:isolate;min-height:min(780px,92svh);display:grid;align-items:end;overflow:hidden;padding:clamp(36px,7vw,76px) 22px;background:var(--hero-gradient);color:var(--hero-ink)}
.lesson-hero:not(.has-cover).cover-overlay-off{background:var(--accent)}
.lesson-hero-cover{position:absolute;inset:0;z-index:0;width:100%;height:100%;object-fit:cover;pointer-events:none;user-select:none}
.lesson-hero-cover.cover-position-top-left{object-position:left top}.lesson-hero-cover.cover-position-top-center{object-position:center top}.lesson-hero-cover.cover-position-top-right{object-position:right top}.lesson-hero-cover.cover-position-center-left{object-position:left center}.lesson-hero-cover.cover-position-center{object-position:center center}.lesson-hero-cover.cover-position-center-right{object-position:right center}.lesson-hero-cover.cover-position-bottom-left{object-position:left bottom}.lesson-hero-cover.cover-position-bottom-center{object-position:center bottom}.lesson-hero-cover.cover-position-bottom-right{object-position:right bottom}
.lesson-hero-cover-scrim{position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(105deg,color-mix(in srgb,var(--hero-bg) 84%,#07100c) 0%,color-mix(in srgb,var(--hero-bg) 70%,#07100ca8) 62%,#07100c38 100%)}.theme-business .lesson-hero-cover-scrim{background:linear-gradient(102deg,#0d1f2af5 0%,#0d1f2ad9 58%,#00705fbd 100%)}.lesson-hero-cover-scrim.cover-overlay-soft{opacity:.56}.lesson-hero-cover-scrim.cover-overlay-balanced{opacity:.78}.lesson-hero-cover-scrim.cover-overlay-strong{opacity:.94}
.lesson-hero-pattern{position:absolute;inset:0;z-index:2;pointer-events:none;background:var(--hero-pattern)}.theme-business .lesson-hero-pattern{background-size:100% 42px,42px 100%,100% 100%;-webkit-mask-image:linear-gradient(to left,#000 0 48%,transparent 84%);mask-image:linear-gradient(to left,#000 0 48%,transparent 84%)}
.lesson-hero-mark{position:absolute;z-index:3;right:clamp(-150px,-7vw,-40px);bottom:clamp(-220px,-12vw,-90px);width:clamp(310px,38vw,620px);aspect-ratio:1;border:1px solid var(--hero-line);border-radius:50%;opacity:.55;pointer-events:none}.theme-corporate .lesson-hero-mark{right:clamp(-90px,-4vw,-28px);bottom:clamp(-90px,-5vw,-36px);width:clamp(280px,34vw,500px);aspect-ratio:1.45;border-radius:18px}.theme-business .lesson-hero-mark{right:clamp(24px,6vw,82px);bottom:clamp(34px,8vw,92px);width:clamp(220px,26vw,360px);aspect-ratio:1.65;border-color:#e0bf7680;border-radius:4px;opacity:.88}.theme-business .lesson-hero-mark::before{content:"";position:absolute;inset:12% 40% 12% 9%;border:1px solid #c4d1d266;border-radius:2px}.theme-business .lesson-hero-mark::after{content:"";position:absolute;right:26%;bottom:17%;width:clamp(8px,1vw,12px);height:22%;background:#e0bf76;box-shadow:clamp(15px,1.8vw,25px) clamp(-14px,-1.2vw,-9px) 0 #e0bf76,clamp(30px,3.6vw,50px) clamp(-32px,-2.8vw,-20px) 0 #e0bf76}
.lesson-hero-inner{position:relative;z-index:3}.lesson-hero-inner,.outcomes-inner,.lesson-content-inner,.lesson-footer{width:min(920px,calc(100% - 32px));margin-inline:auto}.hero-wordmark{display:flex;align-items:center;gap:10px;margin-bottom:clamp(72px,14vh,148px);color:var(--hero-muted);font-size:.72rem;font-weight:850;letter-spacing:.14em;text-transform:uppercase}.hero-mark{width:31px;height:31px;display:grid;place-items:center;border:1px solid var(--hero-line);border-radius:9px;color:var(--hero-ink);font-family:var(--heading);font-size:1rem;letter-spacing:0}.lesson-hero .lesson-kicker{margin:0 0 14px;color:var(--hero-muted);font-size:.75rem;font-weight:850;letter-spacing:.14em;text-transform:uppercase}.lesson-hero h1{max-width:820px;margin:0;font-family:var(--heading);font-size:clamp(3rem,9vw,6.9rem);font-weight:500;line-height:.94;letter-spacing:-.052em;overflow-wrap:anywhere;text-wrap:balance}.theme-corporate .lesson-hero h1{font-size:clamp(3rem,8vw,6.1rem);font-weight:720;line-height:.98}.theme-business .lesson-hero h1{max-width:760px;font-size:clamp(3rem,7.5vw,5.8rem);font-weight:680;line-height:.98;letter-spacing:-.03em}.theme-business .lesson-hero .lesson-kicker{color:#d6bd7a}.theme-studio .lesson-hero h1{font-weight:780}.theme-contrast .lesson-hero h1{letter-spacing:-.035em}.lesson-hero .lesson-meta{margin-top:clamp(28px,5vw,44px)}.lesson-hero .lesson-meta span{border-color:color-mix(in srgb,var(--hero-line) 72%,transparent);background:color-mix(in srgb,var(--hero-bg) 78%,transparent);color:var(--hero-muted)}.hero-start{display:inline-flex;align-items:center;gap:10px;margin-top:30px;color:var(--hero-ink);font-size:.82rem;font-weight:850;text-underline-offset:5px}.hero-start:focus-visible{outline:3px solid var(--focus);outline-offset:5px}.theme-corporate .hero-start:focus-visible{outline-color:#b4f1dc}.hero-start span{font-size:1.1rem}
.lesson-main{display:block;width:auto;margin:0;padding:0}.lesson-outcomes-section{min-height:72svh;display:grid;align-items:center;padding:clamp(76px,11vw,132px) 22px;background:var(--outcomes-bg);border-bottom:1px solid color-mix(in srgb,var(--accent) 18%,var(--border))}.outcomes-inner{display:grid;grid-template-columns:minmax(220px,.78fr) minmax(320px,1.22fr);gap:clamp(44px,8vw,108px);align-items:start}.section-kicker{margin:0 0 12px;color:var(--accent);font-size:.74rem;font-weight:900;letter-spacing:.14em;text-transform:uppercase}.outcomes-copy h2,.content-intro h2{margin:0;font-family:var(--heading);font-size:clamp(2.25rem,5vw,4rem);font-weight:500;line-height:1.04;letter-spacing:-.035em;text-wrap:balance}.theme-corporate .outcomes-copy h2,.theme-corporate .content-intro h2{font-weight:720}.theme-business .outcomes-copy h2,.theme-business .content-intro h2{font-weight:680}.theme-studio .outcomes-copy h2,.theme-studio .content-intro h2{font-weight:760}.outcomes-copy p:last-child,.content-intro p:last-child{max-width:560px;margin:20px 0 0;color:var(--muted)}.outcome-list{display:grid;gap:0;margin:0;padding:0;list-style:none;counter-reset:outcome}.outcome-list li{counter-increment:outcome;display:grid;grid-template-columns:48px 1fr;gap:18px;align-items:start;padding:22px 0;border-top:1px solid color-mix(in srgb,var(--accent) 23%,var(--border));font-size:clamp(1.02rem,2vw,1.24rem);font-weight:690;line-height:1.45}.outcome-list li:last-child{border-bottom:1px solid color-mix(in srgb,var(--accent) 23%,var(--border))}.outcome-number::before{content:counter(outcome,decimal-leading-zero);color:var(--accent);font-size:.74rem;font-weight:900;letter-spacing:.08em}
.lesson-content-section{padding:clamp(76px,10vw,124px) 22px clamp(92px,12vw,150px);background:var(--canvas)}.content-intro{max-width:690px;margin-bottom:clamp(38px,6vw,64px)}.lesson-content-flow{overflow:clip;border:1px solid var(--border);border-radius:26px;background:var(--surface);box-shadow:var(--flow-shadow)}.theme-corporate .lesson-content-flow{border-radius:12px}.theme-business .lesson-content-flow{border-radius:8px}.lesson-content-flow .lesson-block{position:relative;margin:0;padding:clamp(30px,5vw,52px);border:0;border-radius:0;background:transparent;box-shadow:none;transition:opacity .18s,box-shadow .18s}.lesson-content-flow .lesson-block+.lesson-block::before{content:"";position:absolute;inset:0 clamp(30px,5vw,52px) auto;height:1px;background:var(--border)}.lesson-content-flow .lesson-block.callout{background:var(--callout);box-shadow:inset 5px 0 0 var(--accent)}.lesson-content-flow .lesson-block.question{background:var(--question)}.theme-corporate .lesson-content-flow .lesson-block.question,.theme-business .lesson-content-flow .lesson-block.question{box-shadow:inset 0 3px 0 var(--accent)}.lesson-content-flow .lesson-block.callout::before,.lesson-content-flow .lesson-block.question::before{inset-inline:0}.lesson-content-flow .lesson-block.is-muted{opacity:.14}.lesson-content-flow .lesson-block.is-focused{z-index:2;transform:none;box-shadow:inset 0 0 0 3px var(--focus)}.lesson-content-flow .block-heading{max-width:720px;font-size:clamp(1.6rem,4vw,2.45rem);letter-spacing:-.018em;text-wrap:balance}.theme-corporate .lesson-content-flow .block-heading,.theme-studio .lesson-content-flow .block-heading{font-weight:720}.theme-business .lesson-content-flow .block-heading{font-weight:680}.lesson-content-flow .block-body{max-width:70ch;margin-top:14px;font-size:1.02rem}.lesson-content-flow .callout-mark{margin-bottom:18px}.theme-corporate .lesson-content-flow .callout-mark{border-radius:7px}.theme-business .lesson-content-flow .callout-mark{border-radius:4px}.lesson-content-flow .focus-control{top:18px;right:18px}
.theme-business .lesson-hero{border-left:6px solid var(--focus)}.theme-business .lesson-hero h1{max-width:720px;font-size:clamp(3rem,7vw,5.3rem);font-weight:620;line-height:.98;letter-spacing:-.012em}.theme-business .lesson-hero .lesson-kicker{color:#e0bf76}.theme-business .lesson-outcomes-section{border-top:4px solid var(--focus);background:var(--outcomes-bg)}.theme-business .outcomes-copy h2,.theme-business .content-intro h2{font-weight:620;letter-spacing:-.012em}.theme-business .outcome-list li{border-color:#d7ceba}.theme-business .outcome-number::before{color:var(--focus)}.theme-business .lesson-outcomes-background-scrim{background:linear-gradient(90deg,#f4efe3fa 0%,#f4efe3f2 62%,#f4efe3bf 100%)}.theme-business .content-intro{max-width:none;margin-bottom:12px;border-radius:4px;background:#0d1f2a;padding:clamp(24px,4vw,34px);color:#f7f4ea}.theme-business .content-intro .section-kicker{color:#e0bf76}.theme-business .content-intro h2{color:#f7f4ea}.theme-business .content-intro p:last-child{color:#c4d1d2}.theme-business .lesson-content-flow{border-radius:4px}.theme-business .lesson-content-flow .block-heading{font-weight:620}
.lesson-footer{width:min(920px,calc(100% - 32px));padding:28px 0 48px;border:0}
@media(max-width:720px){.lesson-hero{min-height:88svh;padding-inline:14px}.lesson-hero-cover{min-width:100%;min-height:100%}.lesson-hero-cover-scrim{background:linear-gradient(180deg,#07100c24,color-mix(in srgb,var(--hero-bg) 68%,#07100ccc) 52%,color-mix(in srgb,var(--hero-bg) 82%,#07100c) 100%)}.lesson-hero-pattern{background-position:center}.lesson-hero-mark{right:-120px;bottom:-150px;width:360px}.theme-business .lesson-hero-mark{display:none}.lesson-hero-inner,.outcomes-inner,.lesson-content-inner,.lesson-footer{width:min(100% - 12px,920px)}.hero-wordmark{margin-bottom:64px}.lesson-hero h1{font-size:clamp(3rem,16vw,5.5rem)}.theme-business .lesson-hero h1{font-size:clamp(3rem,14vw,5rem)}.lesson-hero .lesson-meta span:nth-child(2){width:100%;border-radius:14px}.lesson-outcomes-section{min-height:0;padding:76px 14px}.outcomes-inner{grid-template-columns:1fr;gap:42px}.lesson-content-section{padding:76px 14px 96px}.lesson-content-flow{border-radius:18px}.lesson-content-flow .lesson-block{padding:30px 20px}.lesson-content-flow .lesson-block+.lesson-block::before{inset-inline:20px}.lesson-content-flow .lesson-block.callout::before,.lesson-content-flow .lesson-block.question::before{inset-inline:0}.lesson-content-flow .focus-control{top:12px;right:12px}}
@media print{body{background:#fff}.lesson-hero{min-height:0;padding:40px 22px;background:#fff!important;color:#000}.lesson-hero-cover,.lesson-hero-cover-scrim,.lesson-hero-pattern,.lesson-hero-mark{display:none}.hero-wordmark,.lesson-hero .lesson-kicker,.lesson-hero .lesson-meta span{color:#333}.hero-wordmark{margin-bottom:52px}.lesson-outcomes-section{min-height:0;padding-block:50px;background:#fff}.lesson-content-section{padding-block:50px;background:#fff}.lesson-content-flow{box-shadow:none}.theme-business .content-intro{background:#fff!important;color:#000}.theme-business .content-intro :is(.section-kicker,h2,p:last-child){color:#000}.hero-start{display:none!important}}
.lesson-outcomes-section{position:relative;isolation:isolate;overflow:hidden}.outcomes-inner{position:relative;z-index:2;grid-template-areas:"copy goals"}.outcomes-copy{grid-area:copy}.outcomes-goals{grid-area:goals;min-width:0}.lesson-outcomes-image{grid-area:media;overflow:hidden;margin:0;border:1px solid color-mix(in srgb,var(--accent) 22%,var(--border));border-radius:18px;background:var(--surface);box-shadow:var(--flow-shadow)}.lesson-outcomes-image img{display:block;width:100%;height:100%;min-height:260px;max-height:560px;object-fit:cover}.lesson-outcomes-background-image{position:absolute;inset:0;z-index:0;width:100%;height:100%;object-fit:cover}.lesson-outcomes-background-scrim{position:absolute;inset:0;z-index:1;background:color-mix(in srgb,var(--outcomes-bg) 88%,transparent)}.outcomes-image-top .outcomes-inner{grid-template-areas:"media media" "copy goals"}.outcomes-image-left .outcomes-inner{grid-template-columns:minmax(280px,.9fr) minmax(320px,1.1fr);grid-template-areas:"media copy" "media goals"}.outcomes-image-right .outcomes-inner{grid-template-columns:minmax(320px,1.1fr) minmax(280px,.9fr);grid-template-areas:"copy media" "goals media"}.outcomes-image-left .lesson-outcomes-image,.outcomes-image-right .lesson-outcomes-image{align-self:stretch}.outcomes-image-left .lesson-outcomes-image img,.outcomes-image-right .lesson-outcomes-image img{max-height:none}.outcome-number::before{content:none}.outcome-copy{min-width:0}.outcome-copy p{margin:0}.syllabus-link{display:inline-flex;align-items:center;margin-top:11px;border:1px solid color-mix(in srgb,var(--accent) 28%,var(--border));border-radius:999px;background:var(--surface);color:var(--accent);padding:7px 11px;font-size:.76rem;font-weight:850;line-height:1.25;text-decoration:none}.syllabus-link:hover{text-decoration:underline;text-underline-offset:3px}
.section-deck-page[hidden]{display:none!important}.section-deck:not(.is-paged) .section-deck-page+.section-deck-page{margin-top:24px;padding-top:24px;border-top:1px solid var(--border)}.section-pager{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:24px;border-top:1px solid var(--border);padding-top:18px}.lesson-content-flow>.section-pager{margin:0;padding:18px clamp(30px,5vw,52px)}.section-pager button{border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--accent);padding:9px 14px;font-size:.79rem;font-weight:850;cursor:pointer}.section-pager button:disabled{opacity:.42;cursor:not-allowed}.section-pager [data-deck-status]{color:var(--muted);font-size:.78rem;font-weight:800}.section-deck-page:focus{outline:0}
.lesson-content-flow.layout-cards,.lesson-content-flow.layout-spotlight{overflow:visible;border:0;background:transparent;box-shadow:none}.lesson-content-flow.layout-cards .lesson-content-page{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.lesson-content-flow.layout-cards .lesson-block{border:1px solid var(--border);border-radius:16px;background:var(--surface);box-shadow:0 12px 34px #13291f0d}.lesson-content-flow.layout-cards .lesson-block+.lesson-block::before{display:none}.lesson-content-flow.layout-cards .lesson-block.callout{background:var(--callout)}.lesson-content-flow.layout-cards .lesson-block.question{background:var(--question)}.lesson-content-flow.layout-spotlight .lesson-content-page{display:grid;gap:24px}.lesson-content-flow.layout-spotlight .lesson-block{min-height:min(520px,70svh);display:flex;flex-direction:column;justify-content:center;border:1px solid var(--border);border-radius:24px;background:var(--surface);box-shadow:var(--flow-shadow)}.lesson-content-flow.layout-spotlight .lesson-block+.lesson-block::before{display:none}.lesson-content-flow.layout-spotlight .lesson-block.callout{background:var(--callout)}.lesson-content-flow.layout-spotlight .lesson-block.question{background:var(--question)}
.lesson-block.is-highlighted-note{background:color-mix(in srgb,var(--focus) 12%,var(--surface))!important;box-shadow:inset 0 0 0 3px var(--focus)!important}.lesson-button-row{display:flex;margin-top:24px}.lesson-button-row.align-left{justify-content:flex-start}.lesson-button-row.align-center{justify-content:center}.lesson-button-row.align-right{justify-content:flex-end}.lesson-action{display:inline-flex;min-height:46px;align-items:center;justify-content:center;gap:9px;border:1px solid transparent;border-radius:10px;padding:11px 17px;font:inherit;font-size:.9rem;font-weight:850;line-height:1.2;text-decoration:none;cursor:pointer}.lesson-action-primary{background:var(--accent);color:var(--on-accent)}.lesson-action-secondary{border-color:var(--accent);background:var(--surface);color:var(--accent)}.lesson-action-text{background:transparent;color:var(--accent);padding-inline:5px;text-decoration:underline;text-underline-offset:4px}.lesson-action:disabled{opacity:.45;cursor:not-allowed}.lesson-button-symbol{font-size:1.05em}.block-interaction-row{display:flex;flex-wrap:wrap;align-items:center;gap:9px;margin-top:22px;padding-top:18px;border-top:1px solid var(--border)}.block-interaction-control{min-height:40px;border-radius:999px;padding:8px 13px;font-size:.78rem}
.lesson-modal{width:min(720px,calc(100% - 28px));max-height:min(82svh,760px);overflow:auto;border:1px solid var(--border);border-radius:18px;background:var(--surface);color:var(--text);padding:0;box-shadow:0 32px 100px #07100c55}.lesson-modal::backdrop{background:#07100c99;backdrop-filter:blur(3px)}.lesson-modal-head{position:sticky;z-index:2;top:0;display:flex;align-items:center;justify-content:space-between;gap:16px;border-bottom:1px solid var(--border);background:var(--surface);padding:16px 18px}.lesson-modal-head h2{margin:0;font-family:var(--heading);font-size:1.25rem}.lesson-modal-close{border:1px solid var(--border);border-radius:999px;background:var(--surface);color:var(--accent);padding:7px 12px;font-weight:850;cursor:pointer}.lesson-modal-content{padding:20px}.lesson-modal-content .lesson-block{margin:0;border:0;box-shadow:none;padding:0}.lesson-modal-content .focus-control,.lesson-modal-content .lesson-button-row{display:none}
.focus-control:focus-visible,.question-form input:focus-visible,.question-form button:focus-visible,.embed-fallback:focus-visible,.syllabus-link:focus-visible,.section-pager button:focus-visible,.lesson-action:focus-visible,.lesson-modal-close:focus-visible,.lesson-section-nav-toggle:focus-visible,.lesson-section-navigation a:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
.lesson-practice-section{background:color-mix(in srgb,var(--accent) 7%,var(--surface))}.lesson-recap-section{background:var(--outcomes-bg)}.lesson-transition-section,.lesson-completion-section{min-height:56svh;display:grid;place-items:center;padding:clamp(78px,12vw,150px) 22px}.lesson-transition-section{background:var(--hero-bg);color:var(--hero-ink)}.lesson-completion-section{background:var(--surface);border-block:1px solid var(--border)}.designed-section-inner{width:min(760px,calc(100% - 32px));margin-inline:auto;text-align:center}.designed-section-inner h2{margin:0;font-family:var(--heading);font-size:clamp(2.6rem,7vw,5.4rem);font-weight:600;line-height:1;letter-spacing:-.045em;text-wrap:balance}.designed-section-inner>p:last-child{max-width:620px;margin:24px auto 0;color:var(--muted);font-size:1.05rem}.lesson-transition-section .section-kicker,.lesson-transition-section .designed-section-inner>p:last-child{color:var(--hero-muted)}
.lesson-section-nav-toggle{display:none}.lesson-section-navigation{width:min(920px,calc(100% - 32px));margin:16px auto;border:1px solid var(--border);border-radius:16px;background:var(--surface);padding:14px;box-shadow:var(--flow-shadow)}.lesson-section-navigation[hidden]{display:none}.lesson-section-navigation-head{display:none;gap:10px;padding:4px 5px 13px;border-bottom:1px solid var(--border)}.js .lesson-section-navigation-head{display:grid}.lesson-section-navigation-head>div{display:flex;align-items:baseline;justify-content:space-between;gap:12px}.lesson-section-navigation-head strong{font-size:.78rem}.lesson-section-navigation-head span{color:var(--muted);font-size:.68rem;font-weight:750}.lesson-section-navigation progress{width:100%;height:5px;appearance:none;border:0;background:color-mix(in srgb,var(--accent) 11%,transparent)}.lesson-section-navigation progress::-webkit-progress-bar{background:color-mix(in srgb,var(--accent) 11%,transparent)}.lesson-section-navigation progress::-webkit-progress-value{background:var(--accent)}.lesson-section-navigation progress::-moz-progress-bar{background:var(--accent)}.lesson-section-navigation ol{display:grid;gap:3px;margin:10px 0 0;padding:0;list-style:none}.lesson-section-navigation a{display:grid;grid-template-columns:28px minmax(0,1fr);gap:1px 8px;align-items:center;border-radius:9px;padding:8px;color:var(--text);text-decoration:none}.lesson-section-navigation a:hover,.lesson-section-navigation a[aria-current="location"]{background:color-mix(in srgb,var(--accent) 9%,var(--surface));color:var(--accent)}.lesson-section-navigation a>span{grid-row:1/3;color:var(--muted);font-size:.62rem;font-weight:900}.lesson-section-navigation a strong{overflow:hidden;text-overflow:ellipsis;font-size:.74rem;white-space:nowrap}.lesson-section-navigation a small{min-height:1em;color:var(--muted);font-size:.61rem}.no-script-note{width:min(920px,calc(100% - 32px));margin:16px auto;border:1px solid var(--border);border-radius:10px;background:var(--surface);padding:12px 14px;color:var(--muted);font-size:.8rem}.js .lesson-section-nav-toggle{position:fixed;z-index:42;top:12px;right:12px;display:inline-flex;align-items:center;gap:8px;border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--surface) 94%,transparent);color:var(--accent);padding:9px 13px;font-weight:850;box-shadow:0 9px 28px #13291f1c;backdrop-filter:blur(10px);cursor:pointer}.js .lesson-section-navigation{position:fixed;z-index:41;top:55px;right:12px;bottom:74px;width:230px;max-height:calc(100vh - 129px);margin:0;overflow:auto}.has-learner-widgets .lesson-section-navigation{bottom:78px}.js .reading-progress{display:block}html:not(.js) .reading-progress{display:none}
@media(max-width:720px){.outcomes-inner,.outcomes-image-top .outcomes-inner,.outcomes-image-left .outcomes-inner,.outcomes-image-right .outcomes-inner{grid-template-columns:1fr;grid-template-areas:"media" "copy" "goals"}.outcomes-image-none .outcomes-inner,.outcomes-image-background .outcomes-inner{grid-template-areas:"copy" "goals"}.lesson-outcomes-image img{min-height:220px;max-height:420px}.lesson-content-flow.layout-cards .lesson-content-page{grid-template-columns:1fr}.section-pager{flex-wrap:wrap}.section-pager [data-deck-status]{order:-1;width:100%;text-align:center}.lesson-content-flow.layout-spotlight .lesson-block{min-height:0}.lesson-transition-section,.lesson-completion-section{min-height:48svh;padding-inline:14px}.designed-section-inner{width:min(100% - 12px,760px)}.js .lesson-section-navigation{right:8px;bottom:64px;width:min(310px,calc(100vw - 16px));max-height:calc(100vh - 124px)}}
@media print{.section-pager,.lesson-modal,.lesson-section-nav-toggle,.lesson-section-navigation,.no-script-note{display:none!important}.section-deck-page[hidden]{display:block!important}.lesson-content-flow.layout-spotlight .lesson-block{min-height:0}.lesson-action{border:1px solid #555;color:#000;background:#fff}.lesson-transition-section,.lesson-completion-section{min-height:0;background:#fff;color:#000}}`;

const EXPORT_THEME_BLOCK_TOKEN_STYLE = LESSON_THEME_PRESETS.map(({ id, tokens }) => `
body.theme-${id}{--idea-accent:${tokens.ideaAccent};--note-accent:${tokens.noteAccent};--warning-accent:${tokens.warningAccent};--code-surface:${tokens.codeSurface};--code-text:${tokens.codeText};--feedback-correct:${tokens.feedbackCorrect};--feedback-incorrect:${tokens.feedbackIncorrect}}`).join("");

const EXPORT_BLOCK_PRESENTATION_STYLE = String.raw`
:root{--idea-accent:var(--accent);--note-accent:#426b82;--warning-accent:#a26016;--code-surface:#17231d;--code-text:#eef7f2;--feedback-correct:#247650;--feedback-incorrect:#9b4438;--learner-page-padding:clamp(26px,5vw,52px);--learner-page-min-height:clamp(480px,64svh,680px)}
.lesson-content-flow{overflow:visible;border:0;background:transparent;box-shadow:none}.lesson-learner-page{min-width:0;padding:var(--learner-page-padding);border:1px solid var(--border);border-radius:26px;background:var(--surface);box-shadow:var(--flow-shadow)}.theme-corporate .lesson-learner-page{border-radius:12px}.theme-business .lesson-learner-page{border-radius:8px}.theme-contrast .lesson-learner-page{border-width:2px;border-radius:0}.lesson-content-flow:is([data-deck-mode="chunked"],[data-deck-mode="single"]) .lesson-learner-page{min-height:var(--learner-page-min-height)}.lesson-content-flow:not(.is-paged) .lesson-learner-page+.lesson-learner-page{margin-top:clamp(26px,5vw,48px);padding-top:var(--learner-page-padding);border-top:1px solid var(--border)}.lesson-content-flow>.section-pager{margin-top:22px;border:1px solid var(--border);border-radius:14px;background:var(--surface);padding:14px 18px;box-shadow:var(--flow-shadow)}.lesson-content-flow.layout-spotlight .lesson-block{min-height:0}
.block-copy{min-width:0}.block-context-label{display:block;margin:0 0 10px;color:var(--accent);font-size:.68rem;font-weight:900;letter-spacing:.13em;line-height:1.3;text-transform:uppercase}.lesson-content-flow .lesson-block.callout{--callout-accent:var(--idea-accent);display:grid;grid-template-columns:40px minmax(0,1fr);gap:18px;border-left:4px solid var(--callout-accent);background:color-mix(in srgb,var(--callout-accent) 8%,var(--surface));box-shadow:none}.lesson-content-flow .lesson-block.callout[data-block-tone="note"]{--callout-accent:var(--note-accent)}.lesson-content-flow .lesson-block.callout[data-block-tone="warning"]{--callout-accent:var(--warning-accent)}.lesson-content-flow .lesson-block.callout .callout-mark{width:36px;height:36px;margin:0;border-radius:50%;background:var(--callout-accent);font-size:.82rem}.lesson-content-flow .lesson-block.callout .block-context-label{color:var(--callout-accent)}.lesson-content-flow .lesson-block.callout .block-interaction-row{grid-column:1/-1}
.lesson-content-flow .lesson-block.question{border:1px solid color-mix(in srgb,var(--accent) 22%,var(--border));background:var(--question);box-shadow:0 12px 34px color-mix(in srgb,var(--text) 8%,transparent)}.lesson-content-flow .lesson-block.question .question-form{margin-top:24px;padding-top:20px;border-top:1px solid var(--border)}.lesson-content-flow .lesson-block.question :is(.question-input-row input,.question-input-row button,.choice-fieldset>button){min-height:44px}.question-form.is-correct .question-result{color:var(--feedback-correct)}.question-form.is-incorrect .question-result{color:var(--feedback-incorrect)}
.lesson-content-flow .lesson-block.code{background:var(--code-surface);color:var(--code-text)}.lesson-content-flow .lesson-block.code :is(.block-heading,.block-body){color:inherit}.lesson-content-flow .lesson-block.code .block-context-label{color:color-mix(in srgb,var(--code-text) 70%,var(--code-surface))}.lesson-content-flow .lesson-block.code[data-block-variant="formula"]{background:var(--surface);color:var(--text)}.lesson-content-flow .lesson-block.code[data-block-variant="formula"] .block-context-label{color:var(--accent)}.formula-display{margin:22px 0 0;overflow-x:auto;border:1px solid color-mix(in srgb,var(--accent) 22%,var(--border));border-radius:11px;background:color-mix(in srgb,var(--accent) 6%,var(--surface));color:var(--text)}.formula-display figcaption{padding:10px 14px;border-bottom:1px solid var(--border);color:var(--accent);font-size:.68rem;font-weight:900;letter-spacing:.12em;text-transform:uppercase}.formula-display>div{min-width:max-content;padding:clamp(20px,4vw,30px);font-family:"STIX Two Math",Cambria,Georgia,serif;font-size:clamp(1.5rem,4vw,2.25rem);line-height:1.35}.formula-display>div:focus-visible{outline:3px solid var(--focus);outline-offset:-4px}
.lesson-content-flow .lesson-block:is(.image,.video,.iframe){overflow:hidden;padding:0;border:1px solid var(--border);border-radius:16px;background:var(--surface);box-shadow:var(--flow-shadow)}.lesson-content-flow .lesson-block:is(.image,.video,.iframe) .block-copy{padding:clamp(24px,4vw,36px) clamp(24px,4vw,36px) 20px}.lesson-content-flow .lesson-block:is(.image,.video,.iframe) .authored-media,.lesson-content-flow .lesson-block:is(.image,.video,.iframe) .authored-embed{margin:0}.lesson-content-flow .lesson-block:is(.image,.video) .authored-media{border:0;border-top:1px solid var(--border);border-radius:0}.lesson-content-flow .lesson-block.iframe .authored-embed iframe{min-height:clamp(340px,58vw,560px);border:0;border-top:1px solid var(--border);border-radius:0}.media-stage,.media-placeholder{position:relative;width:100%;min-height:0;overflow:hidden;background:color-mix(in srgb,var(--accent) 5%,var(--canvas))}:is(.media-stage,.media-placeholder)[data-media-ratio="16-9"]{aspect-ratio:16/9}:is(.media-stage,.media-placeholder)[data-media-ratio="4-3"]{aspect-ratio:4/3}:is(.media-stage,.media-placeholder)[data-media-ratio="3-2"]{aspect-ratio:3/2}:is(.media-stage,.media-placeholder)[data-media-ratio="1-1"]{aspect-ratio:1/1}:is(.media-stage,.media-placeholder)[data-media-ratio="9-16"]{width:min(100%,430px);aspect-ratio:9/16;margin-inline:auto}.media-ratio-spacer{display:block;width:100%;height:auto;visibility:hidden}.media-stage> :is(img,video){position:absolute;inset:0;width:100%;height:100%;max-height:none;object-fit:contain}.lesson-content-flow .media-placeholder{display:block;margin:0;border:0;border-top:1px solid var(--border);border-radius:0;padding:0}.media-placeholder-copy{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:5px;padding:24px;text-align:center}.lesson-content-flow .authored-media figcaption,.lesson-content-flow .media-transcript{border-top:1px solid var(--border)}
.lesson-content-flow .lesson-block:is(.image,.video,.iframe)>.block-interaction-row{margin-top:0;padding:16px clamp(24px,4vw,36px)}.block-interaction-control{min-height:44px;padding:10px 14px}.lesson-practice-section .lesson-learner-page{background:color-mix(in srgb,var(--question) 80%,var(--surface))}.lesson-recap-section .lesson-learner-page{background:color-mix(in srgb,var(--accent) 3%,var(--surface))}
.theme-business .lesson-learner-page{border-top:3px solid var(--accent);border-radius:4px}.theme-business .lesson-content-flow>.section-pager{border-radius:4px}.theme-business .lesson-content-flow .lesson-block:is(.callout,.question,.code){border-radius:4px}.theme-business .lesson-content-flow .lesson-block.callout{border:1px solid #d7ceba;border-left:4px solid var(--callout-accent);background:color-mix(in srgb,var(--callout-accent) 6%,var(--callout));box-shadow:inset 0 1px 0 #ffffffb8}.theme-business .lesson-content-flow .lesson-block.callout .callout-mark{border-radius:3px}.theme-business .lesson-content-flow .lesson-block.question{border-color:#aabdbd;background:var(--question);box-shadow:inset 0 3px 0 var(--focus)}.theme-business .formula-display{border-radius:4px;background:var(--callout)}.theme-business .lesson-content-flow .lesson-block:is(.image,.video,.iframe){border-color:#aebec1;border-radius:4px;box-shadow:0 2px 8px #0d1f2a12}.theme-business :is(.lesson-action,.question-form input,.question-form button,.choice-option,.section-pager button,.block-interaction-control){border-radius:4px}.lesson-content-flow .lesson-block.is-focused,.theme-business .lesson-content-flow .lesson-block.is-focused{z-index:2;border-color:var(--focus);background:var(--surface);box-shadow:inset 0 0 0 3px var(--focus)}
@media(max-width:720px){:root{--learner-page-padding:22px}.lesson-content-flow:is([data-deck-mode="chunked"],[data-deck-mode="single"]) .lesson-learner-page{min-height:0}.lesson-content-flow .lesson-block.callout{grid-template-columns:34px minmax(0,1fr);padding:22px 18px}.lesson-content-flow .lesson-block.callout .callout-mark{width:32px;height:32px}.lesson-content-flow .lesson-block:is(.image,.video,.iframe) .block-copy{padding:24px 20px 18px}}
@media print{.lesson-content-flow:is([data-deck-mode="chunked"],[data-deck-mode="single"]) .lesson-learner-page{min-height:0}.lesson-learner-page{break-inside:auto;box-shadow:none}}
`;

const WIDGET_STYLE = String.raw`
.learner-widget-layer{position:relative;z-index:45}.widget-chip-tray{position:fixed;z-index:45;right:18px;bottom:18px;display:flex;align-items:center;gap:6px;max-width:calc(100vw - 36px);overflow-x:auto;padding:5px;border:1px solid var(--border);border-radius:999px;background:color-mix(in srgb,var(--surface) 94%,transparent);box-shadow:0 10px 32px #13291f24;backdrop-filter:blur(12px)}.widget-chip-label{margin-left:7px;color:var(--muted);font-size:.65rem;font-weight:850;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}.widget-chip{height:38px;display:flex;flex:none;align-items:center;gap:7px;border:0;border-radius:999px;background:color-mix(in srgb,var(--accent) 9%,var(--surface));padding:0 11px 0 5px;color:var(--accent);font-size:.78rem;font-weight:850;cursor:pointer}.widget-chip:hover,.widget-chip.active{background:var(--accent);color:var(--on-accent)}.widget-chip b{width:28px;height:28px;display:grid;place-items:center;border-radius:50%;background:var(--surface);color:var(--accent);font-size:.62rem}.widget-chip i{font-style:normal;font-size:.72rem}.widget-chip:focus-visible{outline:3px solid var(--focus);outline-offset:3px}
.floating-widget{container-type:inline-size;position:fixed;z-index:90;left:16px;top:72px;width:min(320px,calc(100vw - 32px));height:min(540px,calc(100vh - 32px));min-width:min(280px,calc(100vw - 32px));min-height:min(420px,calc(100vh - 32px));max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;resize:both;border:1px solid #28473a;border-radius:13px;background:#0d0f0d;color:#fff;box-shadow:0 25px 80px #07130d70}.floating-widget[hidden]{display:none}.floating-widget.dragging{will-change:transform;transition:none}.floating-widget.dragging .floating-widget-head{cursor:grabbing}.floating-widget.dragging iframe{pointer-events:none}.floating-widget.minimized{width:min(360px,calc(100vw - 32px))!important;height:51px!important;min-width:0;min-height:51px;max-height:51px;resize:none}.floating-widget.maximized{inset:8px!important;width:calc(100vw - 16px)!important;height:calc(100vh - 16px)!important;min-width:0;min-height:0;max-width:none;max-height:none;resize:none}.floating-widget-head{height:51px;min-width:0;display:flex;flex:none;align-items:center;gap:8px;padding:0 9px;border-bottom:1px solid #314139;background:#18201c;color:#fff;cursor:move;touch-action:none;user-select:none}.floating-widget-head:focus-visible{outline:2px solid #beffdc;outline-offset:-3px}.widget-drag-handle{color:#84968d;font-size:14px}.widget-title-mark{width:29px;height:29px;display:grid;flex:none;place-items:center;border-radius:7px;background:#beffdc;color:#194a34;font-size:.62rem;font-weight:900}.widget-title-copy{min-width:62px;display:flex;flex:1;flex-direction:column;gap:2px}.widget-title-copy strong{overflow:hidden;text-overflow:ellipsis;color:#fff;font-size:.72rem;white-space:nowrap}.widget-title-copy small{overflow:hidden;text-overflow:ellipsis;color:#9baba2;font-size:.55rem;white-space:nowrap}.floating-widget-head>a,.floating-widget-head>button{width:28px;height:28px;display:grid;flex:none;place-items:center;border:0;border-radius:6px;background:#252f2a;color:#dce7e1;padding:0;text-decoration:none;font-size:.82rem;cursor:pointer}.floating-widget-head>a:hover,.floating-widget-head>button:hover{background:#33433b;color:#beffdc}.floating-widget-head>a:focus-visible,.floating-widget-head>button:focus-visible,.widget-zoom-controls button:focus-visible{outline:2px solid #beffdc;outline-offset:2px}.widget-zoom-controls{min-width:0;display:flex;flex:none;flex-direction:row;gap:2px;padding:2px;border:1px solid #34443c;border-radius:7px;background:#101713}.widget-zoom-controls button{min-width:37px;height:24px;display:inline-flex;align-items:center;justify-content:center;gap:3px;border:0;border-radius:5px;background:transparent;color:#aebdb5;padding:0 6px;font-size:.52rem;font-weight:850;cursor:pointer}.widget-zoom-controls button small{color:inherit;font-size:.48rem;font-weight:700}.widget-zoom-controls button[aria-pressed="true"]{background:#beffdc;color:#194a34}.floating-widget:not(.maximized) .widget-external-link{display:none}
.floating-widget-body{min-width:0;min-height:0;display:flex;flex:1;position:relative;overflow:hidden;background:#0d0f0d}.floating-widget.minimized .floating-widget-body{display:none}.widget-viewport{width:100%;height:100%;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-color:#506159 #121814;scrollbar-width:thin}.widget-stage-centre{min-width:100%;min-height:100%;display:grid;place-items:center;background:#0d0f0d}.widget-scale-stage{position:relative;flex:none;overflow:hidden;background:#0d0f0d}.floating-widget iframe{position:absolute;inset:0 auto auto 0;display:block;max-width:none;max-height:none;border:0;background:#0d0f0d;transform-origin:top left}.widget-loading{position:absolute;inset:0;z-index:3;display:grid;place-items:center;align-content:center;gap:10px;background:#0d0f0d;color:#dfe8e3}.widget-loading.loaded{display:none}.widget-loading span{width:24px;height:24px;border:2px solid #405249;border-top-color:#beffdc;border-radius:50%;animation:widget-spin .8s linear infinite}.widget-loading strong{font-size:.72rem}@keyframes widget-spin{to{transform:rotate(360deg)}}
@container(max-width:350px){.widget-title-copy{min-width:0}.widget-title-copy small,.widget-drag-handle{display:none}.floating-widget-head{gap:4px;padding-inline:6px}.widget-zoom-controls button{min-width:34px;padding-inline:4px}}
@media(max-width:640px){.widget-chip-tray{right:8px;bottom:8px}.widget-chip-label{display:none}.floating-widget{inset:8px!important;width:calc(100vw - 16px)!important;height:calc(100vh - 16px)!important;min-width:0;min-height:0;max-width:none;max-height:none;resize:none}.floating-widget.minimized{inset:auto 8px 56px auto!important;width:min(360px,calc(100vw - 16px))!important;height:51px!important}.widget-title-copy small,.widget-drag-handle,[data-widget-maximize]{display:none}}
@media(prefers-reduced-motion:reduce){.widget-loading span{animation:none}}
@media print{.learner-widget-layer{display:none!important}}`;

const HTML_SCRIPT = String.raw`
(function(){
  "use strict";
  document.documentElement.classList.add("js");
  var root=document.querySelector("[data-lesson-root]");
  var progress=document.getElementById("reading-progress-bar");
  var focusStatus=document.getElementById("focus-status");
  if(!root){return;}

  var lessonSections=Array.from(root.querySelectorAll("[data-lesson-section]"));
  var sectionNavigation=document.querySelector("[data-section-navigation]");
  var sectionNavigationToggle=document.querySelector("[data-section-nav-toggle]");
  var sectionLinks=Array.from(document.querySelectorAll("[data-section-nav-link]"));
  var sectionProgress=document.querySelector("[data-section-progress]");
  var sectionPosition=document.querySelector("[data-section-position]");
  var navigationMedia=window.matchMedia("(max-width:1403px)");
  function setSectionNavigationExpanded(expanded){
    if(!sectionNavigation||!sectionNavigationToggle){return;}
    sectionNavigation.hidden=!expanded;
    sectionNavigationToggle.setAttribute("aria-expanded",expanded?"true":"false");
  }
  if(sectionNavigation&&sectionNavigationToggle){
    setSectionNavigationExpanded(!navigationMedia.matches);
    sectionNavigationToggle.addEventListener("click",function(){setSectionNavigationExpanded(sectionNavigation.hidden);});
    navigationMedia.addEventListener("change",function(event){setSectionNavigationExpanded(!event.matches);});
    sectionLinks.forEach(function(link){link.addEventListener("click",function(){if(navigationMedia.matches){setSectionNavigationExpanded(false);}});});
  }

  function updateProgress(){
    if(!lessonSections.length){return;}
    var marker=window.scrollY+window.innerHeight*.36;
    var activeSection=0;
    lessonSections.forEach(function(section,index){if(section.offsetTop<=marker){activeSection=index;}});
    var section=lessonSections[activeSection];
    var deck=section&&section.querySelector("[data-section-deck]");
    var pages=deck?Array.from(deck.querySelectorAll(":scope > [data-deck-pages] > [data-deck-page]")):[];
    var activePage=pages.findIndex(function(page){return page.hasAttribute("data-active");});
    if(activePage<0){activePage=0;}
    var pageCount=Math.max(1,pages.length);
    var value=activeSection+(activePage+1)/pageCount;
    if(progress){progress.max=lessonSections.length;progress.value=value;}
    if(sectionProgress){sectionProgress.max=lessonSections.length;sectionProgress.value=value;}
    if(sectionPosition){sectionPosition.textContent="Section "+(activeSection+1)+" of "+lessonSections.length+(pageCount>1?" · Page "+(activePage+1)+" of "+pageCount:"");}
    sectionLinks.forEach(function(link,index){
      if(index===activeSection){link.setAttribute("aria-current","location");}else{link.removeAttribute("aria-current");}
      var pageStatus=link.querySelector("[data-section-nav-page]");
      if(pageStatus){pageStatus.textContent=index===activeSection&&pageCount>1?"Page "+(activePage+1)+" of "+pageCount:"";}
    });
  }
  var progressFrame=0;
  function requestProgressUpdate(){if(progressFrame){return;}progressFrame=requestAnimationFrame(function(){progressFrame=0;updateProgress();});}
  window.addEventListener("scroll",requestProgressUpdate,{passive:true});
  window.addEventListener("resize",updateProgress);
  updateProgress();

  function showContainingDeckPage(target){
    var page=target.closest("[data-deck-page]");
    var deck=page&&page.closest("[data-section-deck]");
    if(page&&deck&&typeof deck.__showLessonPage==="function"){
      deck.__showLessonPage(Number(page.getAttribute("data-page-index"))||0,false);
    }
  }

  root.querySelectorAll("[data-section-deck]").forEach(function(deck){
    var mode=deck.getAttribute("data-deck-mode");
    var pages=Array.from(deck.querySelectorAll(":scope > [data-deck-pages] > [data-deck-page]"));
    var controls=deck.querySelector(":scope > [data-deck-controls]");
    if(mode==="scroll"||pages.length<2){if(controls){controls.hidden=true;}return;}
    var previous=controls&&controls.querySelector("[data-deck-previous]");
    var next=controls&&controls.querySelector("[data-deck-next]");
    var status=controls&&controls.querySelector("[data-deck-status]");
    var active=0;
    deck.classList.add("is-paged");
    function showPage(requested,announce){
      var nextPage=Math.max(0,Math.min(pages.length-1,requested));
      if(nextPage!==active&&focused){clearFocus();}
      active=nextPage;
      pages.forEach(function(page,index){
        var visible=index===active;
        page.hidden=!visible;
        page.toggleAttribute("data-active",visible);
      });
      if(previous){previous.disabled=active===0;}
      if(next){next.disabled=active===pages.length-1;}
      if(status){status.textContent="Page "+(active+1)+" of "+pages.length;if(announce){status.setAttribute("aria-live","assertive");setTimeout(function(){status.setAttribute("aria-live","polite");},80);}}
      requestAnimationFrame(updateProgress);
    }
    deck.__showLessonPage=showPage;
    if(controls){controls.hidden=false;}
    if(previous){previous.addEventListener("click",function(){showPage(active-1,true);});}
    if(next){next.addEventListener("click",function(){showPage(active+1,true);});}
    showPage(0,false);
  });

  var focused=null;
  function blockLabel(block){
    var heading=block&&block.querySelector(".block-heading");
    return heading&&heading.textContent.trim()||"this block";
  }
  function syncFocusControls(){
    root.querySelectorAll('[data-lesson-action="focus"]').forEach(function(control){
      var targetId=control.getAttribute("data-action-target");
      var target=targetId?document.getElementById(targetId):control.closest("[data-lesson-block]");
      var active=Boolean(focused&&target===focused);
      control.setAttribute("aria-pressed",active?"true":"false");
      if(control.hasAttribute("data-focus-control")){
        var label=control.getAttribute("data-action-label")||blockLabel(target);
        control.textContent=(active?"Exit focus: ":"Focus reading: ")+label;
      }
    });
  }
  function clearFocus(){
    var previous=focused;
    focused=null;
    root.querySelectorAll("[data-lesson-block]").forEach(function(block){
      block.classList.remove("is-muted","is-focused");
      block.removeAttribute("inert");
      if(!block.hidden){block.removeAttribute("aria-hidden");}
    });
    syncFocusControls();
    if(focusStatus&&previous){focusStatus.textContent="Reading focus closed.";}
  }
  function setFocus(target,control){
    if(!target||!target.matches("[data-lesson-block]")){return;}
    if(focused===target){clearFocus();control.focus();return;}
    var controlBlock=control.closest("[data-lesson-block]");
    var pageChanged=control.closest("[data-deck-page]")!==target.closest("[data-deck-page]");
    showContainingDeckPage(target);
    focused=target;
    root.querySelectorAll("[data-lesson-block]").forEach(function(candidate){
      var muted=candidate!==target;
      candidate.classList.toggle("is-muted",muted);
      candidate.classList.toggle("is-focused",!muted);
      if(muted){candidate.setAttribute("inert","");candidate.setAttribute("aria-hidden","true");}
      else{candidate.removeAttribute("inert");candidate.removeAttribute("aria-hidden");}
    });
    syncFocusControls();
    if(focusStatus){focusStatus.textContent="Reading focus opened for "+blockLabel(target)+".";}
    target.scrollIntoView({behavior:"smooth",block:"center"});
    if(!pageChanged&&controlBlock===target){control.focus({preventScroll:true});}
    else{target.setAttribute("tabindex","-1");target.focus({preventScroll:true});}
  }

  var modal=document.querySelector("[data-lesson-modal]");
  var modalTitle=modal&&modal.querySelector("[data-modal-title]");
  var modalContent=modal&&modal.querySelector("[data-modal-content]");
  var modalOpener=null;
  function closeModal(){
    if(!modal){return;}
    if(typeof modal.close==="function"&&modal.open){modal.close();}
    else{modal.removeAttribute("open");if(modalOpener){modalOpener.focus();}}
  }
  function openModal(target,control){
    if(!modal||!modalContent||!target){return;}
    var clone=target.cloneNode(true);
    clone.removeAttribute("id");
    clone.removeAttribute("inert");
    clone.removeAttribute("aria-hidden");
    clone.hidden=false;
    clone.classList.remove("is-muted","is-focused","is-highlighted-note");
    clone.querySelectorAll("[id]").forEach(function(node){node.removeAttribute("id");});
    clone.querySelectorAll("input,select,textarea,button").forEach(function(node){node.disabled=true;});
    modalContent.replaceChildren(clone);
    if(modalTitle){modalTitle.textContent=blockLabel(target);}
    modalOpener=control;
    if(typeof modal.showModal==="function"){modal.showModal();}
    else{modal.setAttribute("open","");}
  }
  if(modal){
    var closeControl=modal.querySelector("[data-modal-close]");
    if(closeControl){closeControl.addEventListener("click",closeModal);}
    modal.addEventListener("click",function(event){if(event.target===modal){closeModal();}});
    modal.addEventListener("close",function(){if(modalOpener){modalOpener.focus();}modalOpener=null;});
  }

  var actionControls=Array.from(root.querySelectorAll("[data-lesson-action]"));
  actionControls.forEach(function(control){
    var action=control.getAttribute("data-lesson-action");
    if(action==="open-link"){return;}
    control.addEventListener("click",function(){
      var targetId=control.getAttribute("data-action-target");
      var target=targetId?document.getElementById(targetId):control.closest("[data-lesson-block]");
      if(action==="focus"){setFocus(target,control);return;}
      if(action==="toggle-note"&&target){
        if(focused){clearFocus();}
        var moved=control.closest("[data-deck-page]")!==target.closest("[data-deck-page]");
        showContainingDeckPage(target);
        var highlighted=!target.classList.contains("is-highlighted-note");
        target.classList.toggle("is-highlighted-note",highlighted);
        actionControls.forEach(function(candidate){if(candidate.getAttribute("data-lesson-action")==="toggle-note"&&candidate.getAttribute("data-action-target")===target.id){candidate.setAttribute("aria-pressed",highlighted?"true":"false");}});
        if(focusStatus){focusStatus.textContent=highlighted?"Note highlighted: "+blockLabel(target)+".":"Note highlight cleared: "+blockLabel(target)+".";}
        target.scrollIntoView({behavior:"smooth",block:"nearest"});
        if(moved){target.setAttribute("tabindex","-1");target.focus({preventScroll:true});}
        return;
      }
      if(action==="open-modal"&&target){openModal(target,control);}
    });
  });
  document.addEventListener("keydown",function(event){
    if(event.key!=="Escape"){return;}
    if(modal&&modal.hasAttribute("open")){if(typeof modal.close!=="function"){event.preventDefault();closeModal();}return;}
    if(navigationMedia.matches&&sectionNavigation&&!sectionNavigation.hidden&&!document.querySelector("[data-widget-window]:not([hidden])")){event.preventDefault();setSectionNavigationExpanded(false);if(sectionNavigationToggle){sectionNavigationToggle.focus();}return;}
    if(focused&&!document.querySelector("[data-widget-window]:not([hidden])")){var active=document.activeElement;clearFocus();if(active&&typeof active.focus==="function"){active.focus();}}
  });

  function numericValue(raw){
    var value=raw.trim().replace(/\u2212/g,"-");
    if(!value){return null;}
    if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)){var decimal=Number(value);return Number.isFinite(decimal)?decimal:NaN;}
    var fraction=value.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\/\s*((?:\d+(?:\.\d*)?|\.\d+))$/);
    if(!fraction){return NaN;}
    var numerator=Number(fraction[1]);var denominator=Number(fraction[2]);
    return denominator!==0&&Number.isFinite(numerator/denominator)?numerator/denominator:NaN;
  }
  var algebraLimits={characters:512,tokens:512,depth:24,exponent:20,degree:20,terms:512,digits:256};
  var algebraZero=BigInt(0);var algebraOne=BigInt(1);
  function algebraFail(){throw new Error("Unsupported algebraic expression");}
  function algebraAbs(value){return value<algebraZero?-value:value;}
  function algebraDigits(value){return algebraAbs(value).toString().length;}
  function algebraGcd(left,right){var a=algebraAbs(left);var b=algebraAbs(right);while(b!==algebraZero){var remainder=a%b;a=b;b=remainder;}return a;}
  function algebraRational(numerator,denominator){
    var divisor=denominator===undefined?algebraOne:denominator;
    if(divisor===algebraZero){return algebraFail();}
    if(numerator===algebraZero){return {numerator:algebraZero,denominator:algebraOne};}
    var sign=divisor<algebraZero?-algebraOne:algebraOne;var common=algebraGcd(numerator,divisor);
    var result={numerator:numerator/common*sign,denominator:divisor/common*sign};
    if(algebraDigits(result.numerator)>algebraLimits.digits||algebraDigits(result.denominator)>algebraLimits.digits){return algebraFail();}
    return result;
  }
  function algebraAddRational(left,right){return algebraRational(left.numerator*right.denominator+right.numerator*left.denominator,left.denominator*right.denominator);}
  function algebraMultiplyRational(left,right){return algebraRational(left.numerator*right.numerator,left.denominator*right.denominator);}
  function algebraDivideRational(left,right){return algebraRational(left.numerator*right.denominator,left.denominator*right.numerator);}
  function algebraNegateRational(value){return {numerator:-value.numerator,denominator:value.denominator};}
  function algebraMonomialPowers(key){var powers=new Map();if(!key){return powers;}key.split(";").forEach(function(part){var pieces=part.split(":");powers.set(pieces[0],Number(pieces[1]));});return powers;}
  function algebraMonomialKey(powers){return Array.from(powers).filter(function(entry){return entry[1]>0;}).sort(function(left,right){return left[0].localeCompare(right[0]);}).map(function(entry){return entry[0]+":"+entry[1];}).join(";");}
  function algebraMonomialDegree(key){var total=0;algebraMonomialPowers(key).forEach(function(exponent){total+=exponent;});return total;}
  function algebraMultiplyMonomials(left,right){
    var powers=algebraMonomialPowers(left);algebraMonomialPowers(right).forEach(function(exponent,variable){powers.set(variable,(powers.get(variable)||0)+exponent);});
    var degree=0;powers.forEach(function(exponent){degree+=exponent;});if(degree>algebraLimits.degree){return algebraFail();}return algebraMonomialKey(powers);
  }
  function algebraSetTerm(polynomial,monomial,coefficient){if(coefficient.numerator===algebraZero){polynomial.delete(monomial);}else{polynomial.set(monomial,coefficient);}if(polynomial.size>algebraLimits.terms){return algebraFail();}}
  function algebraConstant(value){var polynomial=new Map();algebraSetTerm(polynomial,"",value);return polynomial;}
  function algebraVariable(variable){return new Map([[variable+":1",algebraRational(algebraOne)]]);}
  function algebraAdd(left,right){var result=new Map(left);right.forEach(function(coefficient,monomial){algebraSetTerm(result,monomial,algebraAddRational(result.get(monomial)||algebraRational(algebraZero),coefficient));});return result;}
  function algebraNegate(polynomial){return new Map(Array.from(polynomial).map(function(entry){return [entry[0],algebraNegateRational(entry[1])];}));}
  function algebraMultiply(left,right){
    var result=new Map();left.forEach(function(leftCoefficient,leftMonomial){right.forEach(function(rightCoefficient,rightMonomial){
      var monomial=algebraMultiplyMonomials(leftMonomial,rightMonomial);var coefficient=algebraMultiplyRational(leftCoefficient,rightCoefficient);
      algebraSetTerm(result,monomial,algebraAddRational(result.get(monomial)||algebraRational(algebraZero),coefficient));
    });});return result;
  }
  function algebraConstantValue(polynomial){if(polynomial.size===0){return algebraRational(algebraZero);}if(polynomial.size!==1){return null;}return polynomial.get("")||null;}
  function algebraDivide(polynomial,divisor){if(divisor.numerator===algebraZero){return algebraFail();}return new Map(Array.from(polynomial).map(function(entry){return [entry[0],algebraDivideRational(entry[1],divisor)];}));}
  function algebraPower(polynomial,exponent){var result=algebraConstant(algebraRational(algebraOne));var factor=polynomial;var remaining=exponent;while(remaining>0){if(remaining%2===1){result=algebraMultiply(result,factor);}remaining=Math.floor(remaining/2);if(remaining>0){factor=algebraMultiply(factor,factor);}}return result;}
  function algebraDecimal(raw){var pieces=raw.split(".");var whole=pieces[0]||"";var fraction=pieces[1]||"";var digits=(whole||"0")+fraction;var denominator=fraction.length===0?algebraOne:BigInt("1"+"0".repeat(fraction.length));return algebraRational(BigInt(digits),denominator);}
  function algebraTokens(raw){
    var normalized=raw.replace(/[\u2212\u2013\u2014]/g,"-").replace(/[\u00d7\u00b7\u2219]/g,"*").replace(/\u00f7/g,"/").toLowerCase();
    if(!normalized.trim()||normalized.length>algebraLimits.characters){return algebraFail();}
    var tokens=[];var index=0;function push(token){tokens.push(token);if(tokens.length>algebraLimits.tokens){return algebraFail();}}
    while(index<normalized.length){
      var character=normalized[index];if(/\s/.test(character)){index+=1;continue;}
      if(/[\d.]/.test(character)){
        var start=index;var points=0;var digits=0;while(index<normalized.length&&/[\d.]/.test(normalized[index])){if(normalized[index]==="."){points+=1;}else{digits+=1;}index+=1;}
        if(points>1||digits===0){return algebraFail();}push({kind:"number",value:normalized.slice(start,index)});continue;
      }
      if(/[a-z]/.test(character)){push({kind:"variable",value:character});index+=1;continue;}
      if(["+","-","*","/","^","(",")"].indexOf(character)!==-1){push({kind:character});index+=1;continue;}
      return algebraFail();
    }
    tokens.push({kind:"end"});return tokens;
  }
  function AlgebraParser(tokens){this.tokens=tokens;this.position=0;this.nesting=0;}
  AlgebraParser.prototype.peek=function(){return this.tokens[this.position]||{kind:"end"};};
  AlgebraParser.prototype.take=function(kind){if(this.peek().kind!==kind){return algebraFail();}var token=this.peek();this.position+=1;return token;};
  AlgebraParser.prototype.parse=function(){var polynomial=this.sum();if(this.peek().kind!=="end"){return algebraFail();}return polynomial;};
  AlgebraParser.prototype.sum=function(){var result=this.product();while(this.peek().kind==="+"||this.peek().kind==="-"){var operation=this.peek().kind;this.position+=1;var right=this.product();result=algebraAdd(result,operation==="+"?right:algebraNegate(right));}return result;};
  AlgebraParser.prototype.product=function(){
    var result=this.unary();while(true){
      if(this.peek().kind==="*"){this.position+=1;result=algebraMultiply(result,this.unary());continue;}
      if(this.peek().kind==="/"){this.position+=1;var divisor=algebraConstantValue(this.unary());if(divisor===null){return algebraFail();}result=algebraDivide(result,divisor);continue;}
      if(this.peek().kind==="variable"||this.peek().kind==="("){result=algebraMultiply(result,this.unary());continue;}break;
    }return result;
  };
  AlgebraParser.prototype.unary=function(){if(this.peek().kind==="+"){this.position+=1;return this.unary();}if(this.peek().kind==="-"){this.position+=1;return algebraNegate(this.unary());}return this.power();};
  AlgebraParser.prototype.power=function(){var base=this.primary();if(this.peek().kind!=="^"){return base;}this.position+=1;var exponent=this.take("number").value||"";if(!/^\d+$/.test(exponent)){return algebraFail();}var value=Number(exponent);if(!Number.isSafeInteger(value)||value>algebraLimits.exponent){return algebraFail();}return algebraPower(base,value);};
  AlgebraParser.prototype.primary=function(){
    var token=this.peek();if(token.kind==="number"){this.position+=1;return algebraConstant(algebraDecimal(token.value||""));}if(token.kind==="variable"){this.position+=1;return algebraVariable(token.value||"");}
    if(token.kind==="("){this.position+=1;this.nesting+=1;if(this.nesting>algebraLimits.depth){return algebraFail();}var result=this.sum();this.take(")");this.nesting-=1;return result;}return algebraFail();
  };
  function algebraCompareMonomials(left,right){var difference=algebraMonomialDegree(right)-algebraMonomialDegree(left);if(difference!==0){return difference;}var leftPowers=algebraMonomialPowers(left);var rightPowers=algebraMonomialPowers(right);for(var code=97;code<=122;code+=1){var variable=String.fromCharCode(code);var exponentDifference=(rightPowers.get(variable)||0)-(leftPowers.get(variable)||0);if(exponentDifference!==0){return exponentDifference;}}return 0;}
  function algebraFormatMonomial(key){return Array.from(algebraMonomialPowers(key)).map(function(entry){return entry[1]===1?entry[0]:entry[0]+"^"+entry[1];}).join("*");}
  function algebraFormatRational(value){var numerator=algebraAbs(value.numerator).toString();return value.denominator===algebraOne?numerator:numerator+"/"+value.denominator.toString();}
  function algebraCanonical(polynomial){
    if(polynomial.size===0){return "0";}return Array.from(polynomial).sort(function(left,right){return algebraCompareMonomials(left[0],right[0]);}).map(function(entry,index){
      var monomial=entry[0];var coefficient=entry[1];var negative=coefficient.numerator<algebraZero;var rational=algebraFormatRational(coefficient);var variables=algebraFormatMonomial(monomial);
      var magnitude=variables?(algebraAbs(coefficient.numerator)===coefficient.denominator?variables:rational+"*"+variables):rational;
      if(index===0){return negative?"-"+magnitude:magnitude;}return (negative?"-":"+")+magnitude;
    }).join("");
  }
  function parseAlgebraicExpression(raw){if(typeof raw!=="string"){return null;}try{return algebraCanonical(new AlgebraParser(algebraTokens(raw)).parse());}catch(error){return null;}}
  function feedback(form,selector){var node=form.querySelector(selector);return node?node.textContent.trim():"";}
  function clearResult(form){
    form.classList.remove("is-correct","is-incorrect");
    form.querySelectorAll("input").forEach(function(input){input.removeAttribute("aria-invalid");});
    var output=form.querySelector("[data-question-result]");if(output){output.textContent="";}
  }
  function showResult(form,correct,message){
    form.classList.toggle("is-correct",correct);
    form.classList.toggle("is-incorrect",!correct);
    form.querySelectorAll("input").forEach(function(input){input.setAttribute("aria-invalid",correct?"false":"true");});
    var output=form.querySelector("[data-question-result]");if(output){output.textContent=message;}
  }
  root.querySelectorAll("form[data-question-type]").forEach(function(form){
    form.addEventListener("input",function(){clearResult(form);});
    form.addEventListener("submit",function(event){
      event.preventDefault();
      var type=form.getAttribute("data-question-type");
      if(type==="numeric"){
        var input=form.querySelector("input[name=response]");
        var parsed=numericValue(input?input.value:"");
        if(parsed===null){showResult(form,false,"Enter an answer before checking.");return;}
        if(Number.isNaN(parsed)){showResult(form,false,"Use a number or simple fraction, such as -2, 0.5, 1/2, or 3e2.");return;}
        var answer=Number(form.getAttribute("data-answer"));
        var tolerance=Number(form.getAttribute("data-tolerance"));
        var alternatives=[];try{alternatives=JSON.parse(form.getAttribute("data-alternatives")||"[]");}catch(error){alternatives=[];}
        var accepted=[answer].concat(alternatives).some(function(candidate){var guard=Number.EPSILON*Math.max(1,Math.abs(parsed),Math.abs(candidate))*4;return Math.abs(parsed-candidate)<=tolerance+guard;});
        showResult(form,accepted,feedback(form,accepted?"[data-feedback-correct]":"[data-feedback-incorrect]"));
        return;
      }
      if(type==="algebraic-expression"){
        var expressionInput=form.querySelector("input[name=response]");
        var rawExpression=expressionInput?expressionInput.value:"";
        if(!rawExpression.trim()){showResult(form,false,"Enter an expression before checking.");return;}
        var parsedExpression=parseAlgebraicExpression(rawExpression);
        if(parsedExpression===null){showResult(form,false,"Use numbers, single-letter variables, parentheses, +, -, multiplication, division by constants, and whole-number powers.");return;}
        var equivalent=parsedExpression===form.getAttribute("data-answer-canonical");
        showResult(form,equivalent,feedback(form,equivalent?"[data-feedback-correct]":"[data-feedback-incorrect]"));
        return;
      }
      if(type==="multiple-select"){
        var checked=Array.from(form.querySelectorAll("input[name=response]:checked"));
        if(checked.length===0){showResult(form,false,"Choose at least one answer before checking.");return;}
        var correctOptions=[];try{correctOptions=JSON.parse(form.getAttribute("data-correct-options")||"[]");}catch(error){correctOptions=[];}
        var selectedValues=checked.map(function(input){return input.value;});
        var accepted=selectedValues.length===correctOptions.length&&selectedValues.every(function(value){return correctOptions.indexOf(value)!==-1;});
        var message="";
        if(!accepted){
          var distractor=selectedValues.find(function(value){return correctOptions.indexOf(value)===-1;});
          if(distractor){
            Array.from(form.querySelectorAll("[data-option-feedback]")).some(function(node){
              if(node.getAttribute("data-option-feedback")===distractor){message=node.textContent.trim();return true;}
              return false;
            });
          }
        }
        showResult(form,accepted,message||feedback(form,accepted?"[data-feedback-correct]":"[data-feedback-incorrect]"));
        return;
      }
      var selected=form.querySelector("input[name=response]:checked");
      if(!selected){showResult(form,false,"Choose one answer before checking.");return;}
      var correct=selected.value===form.getAttribute("data-correct-option");
      var message="";
      if(!correct){
        Array.from(form.querySelectorAll("[data-option-feedback]")).some(function(node){
          if(node.getAttribute("data-option-feedback")===selected.value){message=node.textContent.trim();return true;}
          return false;
        });
      }
      showResult(form,correct,message||feedback(form,correct?"[data-feedback-correct]":"[data-feedback-incorrect]"));
    });
  });

})();
`;

const WIDGET_SCRIPT = String.raw`
(function(){
  "use strict";
  var widgetStates=[];
  function widgetNumber(node,name,fallback){var parsed=Number(node.getAttribute(name));return Number.isFinite(parsed)&&parsed>0?parsed:fallback;}
  function widgetClamp(value,minimum,maximum){return Math.max(minimum,Math.min(maximum,value));}
  function widgetPosition(state,left,top){
    var width=state.host.getBoundingClientRect().width||state.defaultWidth;
    var height=state.minimized?51:state.host.getBoundingClientRect().height||state.defaultHeight;
    return {left:widgetClamp(left,8,Math.max(8,window.innerWidth-width-8)),top:widgetClamp(top,8,Math.max(8,window.innerHeight-height-8))};
  }
  function applyWidgetPosition(state,left,top){var next=widgetPosition(state,left,top);state.left=next.left;state.top=next.top;state.host.style.left=next.left+"px";state.host.style.top=next.top+"px";}
  function syncWidgetWindowControls(state){
    state.host.classList.toggle("minimized",state.minimized);state.host.classList.toggle("maximized",state.maximized);
    state.minimize.setAttribute("aria-pressed",state.minimized?"true":"false");state.minimize.setAttribute("aria-label",(state.minimized?"Restore ":"Minimize ")+state.label);state.minimize.innerHTML=state.minimized?"&#9633;":"&minus;";
    state.maximize.setAttribute("aria-pressed",state.maximized?"true":"false");state.maximize.setAttribute("aria-label",(state.maximized?"Restore ":"Maximize ")+state.label);state.maximize.innerHTML=state.maximized?"&#10529;":"&#10530;";
  }
  function updateWidgetScale(state){
    if(state.host.hidden||state.minimized){return;}
    var width=state.viewport.clientWidth;var height=state.viewport.clientHeight;if(width<1||height<1){return;}
    var raw=Math.min(1,width/state.intrinsicWidth,height/state.intrinsicHeight);
    state.fitScale=Math.round(Math.max(state.minFitScale,raw)*1000)/1000;
    var scale=state.zoomMode==="actual"?1:state.fitScale;
    state.stage.style.width=state.intrinsicWidth*scale+"px";
    state.stage.style.height=state.intrinsicHeight*scale+"px";
    state.frame.style.transform="scale("+scale+")";
    state.fitPercent.textContent=Math.round(state.fitScale*100)+"%";
    state.live.textContent=state.label+" at "+Math.round(scale*100)+" percent";
    state.fit.setAttribute("aria-pressed",state.zoomMode==="fit"?"true":"false");
    state.actual.setAttribute("aria-pressed",state.zoomMode==="actual"?"true":"false");
  }
  function closeWidget(state,restoreFocus){
    state.host.hidden=true;state.launcher.classList.remove("active");state.launcher.setAttribute("aria-expanded","false");
    state.host.classList.remove("dragging");state.minimized=false;state.maximized=false;state.restore=null;syncWidgetWindowControls(state);
    if(restoreFocus){state.launcher.focus();}
  }
  function openWidget(state){
    widgetStates.forEach(function(candidate){if(candidate!==state&&!candidate.host.hidden){closeWidget(candidate,false);}});
    var width=Math.min(state.defaultWidth,window.innerWidth-16);var height=Math.min(state.defaultHeight,window.innerHeight-16);
    state.host.style.width=width+"px";state.host.style.height=height+"px";state.zoomMode="fit";
    state.host.hidden=false;state.launcher.classList.add("active");state.launcher.setAttribute("aria-expanded","true");
    state.minimized=false;state.maximized=false;state.restore=null;syncWidgetWindowControls(state);
    applyWidgetPosition(state,window.innerWidth-width-24,Math.max(8,Math.round((window.innerHeight-height)/2)));
    requestAnimationFrame(function(){updateWidgetScale(state);state.handle.focus();});
  }
  document.querySelectorAll("[data-widget-window]").forEach(function(host){
    var id=host.getAttribute("data-widget-id");var launcher=id&&document.querySelector('[data-widget-launch][data-widget-id="'+id+'"]');
    var handle=host.querySelector("[data-widget-drag-handle]");var viewport=host.querySelector("[data-widget-viewport]");var stage=host.querySelector("[data-widget-stage]");var frame=host.querySelector("iframe");
    var fit=host.querySelector("[data-widget-fit]");var actual=host.querySelector("[data-widget-actual]");var fitPercent=host.querySelector("[data-widget-fit-percent]");var live=host.querySelector("[data-widget-scale-live]");
    var minimize=host.querySelector("[data-widget-minimize]");var maximize=host.querySelector("[data-widget-maximize]");var close=host.querySelector("[data-widget-close]");var loading=host.querySelector("[data-widget-loading]");
    if(!launcher||!handle||!viewport||!stage||!frame||!fit||!actual||!fitPercent||!live||!minimize||!maximize||!close){return;}
    var state={host:host,launcher:launcher,handle:handle,viewport:viewport,stage:stage,frame:frame,fit:fit,actual:actual,fitPercent:fitPercent,live:live,minimize:minimize,maximize:maximize,loading:loading,label:host.getAttribute("data-widget-label")||"Lesson tool",intrinsicWidth:widgetNumber(host,"data-intrinsic-width",520),intrinsicHeight:widgetNumber(host,"data-intrinsic-height",800),minFitScale:widgetNumber(host,"data-min-fit-scale",.5),defaultWidth:widgetNumber(host,"data-default-width",320),defaultHeight:widgetNumber(host,"data-default-height",540),fitScale:1,zoomMode:"fit",left:16,top:72,minimized:false,maximized:false,restore:null,drag:null,animationFrame:null};
    widgetStates.push(state);
    launcher.addEventListener("click",function(){if(host.hidden){openWidget(state);}else{closeWidget(state,true);}});
    close.addEventListener("click",function(){closeWidget(state,true);});
    frame.addEventListener("load",function(){if(loading){loading.classList.add("loaded");}});
    fit.addEventListener("click",function(){state.zoomMode="fit";updateWidgetScale(state);});
    actual.addEventListener("click",function(){state.zoomMode="actual";updateWidgetScale(state);});
    minimize.addEventListener("click",function(){
      if(state.maximized){state.maximized=false;if(state.restore){host.style.width=state.restore.width+"px";host.style.height=state.restore.height+"px";state.left=state.restore.left;state.top=state.restore.top;}}
      state.minimized=!state.minimized;syncWidgetWindowControls(state);requestAnimationFrame(function(){applyWidgetPosition(state,state.left,state.top);updateWidgetScale(state);});
    });
    maximize.addEventListener("click",function(){
      if(!state.maximized){state.minimized=false;host.classList.remove("minimized");var rect=host.getBoundingClientRect();state.restore={left:rect.left,top:rect.top,width:rect.width,height:rect.height};state.maximized=true;host.style.left="8px";host.style.top="8px";host.style.width=Math.max(0,window.innerWidth-16)+"px";host.style.height=Math.max(0,window.innerHeight-16)+"px";}
      else{state.maximized=false;if(state.restore){host.style.width=state.restore.width+"px";host.style.height=state.restore.height+"px";applyWidgetPosition(state,state.restore.left,state.restore.top);}}
      syncWidgetWindowControls(state);requestAnimationFrame(function(){updateWidgetScale(state);});
    });
    handle.addEventListener("pointerdown",function(event){
      if(state.maximized||window.matchMedia("(max-width:640px)").matches||event.target.closest("button,a")){return;}
      var rect=host.getBoundingClientRect();state.drag={pointerId:event.pointerId,offsetX:event.clientX-rect.left,offsetY:event.clientY-rect.top,originLeft:rect.left,originTop:rect.top,nextLeft:rect.left,nextTop:rect.top,width:rect.width,height:state.minimized?51:rect.height};host.classList.add("dragging");handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove",function(event){
      var drag=state.drag;if(!drag||drag.pointerId!==event.pointerId){return;}
      var nextLeft=widgetClamp(event.clientX-drag.offsetX,8,Math.max(8,window.innerWidth-drag.width-8));var nextTop=widgetClamp(event.clientY-drag.offsetY,8,Math.max(8,window.innerHeight-drag.height-8));drag.nextLeft=nextLeft;drag.nextTop=nextTop;
      if(state.animationFrame!==null){return;}state.animationFrame=requestAnimationFrame(function(){state.animationFrame=null;if(!state.drag){return;}host.style.transform="translate3d("+(state.drag.nextLeft-state.drag.originLeft)+"px,"+(state.drag.nextTop-state.drag.originTop)+"px,0)";});
    });
    function endWidgetDrag(event){
      var drag=state.drag;if(drag&&drag.pointerId===event.pointerId){if(state.animationFrame!==null){cancelAnimationFrame(state.animationFrame);state.animationFrame=null;}host.style.transform="";host.classList.remove("dragging");state.drag=null;applyWidgetPosition(state,drag.nextLeft,drag.nextTop);}if(handle.hasPointerCapture(event.pointerId)){handle.releasePointerCapture(event.pointerId);}
    }
    handle.addEventListener("pointerup",endWidgetDrag);handle.addEventListener("pointercancel",endWidgetDrag);handle.addEventListener("lostpointercapture",endWidgetDrag);
    handle.addEventListener("keydown",function(event){
      if(state.maximized||event.target.closest("button,a")){return;}var distance=event.shiftKey?32:12;var delta={ArrowLeft:[-distance,0],ArrowRight:[distance,0],ArrowUp:[0,-distance],ArrowDown:[0,distance]}[event.key];if(!delta){return;}event.preventDefault();applyWidgetPosition(state,state.left+delta[0],state.top+delta[1]);
    });
    if(typeof ResizeObserver==="function"){var observer=new ResizeObserver(function(){if(!state.host.hidden&&!state.maximized&&!state.drag){applyWidgetPosition(state,state.left,state.top);}updateWidgetScale(state);});observer.observe(viewport);}
  });
  window.addEventListener("resize",function(){widgetStates.forEach(function(state){if(state.host.hidden){return;}if(state.maximized){state.host.style.width=Math.max(0,window.innerWidth-16)+"px";state.host.style.height=Math.max(0,window.innerHeight-16)+"px";}else{applyWidgetPosition(state,state.left,state.top);}updateWidgetScale(state);});});
  window.addEventListener("message",function(event){if(!event.data||event.data.type!=="blockwise:close-widget"){return;}var frameWidgetState=widgetStates.find(function(state){return state.frame.contentWindow===event.source;});if(frameWidgetState&&!frameWidgetState.host.hidden){closeWidget(frameWidgetState,true);}});
  document.addEventListener("keydown",function(event){if(event.key!=="Escape"||event.defaultPrevented||document.querySelector("[data-lesson-modal][open]")){return;}var openWidgetState=widgetStates.find(function(state){return !state.host.hidden;});if(openWidgetState){closeWidget(openWidgetState,true);}});
})();
`;

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHttpsUrl(value?: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = normalizeOptionalHttpsUrl(value);
  return normalized.ok ? normalized.url : undefined;
}

function safeImageSource(value?: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = normalizeOptionalImageSource(value);
  return normalized.ok ? normalized.url : undefined;
}

type ResolvedHeroCover = {
  url: string;
  focalPosition: HeroCoverFocalPosition;
};

type ResolvedOutcomesImage = {
  url: string;
  altText: string;
  placement: LessonOutcomesImage["placement"];
};

type ResolvedSectionPresentation = {
  mode: SectionPagingMode;
  itemsPerPage: number;
};

type ExportBlockReference = {
  block: LessonBlock;
  globalIndex: number;
};

type ExportSectionReference = {
  section: LessonSection;
  sectionIndex: number;
  domId: string;
  blocks: ExportBlockReference[];
};

type ExportSectionGraph = {
  sections: ExportSectionReference[];
  blocks: ExportBlockReference[];
  warnings: string[];
};

function resolveExportSectionGraph(document: LessonDocument): ExportSectionGraph {
  const blockById = new Map<string, ExportBlockReference>();
  document.blocks.forEach((block, globalIndex) => {
    if (!blockById.has(block.id)) blockById.set(block.id, { block, globalIndex });
  });

  const claimedBlockIds = new Set<string>();
  const renderedBlockIds = new Set<string>();
  let missingReferences = 0;
  let duplicateReferences = 0;
  let incompatibleReferences = 0;
  let designedSectionReferences = 0;

  const sections = (Array.isArray(document.sections) ? document.sections : []).flatMap(
    (section, sectionIndex): ExportSectionReference[] => {
      if (!section || !isLessonSectionType(section.type)) return [];
      const rawBlockIds = Array.isArray(section.blockIds) ? section.blockIds : [];
      if (!sectionAcceptsBlocks(section.type)) {
        designedSectionReferences += rawBlockIds.length;
        rawBlockIds.forEach((blockId) => {
          if (typeof blockId === "string") claimedBlockIds.add(blockId);
        });
        return [{
          section,
          sectionIndex,
          domId: `bw-section-${sectionIndex + 1}`,
          blocks: [],
        }];
      }

      const allowedKinds = getAllowedBlockKinds(section.type);
      const blocks: ExportBlockReference[] = [];
      rawBlockIds.forEach((blockId) => {
        if (typeof blockId !== "string" || !blockId.trim()) {
          missingReferences += 1;
          return;
        }
        if (claimedBlockIds.has(blockId)) {
          duplicateReferences += 1;
          return;
        }
        claimedBlockIds.add(blockId);
        const reference = blockById.get(blockId);
        if (!reference) {
          missingReferences += 1;
          return;
        }
        if (!allowedKinds.includes(reference.block.kind)) {
          incompatibleReferences += 1;
          return;
        }
        renderedBlockIds.add(blockId);
        blocks.push(reference);
      });
      return [{
        section,
        sectionIndex,
        domId: `bw-section-${sectionIndex + 1}`,
        blocks,
      }];
    },
  );

  const orphanedBlocks = document.blocks.filter((block) => !claimedBlockIds.has(block.id)).length;
  const warnings: string[] = [];
  if (!sections.length) warnings.push("The lesson has no persisted learner sections, so no lesson content could be exported.");
  if (missingReferences) warnings.push(`${missingReferences} section block reference${missingReferences === 1 ? " is" : "s are"} missing or invalid and ${missingReferences === 1 ? "was" : "were"} omitted.`);
  if (duplicateReferences) warnings.push(`${duplicateReferences} duplicate section block reference${duplicateReferences === 1 ? " was" : "s were"} omitted.`);
  if (incompatibleReferences) warnings.push(`${incompatibleReferences} block${incompatibleReferences === 1 ? " uses" : "s use"} a kind that is not allowed by its section and ${incompatibleReferences === 1 ? "was" : "were"} omitted.`);
  if (designedSectionReferences) warnings.push(`${designedSectionReferences} block reference${designedSectionReferences === 1 ? " was" : "s were"} attached to a theme-designed section and ${designedSectionReferences === 1 ? "was" : "were"} omitted.`);
  if (orphanedBlocks) warnings.push(`${orphanedBlocks} canonical block${orphanedBlocks === 1 ? " is" : "s are"} not assigned to a learner section and ${orphanedBlocks === 1 ? "was" : "were"} omitted.`);

  return {
    sections,
    blocks: sections.flatMap((section) => section.blocks).filter((reference) => renderedBlockIds.has(reference.block.id)),
    warnings,
  };
}

function resolveHeroCover(cover?: LessonHeroCover): ResolvedHeroCover | undefined {
  if (!cover) return undefined;
  const url = safeImageSource(cover.url);
  const focalPosition = HERO_COVER_FOCAL_POSITIONS.includes(cover.focalPosition)
    ? cover.focalPosition
    : undefined;
  return url && focalPosition
    ? { url, focalPosition }
    : undefined;
}

function resolveOutcomesImage(image?: LessonOutcomesImage): ResolvedOutcomesImage | undefined {
  if (!image) return undefined;
  const url = safeImageSource(image.url);
  const altText = image.altText?.trim();
  const placement = OUTCOMES_IMAGE_PLACEMENTS.includes(image.placement)
    ? image.placement
    : undefined;
  return url && altText && placement ? { url, altText, placement } : undefined;
}

function resolveSectionPresentation(
  mode: unknown,
  itemsPerPage: unknown,
): ResolvedSectionPresentation {
  const safeMode = SECTION_PAGING_MODES.includes(mode as SectionPagingMode)
    ? mode as SectionPagingMode
    : "scroll";
  const parsedItems = typeof itemsPerPage === "number" && Number.isFinite(itemsPerPage)
    ? Math.floor(itemsPerPage)
    : 1;
  return {
    mode: safeMode,
    itemsPerPage: Math.max(1, Math.min(MAX_SECTION_ITEMS_PER_PAGE, parsedItems)),
  };
}

function chunkItems<T>(
  items: readonly T[],
  presentation: ResolvedSectionPresentation,
): T[][] {
  if (presentation.mode === "scroll") return [[...items]];
  const size = presentation.mode === "single" ? 1 : presentation.itemsPerPage;
  const pages: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    pages.push(items.slice(index, index + size));
  }
  return pages.length ? pages : [[]];
}

function safeSyllabusLink(
  link: LessonSyllabusLink,
  outcomeCount: number,
): LessonSyllabusLink | undefined {
  const label = link.label?.trim();
  const url = safeHttpsUrl(link.url);
  if (!Number.isInteger(link.outcomeIndex) || link.outcomeIndex < 0 || link.outcomeIndex >= outcomeCount) return undefined;
  return label && url ? { outcomeIndex: link.outcomeIndex, label, url } : undefined;
}

function firstClickInteraction(block: LessonBlock): BlockInteraction | undefined {
  return block.interactions?.find((interaction) => interaction.trigger === "click");
}

function safeContentLayout(value: unknown): LessonContentLayout {
  return CONTENT_LAYOUTS.includes(value as LessonContentLayout)
    ? value as LessonContentLayout
    : "flow";
}

function slug(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "lesson";
}

export function widgetCompanionPackagePath(source: string): string | undefined {
  if (!source.startsWith("./widgets/")) return undefined;
  const path = source.slice(2);
  if (!path.endsWith(".html") || path.includes("\\") || path.includes("\0")) return undefined;
  const segments = path.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === ".." || !/^[a-zA-Z0-9._-]+$/.test(segment))) {
    return undefined;
  }
  return path;
}

export function getLessonExportableWidgets(document: LessonDocument): ExportableWidget[] {
  return document.widgets.flatMap((reference, index) => {
    const definition = getWidgetDefinition(reference.registryKey);
    if (!definition || !widgetCompanionPackagePath(definition.source)) return [];
    return [{
      domId: `bw-widget-${index + 1}`,
      registryKey: reference.registryKey,
      launchLabel: reference.launchLabel.trim() || definition.label,
      definition,
    }];
  });
}

function renderWidgetTray(widgets: readonly ExportableWidget[]): string {
  if (!widgets.length) return "";
  const launchers = widgets.map((widget) => `<button type="button" class="widget-chip" data-widget-launch data-widget-id="${escapeHtml(widget.domId)}" aria-expanded="false" aria-controls="${escapeHtml(widget.domId)}-window" aria-haspopup="dialog"><b aria-hidden="true">${escapeHtml(widget.definition.glyph)}</b><span>${escapeHtml(widget.launchLabel)}</span><i aria-hidden="true">&#8599;</i></button>`).join("");
  const windows = widgets.map((widget) => `<div id="${escapeHtml(widget.domId)}-window" class="floating-widget" data-widget-window data-widget-id="${escapeHtml(widget.domId)}" data-widget-label="${escapeHtml(widget.launchLabel)}" data-intrinsic-width="${escapeHtml(widget.definition.intrinsicWidth)}" data-intrinsic-height="${escapeHtml(widget.definition.intrinsicHeight)}" data-min-fit-scale="${escapeHtml(widget.definition.minFitScale)}" data-default-width="${escapeHtml(widget.definition.defaultWidth)}" data-default-height="${escapeHtml(widget.definition.defaultHeight)}" role="dialog" aria-modal="false" aria-label="${escapeHtml(widget.launchLabel)} floating widget" hidden><div class="floating-widget-head" data-widget-drag-handle tabindex="0" aria-label="${escapeHtml(widget.launchLabel)} window. Drag to move, use arrow keys, or press Shift Escape from inside the tool to close it."><span class="widget-drag-handle" aria-hidden="true">&#10247;</span><span class="widget-title-mark" aria-hidden="true">${escapeHtml(widget.definition.glyph)}</span><div class="widget-title-copy"><strong>${escapeHtml(widget.launchLabel)}</strong><small>Auto-fit &middot; Shift+Esc closes</small></div><div class="widget-zoom-controls" role="group" aria-label="${escapeHtml(widget.launchLabel)} zoom"><button type="button" data-widget-fit aria-pressed="true">Fit <small data-widget-fit-percent>100%</small></button><button type="button" data-widget-actual aria-pressed="false">100%</button></div><a class="widget-external-link" href="${escapeHtml(widget.definition.source)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="Open ${escapeHtml(widget.launchLabel)} in a new tab" title="Open in a new tab">&#8599;</a><button type="button" data-widget-maximize aria-pressed="false" aria-label="Maximize ${escapeHtml(widget.launchLabel)}" title="Maximize window">&#10530;</button><button type="button" data-widget-minimize aria-pressed="false" aria-label="Minimize ${escapeHtml(widget.launchLabel)}" title="Minimize">&minus;</button><button type="button" data-widget-close aria-label="Close ${escapeHtml(widget.launchLabel)}" title="Close">&times;</button></div><div class="floating-widget-body" data-widget-body><div class="widget-loading" data-widget-loading><span aria-hidden="true"></span><strong>Loading ${escapeHtml(widget.launchLabel)}&hellip;</strong></div><div class="widget-viewport" data-widget-viewport><div class="widget-stage-centre"><div class="widget-scale-stage" data-widget-stage><iframe src="${escapeHtml(widget.definition.source)}" title="${escapeHtml(widget.definition.description)}. Press Shift Escape to close the tool window." width="${escapeHtml(widget.definition.intrinsicWidth)}" height="${escapeHtml(widget.definition.intrinsicHeight)}" sandbox="allow-scripts" allow="clipboard-write" referrerpolicy="no-referrer" loading="lazy"></iframe></div></div></div><span class="widget-scale-live sr-only" data-widget-scale-live aria-live="polite"></span></div></div>`).join("");
  return `<aside class="learner-widget-layer" data-widget-layer><div class="widget-chip-tray" aria-label="Lesson tools"><span class="widget-chip-label">Lesson tools</span>${launchers}</div>${windows}</aside>`;
}

function renderPlaceholder(
  kind: "image" | "video" | "embed",
  detail: string,
  mediaRatio?: MediaAspectRatioPresentation,
): string {
  const label = kind === "embed" ? "Embedded activity unavailable" : `${kind[0].toUpperCase()}${kind.slice(1)} placeholder`;
  const className = kind === "embed" ? "embed-placeholder" : "media-placeholder";
  const ratioAttribute = mediaRatio ? ` data-media-ratio="${escapeHtml(mediaRatio.key)}"` : "";
  const ratioSpacer = mediaRatio ? renderMediaRatioSpacer(mediaRatio) : "";
  const contents = `<strong>${label}</strong><small>${escapeHtml(detail)}</small>`;
  return `<div class="${className}"${ratioAttribute} role="note">${ratioSpacer}${mediaRatio ? `<div class="media-placeholder-copy">${contents}</div>` : contents}</div>`;
}

function renderMediaRatioSpacer(presentation: MediaAspectRatioPresentation): string {
  if (presentation.key !== "custom") return "";
  return `<svg class="media-ratio-spacer" viewBox="0 0 ${escapeHtml(presentation.width)} ${escapeHtml(presentation.height)}" width="${escapeHtml(presentation.width)}" height="${escapeHtml(presentation.height)}" aria-hidden="true" focusable="false"></svg>`;
}

function renderImage(block: Extract<LessonBlock, { kind: "image" }>, asset?: AssetIntent): string {
  const source = asset?.status === "ready" ? safeImageSource(asset.url) : undefined;
  const alternativeText = asset?.altTextDraft?.trim();
  const mediaRatio = getMediaAspectRatioPresentation(asset?.aspectRatio);
  if (!source || !alternativeText) return renderPlaceholder("image", asset?.purpose ?? block.body, mediaRatio);
  return `<figure class="authored-media authored-image"><div class="media-stage" data-media-ratio="${mediaRatio.key}">${renderMediaRatioSpacer(mediaRatio)}<img src="${escapeHtml(source)}" alt="${escapeHtml(alternativeText)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div></figure>`;
}

function renderVideo(
  block: Extract<LessonBlock, { kind: "video" }>,
  asset: AssetIntent | undefined,
  exportId: string,
): string {
  const source = asset?.status === "ready" ? safeHttpsUrl(asset.url) : undefined;
  const mediaRatio = getMediaAspectRatioPresentation(asset?.aspectRatio);
  if (!source) return renderPlaceholder("video", asset?.purpose ?? block.body, mediaRatio);
  const caption = block.caption?.trim();
  const transcript = asset?.transcript?.trim();
  const captionId = `${exportId}-caption`;
  const videoLabel = caption
    ? ` aria-labelledby="${captionId}"`
    : ` aria-label="${escapeHtml(block.title)}"`;
  return `<figure class="authored-media authored-video"><div class="media-stage" data-media-ratio="${mediaRatio.key}">${renderMediaRatioSpacer(mediaRatio)}<video src="${escapeHtml(source)}" controls playsinline preload="metadata"${videoLabel}></video></div>${caption ? `<figcaption id="${captionId}">${escapeHtml(caption)}</figcaption>` : ""}${transcript ? `<details class="media-transcript"><summary>Read transcript</summary><p>${escapeHtml(transcript)}</p></details>` : ""}</figure>`;
}

function renderIframe(block: IframeBlock): string {
  const source = safeHttpsUrl(block.embedUrl);
  const fallback = safeHttpsUrl(block.fallbackUrl);
  const title = block.accessibleTitle.trim();
  const fallbackLink = fallback ? `<a class="embed-fallback" href="${escapeHtml(fallback)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Open accessible fallback <span class="new-tab-cue">(opens in a new tab)</span></a>` : "";
  if (!source || !title) return renderPlaceholder("embed", title || block.body) + fallbackLink;
  return `<div class="authored-embed"><iframe src="${escapeHtml(source)}" title="${escapeHtml(title)}" loading="lazy" sandbox="allow-forms allow-pointer-lock allow-presentation allow-scripts" allow="fullscreen" referrerpolicy="no-referrer" allowfullscreen></iframe>${fallbackLink}</div>`;
}

function renderCode(block: Extract<LessonBlock, { kind: "code" }>, headingId: string): string {
  if (normalizeBlockVariant(block.variant) === "formula") {
    return `<figure class="formula-display"><figcaption aria-hidden="true">Formula</figcaption><div tabindex="0" aria-labelledby="${escapeHtml(headingId)}">${escapeHtml(block.source)}</div></figure>`;
  }
  return `<figure class="code-example"><figcaption>${escapeHtml(block.language)} code example — display only</figcaption><pre tabindex="0"><code>${escapeHtml(block.source)}</code></pre></figure>`;
}

function renderFeedback(block: QuestionBlock): string {
  return `<span hidden data-feedback-correct>${escapeHtml(block.correctFeedback)}</span><span hidden data-feedback-incorrect>${escapeHtml(block.incorrectFeedback)}</span>`;
}

function renderQuestion(block: QuestionBlock, exportId: string): string {
  if (!questionCanBeGraded(block)) return `<div class="question-unavailable" role="note">This question does not yet have a reviewed answer and feedback.</div>`;
  if (block.questionType === "numeric") {
    if (block.answer === null || block.tolerance === null) return `<div class="question-unavailable" role="note">This question does not yet have a reviewed answer.</div>`;
    return `<form class="question-form" data-question-type="numeric" data-answer="${escapeHtml(block.answer)}" data-tolerance="${escapeHtml(block.tolerance)}" data-alternatives="${escapeHtml(JSON.stringify(block.alternativeAnswers ?? []))}" novalidate><label class="question-field"><span>Your answer</span><span class="question-input-row"><input name="response" inputmode="decimal" autocomplete="off" aria-describedby="${exportId}-format"><button type="submit">Check answer</button></span></label><small id="${exportId}-format">You can use a whole number, decimal, fraction, or scientific notation.</small>${renderFeedback(block)}<p class="question-result" data-question-result role="status" aria-live="polite" aria-atomic="true"></p></form>`;
  }
  if (block.questionType === "algebraic-expression") {
    if (block.answer === null) return `<div class="question-unavailable" role="note">This question does not yet have a reviewed answer.</div>`;
    const parsedAnswer = parseAlgebraicExpression(block.answer);
    if (!parsedAnswer) return `<div class="question-unavailable" role="note">This question does not yet have a reviewed answer.</div>`;
    return `<form class="question-form" data-question-type="algebraic-expression" data-answer-expression="${escapeHtml(block.answer)}" data-answer-canonical="${escapeHtml(parsedAnswer.canonical)}" novalidate><label class="question-field"><span>Your expression</span><small id="${exportId}-format">Equivalent expressions are accepted. Use single-letter variables, implicit multiplication such as 2x, +, -, *, division by constants, and whole-number powers such as x^2.</small><span class="question-input-row"><input name="response" type="text" inputmode="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="${exportId}-format" placeholder="Enter an expression, such as 2x + 3"><button type="submit">Check answer</button></span></label>${renderFeedback(block)}<p class="question-result" data-question-result role="status" aria-live="polite" aria-atomic="true"></p></form>`;
  }
  const multiple = block.questionType === "multiple-select";
  const options = block.options.map((option) => `<label class="choice-option"><input type="${multiple ? "checkbox" : "radio"}" name="response" value="${escapeHtml(option.id)}"><span>${escapeHtml(option.label)}</span></label>${option.feedback ? `<span hidden data-option-feedback="${escapeHtml(option.id)}">${escapeHtml(option.feedback)}</span>` : ""}`).join("");
  const gradingData = multiple
    ? `data-correct-options="${escapeHtml(JSON.stringify(block.correctOptionIds))}"`
    : `data-correct-option="${escapeHtml(block.correctOptionId)}"`;
  const legend = multiple ? "Select all answers that apply" : "Choose one answer";
  const submitLabel = multiple ? "Check answers" : "Check answer";
  return `<form class="question-form" data-question-type="${multiple ? "multiple-select" : "single-choice"}" ${gradingData}><fieldset class="choice-fieldset"><legend>${legend}</legend>${options}<button type="submit">${submitLabel}</button></fieldset>${renderFeedback(block)}<p class="question-result" data-question-result role="status" aria-live="polite" aria-atomic="true"></p></form>`;
}

function renderDeckPager(label: string, pageCount: number): string {
  return `<nav class="section-pager" data-deck-controls aria-label="${escapeHtml(label)}" hidden><button type="button" data-deck-previous disabled>Previous</button><span data-deck-status role="status" aria-live="polite" aria-atomic="true">Page 1 of ${pageCount}</span><button type="button" data-deck-next${pageCount < 2 ? " disabled" : ""}>Next</button></nav>`;
}

function renderButton(
  block: ButtonBlock,
  exportId: string,
  targetDomIds: ReadonlyMap<string, string>,
): string {
  const style = block.style === "secondary" || block.style === "text" ? block.style : "primary";
  const alignment = block.alignment === "center" || block.alignment === "right" ? block.alignment : "left";
  const interaction = firstClickInteraction(block);
  const symbol = block.symbol?.trim();
  const contents = `${symbol ? `<span class="lesson-button-symbol" aria-hidden="true">${escapeHtml(symbol)}</span>` : ""}<span>${escapeHtml(block.label)}</span>`;
  const className = `lesson-action lesson-action-${style}`;
  let control = `<button type="button" class="${className}" disabled>${contents}</button>`;

  if (interaction?.action === "open-link") {
    const url = safeHttpsUrl(interaction.url);
    if (url) {
      control = `<a class="${className}" data-lesson-action="open-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${contents}<span class="sr-only"> (opens in a new tab)</span></a>`;
    }
  } else if (interaction?.action === "focus") {
    const targetId = interaction.targetId
      ? targetDomIds.get(interaction.targetId)
      : exportId;
    if (targetId) {
      control = `<button type="button" class="${className}" data-lesson-action="focus" data-action-target="${escapeHtml(targetId)}" data-action-label="${escapeHtml(interaction.label)}" aria-pressed="false">${contents}</button>`;
    }
  } else if (interaction?.action === "toggle-note") {
    const targetId = interaction.targetId ? targetDomIds.get(interaction.targetId) : undefined;
    if (targetId) {
      control = `<button type="button" class="${className}" data-lesson-action="toggle-note" data-action-target="${escapeHtml(targetId)}" aria-controls="${escapeHtml(targetId)}" aria-pressed="false">${contents}</button>`;
    }
  } else if (interaction?.action === "open-modal") {
    const targetId = interaction.targetId ? targetDomIds.get(interaction.targetId) : undefined;
    if (targetId) {
      control = `<button type="button" class="${className}" data-lesson-action="open-modal" data-action-target="${escapeHtml(targetId)}" aria-controls="lesson-modal" aria-haspopup="dialog">${contents}</button>`;
    }
  }

  return `<div class="lesson-button-row align-${alignment}" data-button-style="${style}" data-button-alignment="${alignment}" data-button-action="${escapeHtml(interaction?.action ?? "none")}">${control}</div>`;
}

function defaultInteractionLabel(interaction: BlockInteraction): string {
  if (interaction.action === "focus") return "Focus reading";
  if (interaction.action === "toggle-note") return "Highlight note";
  if (interaction.action === "open-link") return "Open link";
  if (interaction.action === "open-modal") return "Open detail";
  return "Unavailable action";
}

function interactionCanExport(
  interaction: BlockInteraction,
  targetIds: ReadonlySet<string>,
): boolean {
  if (interaction.trigger !== "click" || !interaction.label.trim()) return false;
  if (interaction.action === "open-link") return Boolean(safeHttpsUrl(interaction.url));
  if (interaction.action === "focus") return !interaction.targetId || targetIds.has(interaction.targetId);
  if (interaction.action === "toggle-note" || interaction.action === "open-modal") {
    return Boolean(interaction.targetId && targetIds.has(interaction.targetId));
  }
  return false;
}

function renderBlockInteractionControl(
  interaction: BlockInteraction,
  exportId: string,
  targetDomIds: ReadonlyMap<string, string>,
): string {
  const label = interaction.label.trim() || defaultInteractionLabel(interaction);
  const className = "lesson-action lesson-action-secondary block-interaction-control";
  const interactionId = interaction.id.trim()
    ? ` data-interaction-id="${escapeHtml(interaction.id)}"`
    : "";

  if (interaction.trigger === "click" && interaction.action === "open-link") {
    const url = safeHttpsUrl(interaction.url);
    if (url) {
      return `<a class="${className}" data-lesson-action="open-link"${interactionId} href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"><span>${escapeHtml(label)}</span><span class="sr-only"> (opens in a new tab)</span></a>`;
    }
  }

  if (interaction.trigger === "click" && interaction.action === "focus") {
    const targetId = interaction.targetId
      ? targetDomIds.get(interaction.targetId)
      : exportId;
    if (targetId) {
      return `<button type="button" class="${className}" data-lesson-action="focus"${interactionId} data-action-target="${escapeHtml(targetId)}" data-action-label="${escapeHtml(label)}" aria-pressed="false">${escapeHtml(label)}</button>`;
    }
  }

  if (interaction.trigger === "click" && interaction.action === "toggle-note") {
    const targetId = interaction.targetId ? targetDomIds.get(interaction.targetId) : undefined;
    if (targetId) {
      return `<button type="button" class="${className}" data-lesson-action="toggle-note"${interactionId} data-action-target="${escapeHtml(targetId)}" aria-controls="${escapeHtml(targetId)}" aria-pressed="false">${escapeHtml(label)}</button>`;
    }
  }

  if (interaction.trigger === "click" && interaction.action === "open-modal") {
    const targetId = interaction.targetId ? targetDomIds.get(interaction.targetId) : undefined;
    if (targetId) {
      return `<button type="button" class="${className}" data-lesson-action="open-modal"${interactionId} data-action-target="${escapeHtml(targetId)}" aria-controls="lesson-modal" aria-haspopup="dialog">${escapeHtml(label)}</button>`;
    }
  }

  return `<button type="button" class="${className}"${interactionId} disabled>${escapeHtml(label)}</button>`;
}

function renderBlockInteractionRow(
  block: LessonBlock,
  exportId: string,
  targetDomIds: ReadonlyMap<string, string>,
): string {
  if (block.kind === "button" || !block.interactions?.length) return "";
  const controls = block.interactions
    .map((interaction) => renderBlockInteractionControl(interaction, exportId, targetDomIds))
    .join("");
  return `<div class="block-interaction-row" role="group" aria-label="Actions for ${escapeHtml(block.title)}">${controls}</div>`;
}

function renderBlock(
  block: LessonBlock,
  assets: Map<string, AssetIntent>,
  index: number,
  targetDomIds: ReadonlyMap<string, string>,
): string {
  const exportId = `bw-block-${index + 1}`;
  const blockVariant = normalizeBlockVariant(block.variant);
  const calloutPresentation = block.kind === "callout" ? getCalloutPresentation(block.tone) : undefined;
  const calloutMark = calloutPresentation
    ? `<span class="callout-mark" aria-hidden="true">${escapeHtml(calloutPresentation.mark)}</span>`
    : "";
  const contextLabel = calloutPresentation?.label
    ?? (block.kind === "question" ? `Knowledge check · ${getQuestionTypeLabel(block.questionType)}`
      : block.kind === "image" ? "Visual"
        : block.kind === "video" ? "Video"
          : block.kind === "iframe" ? "Interactive activity"
            : block.kind === "code" && blockVariant === "formula" ? "Equation"
              : undefined);
  let lead = "";
  let supplement = "";
  if (block.kind === "image") lead = renderImage(block, assets.get(block.assetId));
  if (block.kind === "video") lead = renderVideo(block, assets.get(block.assetId), exportId);
  if (block.kind === "iframe") lead = renderIframe(block);
  if (block.kind === "code") supplement = renderCode(block, `${exportId}-heading`);
  if (block.kind === "question") supplement = renderQuestion(block, exportId);
  if (block.kind === "button") supplement = renderButton(block, exportId, targetDomIds);
  const interactionRow = renderBlockInteractionRow(block, exportId, targetDomIds);
  const toneAttribute = block.kind === "callout" ? ` data-block-tone="${escapeHtml(block.tone)}"` : "";
  const questionAttribute = block.kind === "question" ? ` data-question-type="${escapeHtml(block.questionType)}"` : "";
  const blockCopy = `<div class="block-copy">${contextLabel ? `<span class="block-context-label" aria-hidden="true">${escapeHtml(contextLabel)}</span>` : ""}<h3 id="${exportId}-heading" class="block-heading">${escapeHtml(block.title)}</h3><p class="block-body">${escapeHtml(block.body)}</p>${supplement}</div>`;
  const calloutSemantics = calloutPresentation ? ` role="note" aria-label="${escapeHtml(`${calloutPresentation.label}: ${block.title}`)}"` : "";
  return `<article id="${exportId}" class="lesson-block ${escapeHtml(block.kind)}" data-lesson-block data-block-kind="${escapeHtml(block.kind)}" data-block-variant="${escapeHtml(blockVariant)}"${toneAttribute}${questionAttribute}${calloutSemantics}>${calloutMark}${blockCopy}${lead}${interactionRow}</article>`;
}

function sectionHeading(section: LessonSection, fallback: string): string {
  return section.title.trim() || fallback;
}

function sectionBody(section: LessonSection, fallback: string): string {
  return section.body.trim() || fallback;
}

function renderTitleSection(
  reference: ExportSectionReference,
  document: LessonDocument,
  presetLabel: string,
  nextSectionId?: string,
): string {
  const { section, domId } = reference;
  if (section.type !== "title") return "";
  const presentation = section.presentation;
  const heroCover = resolveHeroCover(presentation.cover);
  const heroTreatment = resolveLessonHeroPresentation(presentation, presentation.cover);
  const heroCoverClass = `${heroCover ? " has-cover" : ""} cover-overlay-${heroTreatment.overlay}${heroTreatment.showPattern ? " has-pattern" : ""}${heroTreatment.showMotif ? " has-motif" : ""}`;
  const heroCoverImage = heroCover
    ? `<img class="lesson-hero-cover cover-position-${heroCover.focalPosition}" src="${escapeHtml(heroCover.url)}" alt="" aria-hidden="true" decoding="async" referrerpolicy="no-referrer">`
    : "";
  const heroCoverScrim = heroCover && heroTreatment.overlay !== "off"
    ? `<span class="lesson-hero-cover-scrim cover-overlay-${heroTreatment.overlay}" aria-hidden="true"></span>`
    : "";
  const heroPattern = heroTreatment.showPattern
    ? `<span class="lesson-hero-pattern" aria-hidden="true"></span>`
    : "";
  const heroMotif = heroTreatment.showMotif
    ? `<span class="lesson-hero-mark" aria-hidden="true"></span>`
    : "";
  const startLink = nextSectionId
    ? `<a class="hero-start" href="#${escapeHtml(nextSectionId)}">Start lesson <span aria-hidden="true">&darr;</span></a>`
    : "";
  const summary = section.body.trim()
    ? `<p class="lesson-summary">${escapeHtml(section.body.trim())}</p>`
    : "";
  return `<header id="${domId}" class="lesson-hero${heroCoverClass}" data-lesson-section data-section-index="${reference.sectionIndex}" data-section-id="${escapeHtml(section.id)}" data-section-type="title" aria-labelledby="${domId}-title">${heroCoverImage}${heroCoverScrim}${heroPattern}<div class="lesson-hero-inner"><div class="hero-wordmark"><span class="hero-mark" aria-hidden="true">B</span><span>Blockwise lesson</span></div><p class="lesson-kicker">A guided learning experience</p><h1 id="${domId}-title">${escapeHtml(sectionHeading(section, getLessonSectionDefinition("title").label))}</h1>${summary}<div class="lesson-meta"><span>${escapeHtml(document.brief.durationMinutes)} minutes</span><span>${escapeHtml(document.brief.outcomes.length)} learning outcome${document.brief.outcomes.length === 1 ? "" : "s"}</span><span>${escapeHtml(presetLabel)} theme</span></div>${startLink}</div>${heroMotif}</header>`;
}

function renderOutcomesSection(
  reference: ExportSectionReference,
  document: LessonDocument,
): string {
  const { section, domId } = reference;
  if (section.type !== "outcomes") return "";
  const outcomesValue = resolveLessonOutcomesPresentation(section.presentation);
  const presentation = resolveSectionPresentation(outcomesValue.mode, outcomesValue.itemsPerPage);
  const outcomesImage = resolveOutcomesImage(outcomesValue.image);
  const syllabusLinks = new Map<number, LessonSyllabusLink>();
  (outcomesValue.syllabusLinks ?? []).forEach((link) => {
    const safeLink = safeSyllabusLink(link, document.brief.outcomes.length);
    if (safeLink && !syllabusLinks.has(safeLink.outcomeIndex)) syllabusLinks.set(safeLink.outcomeIndex, safeLink);
  });
  const indexedOutcomes = document.brief.outcomes.map((text, index) => ({ text, index }));
  const outcomePages = chunkItems(indexedOutcomes, presentation);
  const pagesHtml = outcomePages.map((page, pageIndex) => {
    const items = page.map(({ text, index }) => {
      const syllabusLink = syllabusLinks.get(index);
      const link = syllabusLink
        ? `<a class="syllabus-link" href="${escapeHtml(syllabusLink.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${escapeHtml(syllabusLink.label)}<span class="sr-only"> (opens in a new tab)</span></a>`
        : "";
      return `<li><span class="outcome-number" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span><div class="outcome-copy"><p>${escapeHtml(text)}</p>${link}</div></li>`;
    }).join("");
    return `<div class="section-deck-page outcomes-page" data-deck-page data-page-index="${pageIndex}" role="group" aria-label="${escapeHtml(sectionHeading(section, "Learning outcomes"))} page ${pageIndex + 1} of ${outcomePages.length}"><ol class="outcome-list">${items}</ol></div>`;
  }).join("");
  const outcomesDeck = `<div class="section-deck outcomes-deck" data-section-deck data-deck-mode="${presentation.mode}"><div data-deck-pages>${pagesHtml}</div>${renderDeckPager(`${sectionHeading(section, "Learning outcomes")} pages`, outcomePages.length)}</div>`;
  const placement = outcomesImage?.placement ?? "none";
  const foregroundImage = outcomesImage && outcomesImage.placement !== "background"
    ? `<figure class="lesson-outcomes-image"><img src="${escapeHtml(outcomesImage.url)}" alt="${escapeHtml(outcomesImage.altText)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"></figure>`
    : "";
  const backgroundImage = outcomesImage?.placement === "background"
    ? `<img class="lesson-outcomes-background-image" src="${escapeHtml(outcomesImage.url)}" alt="${escapeHtml(outcomesImage.altText)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="lesson-outcomes-background-scrim" aria-hidden="true"></span>`
    : "";
  return `<section id="${domId}" class="lesson-outcomes-section outcomes-image-${placement}" data-lesson-section data-section-index="${reference.sectionIndex}" data-section-id="${escapeHtml(section.id)}" data-section-type="outcomes" data-paging-mode="${presentation.mode}" aria-labelledby="${domId}-title">${backgroundImage}<div class="outcomes-inner">${foregroundImage}<div class="outcomes-copy"><p class="section-kicker">Before you begin</p><h2 id="${domId}-title">${escapeHtml(sectionHeading(section, "What you’ll be able to do"))}</h2><p>${escapeHtml(sectionBody(section, "Keep these goals in view as you work through the explanation, examples and practice."))}</p></div><div class="outcomes-goals">${outcomesDeck}</div></div></section>`;
}

function renderBlockSection(
  reference: ExportSectionReference,
  assets: Map<string, AssetIntent>,
  targetDomIds: ReadonlyMap<string, string>,
): string {
  const { section, domId } = reference;
  if (section.type !== "content" && section.type !== "practice" && section.type !== "recap") return "";
  const presentationValue = resolveLessonContentPresentation(section.presentation);
  const presentation = resolveSectionPresentation(presentationValue.mode, presentationValue.itemsPerPage);
  const layout = safeContentLayout(presentationValue.layout);
  const pages = chunkItems(reference.blocks, presentation);
  const pagesHtml = pages.map((page, pageIndex) => {
    const blocks = page.map(({ block, globalIndex }) => renderBlock(block, assets, globalIndex, targetDomIds)).join("\n");
    return `<div class="section-deck-page lesson-content-page lesson-learner-page" data-deck-page data-page-index="${pageIndex}" data-page-count="${pages.length}" role="group" aria-label="${escapeHtml(sectionHeading(section, getLessonSectionDefinition(section.type).label))} page ${pageIndex + 1} of ${pages.length}">${blocks}</div>`;
  }).join("\n");
  const deck = `<div class="lesson-content-flow layout-${layout} section-deck" data-section-deck data-deck-mode="${presentation.mode}" data-content-layout="${layout}"><div data-deck-pages>${pagesHtml}</div>${renderDeckPager(`${sectionHeading(section, getLessonSectionDefinition(section.type).label)} pages`, pages.length)}</div>`;
  const kicker = section.type === "practice" ? "Put it into practice" : section.type === "recap" ? "Bring it together" : "Lesson content";
  const defaultBody = section.type === "practice"
    ? "Work through each prompt in sequence and use the nearby support when you need it."
    : section.type === "recap"
      ? "Review the ideas worth retaining before you finish the lesson."
      : "Move through each idea in sequence. Interactive checks appear at the point where they are most useful.";
  return `<section id="${domId}" class="lesson-content-section lesson-${section.type}-section" data-lesson-section data-section-index="${reference.sectionIndex}" data-section-id="${escapeHtml(section.id)}" data-section-type="${section.type}" data-paging-mode="${presentation.mode}" data-content-layout="${layout}" data-page-count="${pages.length}" aria-labelledby="${domId}-title"><div class="lesson-content-inner"><header class="content-intro"><p class="section-kicker">${kicker}</p><h2 id="${domId}-title">${escapeHtml(sectionHeading(section, getLessonSectionDefinition(section.type).label))}</h2><p>${escapeHtml(sectionBody(section, defaultBody))}</p></header>${deck}</div></section>`;
}

function renderDesignedSection(reference: ExportSectionReference): string {
  const { section, domId } = reference;
  if (section.type !== "transition" && section.type !== "completion") return "";
  const isCompletion = section.type === "completion";
  const className = isCompletion ? "lesson-completion-section" : "lesson-transition-section";
  const kicker = isCompletion ? "Lesson complete" : "Up next";
  const fallbackTitle = getLessonSectionDefinition(section.type).label;
  const fallbackBody = isCompletion
    ? "You have reached the end of this lesson."
    : "Continue when you are ready for the next part of the lesson.";
  return `<section id="${domId}" class="${className}" data-lesson-section data-section-index="${reference.sectionIndex}" data-section-id="${escapeHtml(section.id)}" data-section-type="${section.type}" aria-labelledby="${domId}-title"><div class="designed-section-inner"><p class="section-kicker">${kicker}</p><h2 id="${domId}-title">${escapeHtml(sectionHeading(section, fallbackTitle))}</h2><p>${escapeHtml(sectionBody(section, fallbackBody))}</p></div></section>`;
}

function renderSectionNavigation(sections: readonly ExportSectionReference[]): string {
  if (!sections.length) return "";
  const links = sections.map(({ section, domId }, index) => {
    const label = sectionHeading(section, getLessonSectionDefinition(section.type).label);
    return `<li><a href="#${domId}" data-section-nav-link data-section-index="${index}"${index === 0 ? " aria-current=\"location\"" : ""}><span aria-hidden="true">${String(index + 1).padStart(2, "0")}</span><strong>${escapeHtml(label)}</strong><small data-section-nav-page></small></a></li>`;
  }).join("");
  return `<button type="button" class="lesson-section-nav-toggle" data-section-nav-toggle aria-expanded="true" aria-controls="lesson-section-navigation"><span aria-hidden="true">&#9776;</span><span>Lesson sections</span></button><nav id="lesson-section-navigation" class="lesson-section-navigation" data-section-navigation aria-label="Lesson sections"><div class="lesson-section-navigation-head"><div><strong>Lesson position</strong><span data-section-position>Section 1 of ${sections.length}</span></div><progress data-section-progress max="${sections.length}" value="1" aria-label="Lesson position"></progress></div><ol>${links}</ol></nav>`;
}

function exportWarnings(
  document: LessonDocument,
  graph: ExportSectionGraph,
  bundledWidgetRegistryKeys: readonly string[] = [],
): string[] {
  const warnings: string[] = [...graph.warnings];
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]));
  const renderedBlocks = graph.blocks.map((reference) => reference.block);
  const blockIds = new Set(renderedBlocks.map((block) => block.id));
  const unsafeTitleCovers = graph.sections.filter(({ section }) =>
    section.type === "title" && section.presentation.cover && !resolveHeroCover(section.presentation.cover)).length;
  if (unsafeTitleCovers) warnings.push(`${unsafeTitleCovers} title cover image${unsafeTitleCovers === 1 ? " was" : "s were"} omitted because its source or focal position is unsafe.`);
  let unfinishedSyllabusLinks = 0;
  let unsafeOutcomesImages = 0;
  graph.sections.forEach(({ section }) => {
    if (section.type !== "outcomes") return;
    const presentation = resolveLessonOutcomesPresentation(section.presentation);
    if (presentation.image && !resolveOutcomesImage(presentation.image)) unsafeOutcomesImages += 1;
    unfinishedSyllabusLinks += (presentation.syllabusLinks ?? [])
      .filter((link) => !safeSyllabusLink(link, document.brief.outcomes.length)).length;
  });
  if (unsafeOutcomesImages) warnings.push(`${unsafeOutcomesImages} outcomes image${unsafeOutcomesImages === 1 ? " was" : "s were"} omitted because its source, placement, or alternative text is incomplete.`);
  const unfinishedMedia = renderedBlocks.filter((block) => {
    if (block.kind !== "image" && block.kind !== "video") return false;
    const asset = assets.get(block.assetId);
    if (!asset || asset.status !== "ready") return true;
    if (block.kind === "image") return !safeImageSource(asset.url) || !asset.altTextDraft?.trim();
    if (!safeHttpsUrl(asset.url)) return true;
    return asset.transcriptRequired === true && !asset.transcript?.trim();
  }).length;
  const unfinishedEmbeds = renderedBlocks.filter((block) => block.kind === "iframe" && (!safeHttpsUrl(block.embedUrl) || !block.accessibleTitle.trim())).length;
  const missingEmbedFallbacks = renderedBlocks.filter((block) => block.kind === "iframe" && safeHttpsUrl(block.embedUrl) && !safeHttpsUrl(block.fallbackUrl)).length;
  const unfinishedQuestions = renderedBlocks.filter((block) => block.kind === "question" && !questionCanBeGraded(block)).length;
  let unfinishedButtons = 0;
  let unfinishedBlockInteractions = 0;
  let additionalButtonInteractions = 0;
  renderedBlocks.forEach((block) => {
    const interactions = block.interactions ?? [];
    if (block.kind !== "button") {
      unfinishedBlockInteractions += interactions.filter((interaction) => !interactionCanExport(interaction, blockIds)).length;
      return;
    }
    const interaction = firstClickInteraction(block);
    additionalButtonInteractions += Math.max(0, interactions.length - (interaction ? 1 : 0));
    if (!interaction) { unfinishedButtons += 1; return; }
    if (!interactionCanExport(interaction, blockIds)) unfinishedButtons += 1;
  });
  if (unfinishedMedia) warnings.push(`${unfinishedMedia} media block${unfinishedMedia === 1 ? " is" : "s are"} unfinished.`);
  if (unfinishedEmbeds) warnings.push(`${unfinishedEmbeds} embed block${unfinishedEmbeds === 1 ? " is" : "s are"} missing a secure source or accessible title.`);
  if (missingEmbedFallbacks) warnings.push(`${missingEmbedFallbacks} embed block${missingEmbedFallbacks === 1 ? " has" : "s have"} no external fallback page.`);
  if (unfinishedQuestions) warnings.push(`${unfinishedQuestions} question block${unfinishedQuestions === 1 ? " is" : "s are"} not ready for learner checking.`);
  if (unfinishedSyllabusLinks) warnings.push(`${unfinishedSyllabusLinks} syllabus link${unfinishedSyllabusLinks === 1 ? " is" : "s are"} incomplete or unsafe and will be omitted.`);
  if (unfinishedButtons) warnings.push(`${unfinishedButtons} button block${unfinishedButtons === 1 ? " has" : "s have"} no usable click action.`);
  if (unfinishedBlockInteractions) warnings.push(`${unfinishedBlockInteractions} block interaction${unfinishedBlockInteractions === 1 ? " is" : "s are"} incomplete or unsafe and will be disabled.`);
  if (additionalButtonInteractions) warnings.push(`${additionalButtonInteractions} additional button interaction${additionalButtonInteractions === 1 ? " cannot" : "s cannot"} be represented because a button uses one primary click action.`);
  const exportableWidgets = getLessonExportableWidgets(document);
  const unavailableWidgets = document.widgets.length - exportableWidgets.length;
  const bundledKeys = new Set(bundledWidgetRegistryKeys);
  const companionWidgets = exportableWidgets.filter((widget) => !bundledKeys.has(widget.registryKey));
  if (unavailableWidgets) warnings.push(`${unavailableWidgets} widget${unavailableWidgets === 1 ? " is" : "s are"} not registered for secure learner export and will be omitted.`);
  if (companionWidgets.length) warnings.push("Widget companion files are not included in this single-file export. Use the web lesson package to publish working lesson tools.");
  return warnings;
}

export function lessonHtmlDownloadName(document: LessonDocument): string {
  return `${slug(document.title)}.html`;
}

export function createLessonHtmlExport(
  document: LessonDocument,
  options: LessonHtmlExportOptions = {},
): LessonHtmlExport {
  const presetId = getLessonThemePresetId(document.theme);
  const preset = getLessonThemePreset(presetId);
  const assets = new Map(document.assets.map((asset) => [asset.id, asset]));
  const graph = resolveExportSectionGraph(document);
  const targetDomIds = new Map<string, string>();
  graph.blocks.forEach(({ block, globalIndex }) => {
    if (!targetDomIds.has(block.id)) targetDomIds.set(block.id, `bw-block-${globalIndex + 1}`);
  });
  const sectionHtml = graph.sections.map((reference, index) => {
    const nextSectionId = graph.sections[index + 1]?.domId;
    if (reference.section.type === "title") return renderTitleSection(reference, document, preset.label, nextSectionId);
    if (reference.section.type === "outcomes") return renderOutcomesSection(reference, document);
    if (reference.section.type === "content" || reference.section.type === "practice" || reference.section.type === "recap") {
      return renderBlockSection(reference, assets, targetDomIds);
    }
    return renderDesignedSection(reference);
  }).join("\n");
  const sectionNavigation = renderSectionNavigation(graph.sections);
  const bundledWidgetKeys = new Set(options.bundledWidgetRegistryKeys ?? []);
  const exportableWidgets = getLessonExportableWidgets(document)
    .filter((widget) => bundledWidgetKeys.has(widget.registryKey));
  const widgetTray = renderWidgetTray(exportableWidgets);
  const htmlStyle = HTML_STYLE
    + EXPORT_THEME_BLOCK_TOKEN_STYLE
    + EXPORT_BLOCK_PRESENTATION_STYLE
    + (exportableWidgets.length ? WIDGET_STYLE : "");
  const htmlScript = HTML_SCRIPT + (exportableWidgets.length ? WIDGET_SCRIPT : "");
  const warnings = exportWarnings(document, graph, options.bundledWidgetRegistryKeys);
  const imageOrigins = new Set<string>();
  const mediaOrigins = new Set<string>();
  const frameOrigins = new Set<string>();
  const addImageSource = (source?: string) => {
    const safeSource = safeImageSource(source);
    if (!safeSource) return;
    if (isEmbeddedImageSource(safeSource)) imageOrigins.add("data:");
    else imageOrigins.add(new URL(safeSource).origin);
  };
  graph.sections.forEach(({ section }) => {
    if (section.type === "title") addImageSource(resolveHeroCover(section.presentation.cover)?.url);
    if (section.type === "outcomes") addImageSource(resolveOutcomesImage(section.presentation.image)?.url);
  });
  graph.blocks.forEach(({ block }) => {
    if (block.kind === "image") {
      const asset = assets.get(block.assetId);
      if (asset?.status === "ready" && asset.altTextDraft?.trim()) addImageSource(asset.url);
    }
    if (block.kind === "video") {
      const asset = assets.get(block.assetId);
      const source = asset?.status === "ready" ? safeHttpsUrl(asset.url) : undefined;
      if (source) mediaOrigins.add(new URL(source).origin);
    }
    if (block.kind === "iframe") {
      const source = block.accessibleTitle.trim() ? safeHttpsUrl(block.embedUrl) : undefined;
      if (source) frameOrigins.add(new URL(source).origin);
    }
  });
  if (exportableWidgets.length) frameOrigins.add("'self'");
  const sources = (origins: Set<string>) => origins.size ? [...origins].sort().join(" ") : "'none'";
  const styleHash = exportableWidgets.length
    ? "ONvJufFTKjZ/z44pble4xSnxMs9RVXfwSYPfF9uYxR4="
    : "QNV7NUtASO9JCw+o50aLCZ+JgWbN+G7GeL/9jBfT7fs=";
  const scriptHash = exportableWidgets.length
    ? "XFZmRMASodPhbiAvEC3S4QorcC2BcW9UCczJfjnzDfg="
    : "cOFtM96QcBhgY4IMGJjI/luGIe+dXbN2IwN+05Vto0o=";
  const csp = `default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'sha256-${scriptHash}'; script-src-attr 'none'; style-src 'sha256-${styleHash}'; style-src-attr 'none'; img-src ${sources(imageOrigins)}; media-src ${sources(mediaOrigins)}; frame-src ${sources(frameOrigins)}; connect-src 'none'; font-src 'none'; form-action 'none'`;
  const firstSectionId = graph.sections[0]?.domId ?? "lesson-content";
  const progressMax = Math.max(1, graph.sections.length);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="generator" content="Blockwise ${escapeHtml(document.schemaVersion)}">
<title>${escapeHtml(document.title)}</title>
<style>${htmlStyle}</style>
</head>
<body class="theme-${presetId}${exportableWidgets.length ? " has-learner-widgets" : ""}">
<a class="skip-link" href="#${firstSectionId}">Skip to lesson</a>
<div class="reading-progress" aria-hidden="true"><progress id="reading-progress-bar" max="${progressMax}" value="1"></progress></div>
${sectionNavigation}
<noscript><p class="no-script-note">Paced pages are expanded below. Interactive questions, focus controls, and lesson tools require JavaScript.</p></noscript>
<main id="lesson-content" class="lesson-main" data-lesson-root><p id="focus-status" class="sr-only" role="status" aria-live="polite" aria-atomic="true"></p>${sectionHtml}</main>${widgetTray}
<dialog id="lesson-modal" class="lesson-modal" data-lesson-modal aria-labelledby="lesson-modal-title"><header class="lesson-modal-head"><h2 id="lesson-modal-title" data-modal-title>Lesson detail</h2><button type="button" class="lesson-modal-close" data-modal-close>Close</button></header><div class="lesson-modal-content" data-modal-content></div></dialog>
<footer class="lesson-footer">Created with Blockwise &middot; learner lesson export</footer>
<script>${htmlScript}</script>
</body>
</html>`;
  return { filename: lessonHtmlDownloadName(document), html, warnings };
}

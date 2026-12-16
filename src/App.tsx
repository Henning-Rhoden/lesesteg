import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, ChevronDown, Globe2, Languages, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useLanguage, type LanguageSetting } from "./i18n";

const downloadPath = "./downloads/Lesesteg-Chrome-Extension.zip";

function LensMark({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="12.5" />
      <path d="M6.4 14.1h23.2M6.4 21.9h23.2M18 5.6c3.4 3.4 5.1 7.5 5.1 12.4s-1.7 9-5.1 12.4c-3.4-3.4-5.1-7.5-5.1-12.4S14.6 9 18 5.6Z" />
      <path d="m27.2 27.2 7.1 7.1" />
    </svg>
  );
}

function App() {
  const [translated, setTranslated] = useState(false);
  const { t, setting, setLanguage } = useLanguage();

  return (
    <MotionConfig reducedMotion="user">
      <main>
        <section className="hero" id="start">
          <motion.img
            className="hero-image"
            src="./images/lesesteg-reading-context.jpg"
            alt={t("heroImageAlt")}
            initial={{ scale: 1.045 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
          />
          <div className="hero-scrim" />

          <header className="site-header">
            <a className="header-brand" href="#start" aria-label={t("headerHomeAria")}>
              <span className="header-mark">
                <LensMark />
              </span>
              <span>Lesesteg</span>
            </a>
            <nav className="main-nav" aria-label={t("mainNavAria")}>
              <a href="#demo">{t("navHowItWorks")}</a>
              <a href="./privacy.html">{t("navPrivacy")}</a>
            </nav>
            <label className="language-control">
              <select
                value={setting}
                onChange={(event) => setLanguage(event.target.value as LanguageSetting)}
                aria-label={t("languageLabel")}
              >
                <option value="auto">{t("languageAuto")}</option>
                <option value="de">{t("languageGerman")}</option>
                <option value="en">{t("languageEnglish")}</option>
              </select>
            </label>
            <a className="nav-download" href={downloadPath} download aria-label={t("navDownload")}>
              <span>{t("navDownload")}</span>
              <ArrowDownToLine size={15} strokeWidth={1.8} />
            </a>
          </header>

          <div className="hero-content">
            <motion.div
              className="hero-copy"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.78, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            >
              <h1 className="hero-brand">
                Lesesteg<span className="brand-period">.</span>
              </h1>
              <p className="hero-headline">{t("heroHeadline")}</p>
              <p className="hero-description">{t("heroDescription")}</p>
              <div className="hero-actions">
                <a className="primary-cta" href={downloadPath} download>
                  <span>{t("heroDownload")}</span>
                  <ArrowUpRight size={16} strokeWidth={1.8} />
                </a>
                <a className="secondary-cta" href="#demo">
                  {t("heroExample")} <ArrowRight size={15} strokeWidth={1.6} />
                </a>
              </div>
            </motion.div>
          </div>

          <a className="scroll-cue" href="#demo" aria-label={t("scrollCueAria")}>
            <span>{t("scrollCue")}</span>
            <ChevronDown size={15} strokeWidth={1.5} />
          </a>
        </section>

        <section className="demo-section section-wrap" id="demo">
          <motion.div
            className="section-intro"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="eyebrow">{t("demoEyebrow")}</p>
            <h2>{t("demoTitle")}</h2>
            <p>{t("demoIntro")}</p>
          </motion.div>

          <motion.div
            className="demo-stage"
            initial={{ opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="demo-window-bar">
              <div className="window-controls" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
              <div className="address-bar">
                <span className="lock-dot" /> {t("addressBar")}
              </div>
              <span className="demo-window-label">{t("demoWindowLabel")}</span>
            </div>
            <div className="demo-feed">
              <aside className="feed-rail" aria-hidden="true">
                <span className="feed-logo">s.</span>
                <span className="rail-dot active" />
                <span className="rail-dot" />
                <span className="rail-dot" />
                <span className="rail-dot" />
              </aside>
              <article className="demo-post">
                <div className="post-heading">
                  <div className="avatar">M</div>
                  <div>
                    <p className="post-name">
                      María López <span className="verified">✓</span>
                    </p>
                    <p className="post-handle">{t("postHandle")}</p>
                  </div>
                  <span className="post-menu" aria-hidden="true">
                    ···
                  </span>
                </div>
                <p className="post-copy" lang="es">
                  La verdad es que viajar te cambia la forma de ver el mundo. Cada lugar tiene algo nuevo que enseñarte.
                </p>
                <div className="demo-translation-row">
                  <div className="translation-line" aria-live="polite">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={translated ? "translated" : "prompt"}
                        initial={{ opacity: 0, y: 7 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.22 }}
                      >
                        {translated ? t("translationResult") : t("translationPrompt")}
                      </motion.p>
                    </AnimatePresence>
                    <span className="translation-label">{t("translationLabel")}</span>
                  </div>
                  <button
                    className={`demo-badge ${translated ? "is-translated" : ""}`}
                    type="button"
                    onClick={() => setTranslated((value) => !value)}
                    aria-pressed={translated}
                  >
                    <span className="badge-languages">{t("badgeLanguages")}</span>
                    <span className="badge-action">{translated ? t("badgeOriginal") : t("badgeTranslate")}</span>
                  </button>
                </div>
                <div className="post-actions" aria-hidden="true">
                  <span>
                    <i className="reply-icon" /> 12
                  </span>
                  <span>
                    <i className="repost-icon" /> 8
                  </span>
                  <span>
                    <i className="heart-icon" /> 46
                  </span>
                  <span>
                    <i className="share-icon" />
                  </span>
                </div>
              </article>
              <aside className="feed-side-note">
                <p className="side-note-number">{t("sideNoteNumber")}</p>
                <p>{t("sideNoteDetected")}</p>
                <strong>{t("sideNoteLanguage")}</strong>
                <span>{t("sideNoteConfidence")}</span>
              </aside>
            </div>
          </motion.div>
        </section>

        <section className="privacy-section" id="datenschutz">
          <div className="privacy-inner">
            <motion.div
              className="privacy-symbol"
              initial={{ scale: 0.86, opacity: 0 }}
              whileInView={{ scale: 1, opacity: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            >
              <ShieldCheck size={31} strokeWidth={1.2} />
            </motion.div>
            <div className="privacy-copy">
              <p className="eyebrow">{t("privacyEyebrow")}</p>
              <h2>{t("privacyTitle")}</h2>
              <p>{t("privacyText")}</p>
            </div>
            <div className="privacy-wordmark" aria-hidden="true">
              {t("privacyWordmarkLine1")}
              <br />
              {t("privacyWordmarkLine2")}
            </div>
          </div>
        </section>

        <section className="details-section section-wrap" id="details">
          <div className="details-intro">
            <p className="eyebrow">{t("detailsEyebrow")}</p>
            <h2>{t("detailsTitle")}</h2>
            <p>{t("detailsIntro")}</p>
          </div>
          <div className="detail-list">
            <article className="detail-item">
              <span className="detail-index">01</span>
              <div className="detail-icon">
                <Languages size={19} strokeWidth={1.5} />
              </div>
              <div>
                <h3>{t("detail1Title")}</h3>
                <p>{t("detail1Text")}</p>
              </div>
              <span className="detail-state">{t("detail1State")}</span>
            </article>
            <article className="detail-item">
              <span className="detail-index">02</span>
              <div className="detail-icon">
                <Globe2 size={19} strokeWidth={1.5} />
              </div>
              <div>
                <h3>{t("detail2Title")}</h3>
                <p>{t("detail2Text")}</p>
              </div>
              <span className="detail-state">{t("detail2State")}</span>
            </article>
            <article className="detail-item">
              <span className="detail-index">03</span>
              <div className="detail-icon detail-shortcut">Alt+T</div>
              <div>
                <h3>{t("detail3Title")}</h3>
                <p>{t("detail3Text")}</p>
              </div>
              <span className="detail-state">{t("detail3State")}</span>
            </article>
          </div>
        </section>

        <section className="install-section" id="installieren">
          <div className="install-inner">
            <div className="install-heading">
              <p className="eyebrow">{t("installEyebrow")}</p>
              <h2>{t("installTitle")}</h2>
            </div>
            <div className="install-steps">
              <div className="install-step">
                <span>01</span>
                <p>{t("installStep1")}</p>
              </div>
              <div className="install-step">
                <span>02</span>
                <p>
                  {t("installStep2Prefix")} <code>chrome://extensions</code> {t("installStep2Or")}{" "}
                  <code>edge://extensions</code> {t("installStep2Suffix")}
                </p>
              </div>
              <div className="install-step">
                <span>03</span>
                <p>{t("installStep3")}</p>
              </div>
            </div>
            <a className="install-cta" href={downloadPath} download>
              <span>{t("installCta")}</span>
              <ArrowDownToLine size={16} strokeWidth={1.8} />
            </a>
            <p className="install-note">{t("installNote")}</p>
          </div>
        </section>

        <footer className="site-footer">
          <a className="footer-brand" href="#start">
            <span className="footer-mark">
              <LensMark />
            </span>
            Lesesteg
          </a>
          <p>{t("footerCopyright")}</p>
          <div className="footer-links">
            <a href="./about.html">{t("footerAbout")}</a>
            <a className="footer-top" href="#start">
              {t("footerTop")} <ArrowUpRight size={14} />
            </a>
          </div>
        </footer>
      </main>
    </MotionConfig>
  );
}

export default App;

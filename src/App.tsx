import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ArrowDownToLine, ArrowRight, ArrowUpRight, ChevronDown, Globe2, Languages, ShieldCheck } from "lucide-react";
import { useState } from "react";

const downloadPath = "./downloads/LingoLens-Chrome-Extension.zip";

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

  return (
    <MotionConfig reducedMotion="user">
      <main>
        <section className="hero" id="start">
          <motion.img
            className="hero-image"
            src="./images/lingolens-reading-context.jpg"
            alt="Ein Laptop mit einem mehrsprachigen Feed auf einem ruhigen Schreibtisch"
            initial={{ scale: 1.045 }}
            animate={{ scale: 1 }}
            transition={{ duration: 1.35, ease: [0.22, 1, 0.36, 1] }}
          />
          <div className="hero-scrim" />

          <header className="site-header">
            <a className="header-brand" href="#start" aria-label="LingoLens Startseite">
              <span className="header-mark">
                <LensMark />
              </span>
              <span>LingoLens</span>
            </a>
            <nav className="main-nav" aria-label="Hauptnavigation">
              <a href="#demo">So funktioniert's</a>
              <a href="#datenschutz">Datenschutz</a>
            </nav>
            <a className="nav-download" href={downloadPath} download>
              <span>Für Chrome laden</span>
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
                LingoLens<span className="brand-period">.</span>
              </h1>
              <p className="hero-headline">Versteh jeden Feed.</p>
              <p className="hero-description">
                Fremdsprachige Posts werden mit einem Hover verständlich. Direkt dort, wo du liest.
              </p>
              <div className="hero-actions">
                <a className="primary-cta" href={downloadPath} download>
                  <span>Extension herunterladen</span>
                  <ArrowUpRight size={16} strokeWidth={1.8} />
                </a>
                <a className="secondary-cta" href="#demo">
                  Beispiel ansehen <ArrowRight size={15} strokeWidth={1.6} />
                </a>
              </div>
            </motion.div>
          </div>

          <a className="scroll-cue" href="#demo" aria-label="Weiter zum Beispiel">
            <span>WEITERLESEN</span>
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
            <p className="eyebrow">01 / IM LESEFLUSS</p>
            <h2>Ein Hover. Und du bist wieder mittendrin.</h2>
            <p>Kein Tabwechsel, kein Kopieren. Die Übersetzung erscheint direkt unter dem Original.</p>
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
                <span className="lock-dot" /> social.example / feed
              </div>
              <span className="demo-window-label">INTERAKTIVES BEISPIEL</span>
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
                    <p className="post-handle">@marialopez · vor 4 Min.</p>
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
                        {translated
                          ? "Es stimmt wirklich: Reisen verändert die Art, wie du die Welt siehst. Jeder Ort hat etwas Neues zu erzählen."
                          : "Die Übersetzung erscheint hier, direkt unter dem Original."}
                      </motion.p>
                    </AnimatePresence>
                    <span className="translation-label">LINGOLENS · ES → DE</span>
                  </div>
                  <button
                    className={`demo-badge ${translated ? "is-translated" : ""}`}
                    type="button"
                    onClick={() => setTranslated((value) => !value)}
                    aria-pressed={translated}
                  >
                    <span className="badge-languages">
                      ES <i>→</i> DE
                    </span>
                    <span className="badge-action">{translated ? "Original" : "Übersetzen"}</span>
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
                <p className="side-note-number">01</p>
                <p>Erkannt</p>
                <strong>Spanisch</strong>
                <span>Sprache mit hoher Sicherheit erkannt.</span>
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
              <p className="eyebrow">02 / PRIVAT BLEIBEN</p>
              <h2>Deine Texte. Deine Entscheidung.</h2>
              <p>
                Standardmäßig nutzt LingoLens lokale Chrome-Modelle. Den optionalen DeepL-Fallback aktivierst du selbst;
                vor jeder Übertragung bestätigst du ausdrücklich den Versand des jeweiligen Textes.
              </p>
            </div>
            <div className="privacy-wordmark" aria-hidden="true">
              ON
              <br />
              DEVICE
            </div>
          </div>
        </section>

        <section className="details-section section-wrap" id="details">
          <div className="details-intro">
            <p className="eyebrow">03 / KLEINER HELFER, GROSSE WELT</p>
            <h2>Gemacht für den Moment, in dem du weiterlesen willst.</h2>
            <p>Du bestimmst, was übersetzt wird. LingoLens hält sich sonst im Hintergrund.</p>
          </div>
          <div className="detail-list">
            <article className="detail-item">
              <span className="detail-index">01</span>
              <div className="detail-icon">
                <Languages size={19} strokeWidth={1.5} />
              </div>
              <div>
                <h3>Erkennt – mit Vorbehalt</h3>
                <p>
                  Chrome-Spracherkennung mit Schwelle; bei Bedarf eine einfache lokale Heuristik. Codebereiche und
                  Eingabefelder werden möglichst ausgelassen.
                </p>
              </div>
              <span className="detail-state">ON-DEVICE AI</span>
            </article>
            <article className="detail-item">
              <span className="detail-index">02</span>
              <div className="detail-icon">
                <Globe2 size={19} strokeWidth={1.5} />
              </div>
              <div>
                <h3>Passt sich deinem Alltag an</h3>
                <p>
                  Systemsprache oder feste Zielsprache. Websites lassen sich pausieren oder auf eine Freigabeliste
                  setzen.
                </p>
              </div>
              <span className="detail-state">DEIN TAKT</span>
            </article>
            <article className="detail-item">
              <span className="detail-index">03</span>
              <div className="detail-icon detail-shortcut">⌥T</div>
              <div>
                <h3>Auch für markierte Passagen</h3>
                <p>
                  Text auswählen und mit Alt+T das Übersetzungsfenster öffnen. Das Kürzel kannst du in Chrome ändern;
                  seine Verfügbarkeit hängt vom System ab.
                </p>
              </div>
              <span className="detail-state">DEIN KÜRZEL</span>
            </article>
          </div>
        </section>

        <section className="install-section" id="installieren">
          <div className="install-inner">
            <div className="install-heading">
              <p className="eyebrow">04 / IN ZWEI MINUTEN BEREIT</p>
              <h2>Einmal hinzufügen. Beim Lesen unterstützen.</h2>
            </div>
            <div className="install-steps">
              <div className="install-step">
                <span>01</span>
                <p>Lade das ZIP herunter und entpacke den Ordner.</p>
              </div>
              <div className="install-step">
                <span>02</span>
                <p>
                  Öffne <code>chrome://extensions</code> und aktiviere den Entwicklermodus.
                </p>
              </div>
              <div className="install-step">
                <span>03</span>
                <p>Wähle „Entpackte Erweiterung laden“ und öffne den entpackten Ordner.</p>
              </div>
            </div>
            <a className="install-cta" href={downloadPath} download>
              <span>Extension herunterladen</span>
              <ArrowDownToLine size={16} strokeWidth={1.8} />
            </a>
            <p className="install-note">
              Für Chrome Desktop. Die integrierten Modelle werden bei Bedarf von Chrome geladen. Optional: DeepL mit
              eigenem API-Schlüssel.
            </p>
          </div>
        </section>

        <footer className="site-footer">
          <a className="footer-brand" href="#start">
            <span className="footer-mark">
              <LensMark />
            </span>
            LingoLens
          </a>
          <p>© 2026 Henning Rhoden (Henne) · GPLv3</p>
          <div className="footer-links">
            <a href="./about.html">Über & Datenschutz</a>
            <a className="footer-top" href="#start">
              Nach oben <ArrowUpRight size={14} />
            </a>
          </div>
        </footer>
      </main>
    </MotionConfig>
  );
}

export default App;

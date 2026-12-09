<div align="center">
  <h1>UNIFY</h1>
  <p><strong>Lanceur de jeux PC minimaliste et ultra-rapide, optimiseur temps réel et studio de replay GPU.</strong></p>
</div>

---

## Fonctionnalités

- **Bibliothèque unifiée** — Détecte automatiquement les jeux installés sur **Steam**, **Epic Games**, **Riot Games**, **Battle.net**, **Ubisoft Connect**, **EA App**, **GOG Galaxy**, **Xbox / Microsoft Store**, ainsi que des jeux `.exe` locaux.
- **UNIFY HyperBoost** — Optimiseur de performances Windows en temps réel (compatible anti-cheat) :
  - Gouverneur CPU dynamique **ProBalance** et confinement d'arrière-plan **EcoQoS** (Windows 11)
  - Affinité hybride **P-Cores / CCD0**
  - Timer haute résolution **0,50 ms** et plan d'alimentation Hautes performances
  - **DirectFlip**, GPU dédié forcé et **Smart RAM Guard**
  - Presets **Balanced**, **Competitive**, **Extreme**, profils par jeu et nettoyeur de cache de shaders
- **Replay GPU & Auto-Clip** — Tampon de replay continu accéléré matériellement (**NVENC / QSV / AMF**, `H.264`, `HEVC`, `AV1`) :
  - Notifications en jeu (overlay click-through)
  - Auto-Clip sur succès Steam, **CS2** et **Dota 2** (GSI), **League of Legends** (Live Client API) et OCR Windows (WinRT)
  - Audio du jeu + micro débruité, lecteur vidéo avec marqueurs et découpe, partage par webhook Discord
- **Statistiques & Wrapped mensuel** — Heatmap de 52 semaines, jauge hebdomadaire, détail par jeu, habitudes horaires, stockage et récap mensuel.
- **Discord Rich Presence** — Jeu en cours et durée de session via l'IPC local de Discord.
- **Interface bilingue** — Français et English (**Paramètres → Système**).

---

## Stack technique

- **Shell & backend** : [Tauri v2](https://v2.tauri.app/) + **Rust** (API Win32 via `windows`, `sysinfo`, `reqwest`, IPC Discord, OCR WinRT)
- **Frontend** : **React 18**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Lucide Icons**

---

## Compiler depuis les sources

### Prérequis
- **Node.js** 18+
- Chaîne d'outils **Rust** (`rustup`)
- **Windows 10 / 11** (WebView2 + MSVC Build Tools), **macOS** ou **Linux** (`webkit2gtk-4.1`, `gtk3`, `librsvg`, `libayatana-appindicator`)

### Outils Linux (tous optionnels)
- `ffmpeg` (session X11 / XWayland) — replay et clips, `pactl` (PulseAudio/PipeWire) — audio système et micro
- `grim` (Wayland) / `spectacle` / `gnome-screenshot` — captures d'écran ; `wl-copy` ou `xclip` — presse-papiers
- `tesseract` — OCR de l'Auto-Clip ; `xdotool` ou `xprop` — détection du jeu au premier plan
- `powerprofilesctl` — profil de performance HyperBoost ; Heroic Games Launcher — bibliothèques Epic et GOG ; `umu-run` / `wine` — jeux `.exe` personnalisés

### Application
```bash
npm install
npm run tauri dev      # Développement
npm run tauri build    # Build de production (src-tauri/target/release/UNIFY.exe)
```

---

Fork personnel basé sur le projet Kuro de blasteur1916. Aucune mise à jour automatique : les versions se compilent à la main.

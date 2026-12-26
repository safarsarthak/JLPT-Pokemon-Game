# PokéDrive — JLPT World

A Vite + Three.js starter project for the PokéDrive game.

## Run locally

1. Install Node.js 20 or later.
2. Open this folder in a terminal.
3. Run:

   ```bash
   npm install
   npm run dev
   ```

4. Open the local URL printed by Vite.

## Deploy to GitHub Pages

This repository includes `.github/workflows/deploy.yml`.

1. Upload/extract the contents of this project into the root of your GitHub repository.
2. Commit the files to the `main` branch.
3. In GitHub, open **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **GitHub Actions**.
5. Open the **Actions** tab and wait for `Deploy PokéDrive to GitHub Pages` to finish.
6. Your game will be published at `https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`.

Do not choose the old “Deploy from a branch” option for this Vite setup.

## Connect the JLPT levels

Open `src/pokedrive.js` and edit the `LEVEL_URLS` object near the top. Replace the example hash URLs with the real destinations used by your JLPT app.

```js
const LEVEL_URLS = {
  N5: 'https://YOUR-USERNAME.github.io/JLPT/REAL-N5-ROUTE',
  N4: 'https://YOUR-USERNAME.github.io/JLPT/REAL-N4-ROUTE',
  N3: 'https://YOUR-USERNAME.github.io/JLPT/REAL-N3-ROUTE',
  N2: 'https://YOUR-USERNAME.github.io/JLPT/REAL-N2-ROUTE',
  N1: 'https://YOUR-USERNAME.github.io/JLPT/REAL-N1-ROUTE',
};
```

The current `#n5`, `#n4`, etc. values are placeholders, not verified routes. If the current JLPT app is a single-page app without separate level routes, use its actual supported navigation mechanism instead.

## Important

- This is a starter implementation, not a finished production game.
- The game currently uses procedural primitive geometry for the jeep, buildings and statue landmarks.
- Test on desktop first; the keyboard controls are the primary input.
- Three.js and Vite are installed from npm during the GitHub Actions build. Do not upload `node_modules` or `dist`.

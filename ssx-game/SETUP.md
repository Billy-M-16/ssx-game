# Setting up the SSX game (about 20 minutes, one time only)

There are two parts:

1. **GitHub Pages** hosts the website, so students get a link. After this step the game already works in **Demo mode** (tabs on one computer), which is handy for trying it out.
2. **Firebase** (free, from Google) connects everyone's screens live, so the class can play on their own devices.

You don't need to install anything. Everything is done in a web browser.

---

## Trying it first (no setup)

**Unzip the folder first** (right-click the zip → *Extract All*). Then double-click `teacher.html`, create a game, and click **Open a student tab**. That's Demo mode. It works on one computer only.

---

## Part 1: Put the game on GitHub Pages

1. Sign in at **github.com** and click **New** (top left) to create a repository.
   - Name: `ssx-game` (or anything you like)
   - Set it to **Public** (GitHub Pages is free for public repositories)
   - Click **Create repository**
2. On the new, empty repository page, click **uploading an existing file**.
3. Unzip the game folder on your computer. Drag **everything inside it** (`index.html`, `teacher.html`, `student.html`, `config.js`, and the rest) into the upload box. Click **Commit changes**.
   - Check that `index.html` is at the top level of the repository, not inside another folder.
4. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
5. Wait 1–2 minutes and refresh. Your site address appears at the top, something like
   `https://YOUR-USERNAME.github.io/ssx-game/`

Open it. You'll see a yellow "Demo mode" note. You can test the whole game now: open the teacher page, create a game, then click **Open a student tab**.

---

## Part 2: Connect Firebase so students can play on their own devices

### 2a. Create the project
1. Go to **console.firebase.google.com** and sign in with any Google account (a personal one is fine; students do **not** need Google accounts).
2. Click **Create a project**. Name it `ssx-game`. You can turn **off** Google Analytics. Click **Create**.

### 2b. Turn on the database
1. In the left menu: **Build → Realtime Database → Create Database**.
2. Location: **Singapore (asia-southeast1)** is closest to NZ.
3. Choose **Start in locked mode** → **Enable**.
4. Open the **Rules** tab. Delete everything there, paste in the entire contents of `database.rules.json` from this folder, and click **Publish**.
   These rules are the anti-cheat. Students can only *send* orders, predictions and journal notes. Only the teacher's screen can change prices or anyone's cash, and orders are refused once the timer runs out.

### 2c. Turn on anonymous sign-in
1. **Build → Authentication → Get started**.
2. **Sign-in method** tab → **Anonymous** → switch **Enable** on → **Save**.
3. **Settings** tab → **Authorized domains** → **Add domain** → type `YOUR-USERNAME.github.io` → **Add**.

### 2d. Copy your settings into the game
1. Click the **gear icon → Project settings**. Scroll to **Your apps** and click the **`</>`** (Web) button.
2. App nickname: `ssx`. Leave Firebase Hosting **unticked**. Click **Register app**.
3. You'll see some code containing `const firebaseConfig = { ... }`. Copy just the part from `{` to `}`. Check that it includes a `databaseURL` line (if not, finish step 2b first, then come back here).
4. In your GitHub repository, open `config.js`, click the **pencil (Edit)** icon, and replace `null` so it reads:

```js
window.SSX_FIREBASE_CONFIG = {
  apiKey: "…",
  authDomain: "…",
  databaseURL: "…",
  projectId: "…",
  storageBucket: "…",
  messagingSenderId: "…",
  appId: "…"
};
```

5. Click **Commit changes**. Wait a minute for GitHub Pages to update.

Open your site again. The Demo mode note should be gone, and the teacher page shows **Live**. 🎉

> These Firebase settings are safe to have in a public repository. They only identify your project. The database rules above are what keep it secure.

---

## Running a game

1. Open `…/teacher.html` on the projector computer and click **Create game**.
2. Students go to `…/student.html` (or scan the QR code), type the 5-letter code, their first name, last initial and a 4-digit PIN.
3. Click **Open round 1**. Each round has three steps: **news → timed trading → reveal + discussion**.
4. Your **resume key** lets you continue a multi-lesson game on a different computer. The same computer remembers games automatically.
5. If a student switches device, they choose **Rejoin** and use the same name and PIN.
6. At the end, click **Download results (CSV)** for your records. If you used the Deep teaching setting, this includes students' trade journal entries.

**Testing tip:** to try teacher and student screens on one computer with Firebase on, open the student page in a private/incognito window.

## Free plan limits

Firebase's free *Spark* plan allows 100 devices connected at the same time and far more data than a class uses. That covers a class of 30 easily, or a couple of classes playing at once.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Could not connect" on the teacher page | Check `config.js` (commas and quotes), and that Anonymous sign-in is enabled. |
| `auth/unauthorized-domain` in the browser console | Add your `github.io` domain under Authentication → Settings → Authorized domains. |
| `PERMISSION_DENIED` | Re-paste `database.rules.json` into Realtime Database → Rules and click Publish. |
| Students stuck on "Hang tight…" | The teacher screen must be open: it lets students in. |
| School network blocks it | Ask IT to allow `*.firebaseio.com`, `*.firebasedatabase.app`, `www.gstatic.com`, `identitytoolkit.googleapis.com` and `securetoken.googleapis.com`. |

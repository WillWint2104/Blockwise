# Publishing learner lessons with GitHub Pages

Blockwise keeps authoring and publishing separate. The Vinext application is the private authoring workspace; GitHub Pages receives only reviewed learner files from `published/`. Browser exports are downloads, so an author deliberately places each approved export in the repository before it can go live.

## Published-file contract

Every lesson has a stable, lowercase URL slug:

```text
published/
  index.html
  lessons/
    gradient-and-change/
      index.html
      blockwise-package.json
      assets/       optional companion media
      widgets/      optional packaged widgets
```

- `published/index.html` is the small learner-site landing page.
- `published/lessons/<lesson-slug>/index.html` must be a generated Blockwise web lesson export. The validator checks its generator marker, restrictive Content Security Policy, matching inline style/script hashes, doctype, and Pages-safe links.
- `blockwise-package.json` is generated with the ZIP. It must report `ready` status and its exact payload list must match the files in the lesson folder. Draft packages deliberately fail the public validator.
- A lesson slug uses lowercase letters, numbers, and hyphens. Once a public link has been shared, keep that folder name stable.
- Optional files must remain inside that lesson folder and use relative paths. Do not use paths beginning with `/`; a project Pages site is hosted below `/Blockwise/`.
- Never place lesson JSON, source files, environment files, credentials, private keys, student responses, or analytics data in `published/`.
- Repository safety limits are 50 MB per file and 500 MB in total. Optimise large video externally and use a reviewed HTTPS video source instead of committing it.

The `published/` folder is intentionally not generated during the application build. This prevents the authoring interface, local drafts, and unfinished lessons from becoming public accidentally.

## Publish a lesson

1. In Blockwise, review the lesson in Preview and resolve every readiness warning.
2. Open **File**, choose **Publish web lesson**, review the readiness report, and download the web package. Keep the JSON authoring copy separately.
3. Create `published/lessons/<lesson-slug>/` in this repository.
4. Extract the downloaded ZIP into that folder. Keep `index.html`, `blockwise-package.json`, and companion folders together exactly as packaged. A blocked lesson can be downloaded as `<lesson-slug>-draft.zip` for private testing, but must not be copied into `published/`.
5. Run `corepack pnpm validate:published` from the repository root.
6. For a local browser check, serve the repository over HTTP with `py -m http.server 4173 --directory published`, then open `http://127.0.0.1:4173/lessons/<lesson-slug>/`. Do not open `index.html` directly from disk: browser `file:` security rules can block packaged widgets.
7. Commit the new lesson folder and push it to `main` through the normal review process.
8. The **Publish learner lessons** workflow validates and deploys only `published/`. Its deployment summary contains the live Pages URL.

For this repository, a lesson is then available at:

```text
https://willwint2104.github.io/Blockwise/lessons/<lesson-slug>/
```

Use that direct URL in a YouTube description, QR code, message, or learning resource. GitHub repository **Settings → Pages → Build and deployment → Source** must be set to **GitHub Actions** once. Pages publication is public unless the repository’s GitHub plan and organisation settings provide access controls.

## Update, withdraw, or roll back

- To update a lesson without breaking shared links, replace its `index.html` and companion files in the same slug folder, validate, review, and merge.
- To withdraw a link, remove only that exact lesson folder in a reviewed change. Existing deployments can be restored by reverting the removal commit.
- To roll back a faulty update, revert the relevant repository commit. The workflow republishes the previous reviewed files.
- Keep the matching `.blockwise.json` authoring copy outside `published/`; the public HTML is not the editable source of truth.

## Automated safeguards

The **Verify Blockwise** workflow runs on pull requests and pushes to `main`. It validates the public-file contract, lints the authoring application, builds it, and runs the test suite. The publishing workflow has read-only repository access plus only the GitHub Pages and identity permissions required for deployment. It never uploads `app/`, `dist/`, device-local drafts, or the repository itself.

The validator rejects symbolic links, hidden files and folders, credential-like files, unsupported file types, oversized files, malformed lesson folders, unexpected public paths, draft manifests, payload mismatches, exports without Blockwise security metadata, and root-relative links that would fail on project Pages.
